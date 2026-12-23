create table public.assignments (id uuid primary key default gen_random_uuid(), title text not null check (length(trim(title)) > 0),
  duration_min int not null check (duration_min between 1 and 180), published boolean not null default false, created_at timestamptz not null default now());
create table public.questions (id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.assignments(id) on delete cascade,
  position int not null, body text not null check (length(trim(body)) > 0), image_url text, options text[] not null check (cardinality(options) = 4),
  points int not null check (points between 1 and 100), unique (assignment_id, position));
create table public.question_keys (question_id uuid primary key references public.questions(id) on delete cascade, correct int not null check (correct between 0 and 3));
create table public.test_attempts (id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade, started_at timestamptz not null default now(), deadline_at timestamptz not null,
  submitted_at timestamptz, answers jsonb not null default '{}', score int, max_score int, unique (assignment_id, student_id));
alter table public.assignments enable row level security;
alter table public.questions enable row level security;
alter table public.question_keys enable row level security;
alter table public.test_attempts enable row level security;
revoke all on public.assignments, public.questions, public.question_keys, public.test_attempts from anon, authenticated;
grant select, update (published) on public.assignments to authenticated;
grant select on public.test_attempts to authenticated;
create policy read on public.assignments for select to authenticated using (public.is_admin() or (published and public.is_active_user()));
create policy publish on public.assignments for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy read on public.test_attempts for select to authenticated using (public.is_admin() or (student_id = auth.uid() and public.is_active_user()));

create function public.save_assignment(p_title text, p_minutes int, p_questions jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare aid uuid; qid uuid; item jsonb; n bigint;
begin
  if not public.is_admin() or jsonb_array_length(p_questions) = 0 then raise exception 'not allowed'; end if;
  insert into public.assignments(title, duration_min) values (p_title, p_minutes) returning id into aid;
  for item, n in select * from jsonb_array_elements(p_questions) with ordinality loop
    if exists (select 1 from jsonb_array_elements_text(item->'options') o where trim(o) = '') then raise exception 'empty option'; end if;
    insert into public.questions(assignment_id, position, body, image_url, options, points)
    values (aid, n, item->>'body', nullif(item->>'image_url', ''), array(select jsonb_array_elements_text(item->'options')), (item->>'points')::int) returning id into qid;
    insert into public.question_keys values (qid, (item->>'correct')::int);
  end loop;
end $$;

create function public.quiz_finish(p_attempt uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a public.test_attempts;
begin
  update public.test_attempts t set submitted_at = least(now(), t.deadline_at),
    score = (select coalesce(sum(q.points) filter (where t.answers->>q.id::text = k.correct::text), 0) from public.questions q join public.question_keys k on k.question_id = q.id where q.assignment_id = t.assignment_id),
    max_score = (select sum(points) from public.questions q where q.assignment_id = t.assignment_id)
  where t.id = p_attempt and t.submitted_at is null returning * into a;
  if found then insert into public.leaderboard_scores(student_id, source, source_id, points) values (a.student_id, 'quiz', a.id, a.score); end if;
end $$;

create function public.quiz_start(p_assignment uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a public.test_attempts;
begin
  if not public.is_active_user() or not exists (select 1 from public.profiles where id = auth.uid() and role = 'student') then raise exception 'not allowed'; end if;
  insert into public.test_attempts(assignment_id, student_id, deadline_at)
    select id, auth.uid(), now() + make_interval(mins => duration_min) from public.assignments where id = p_assignment and published
    on conflict do nothing;
  select * into a from public.test_attempts where assignment_id = p_assignment and student_id = auth.uid();
  if not found then raise exception 'not available'; end if;
  if a.submitted_at is null and now() >= a.deadline_at then perform public.quiz_finish(a.id); a.submitted_at := a.deadline_at; end if;
  return jsonb_build_object('id', a.id, 'done', a.submitted_at is not null, 'seconds', greatest(0, extract(epoch from a.deadline_at - now())::int), 'answers', a.answers,
    'questions', (select jsonb_agg(jsonb_build_object('id', id, 'body', body, 'image_url', image_url, 'options', options) order by position) from public.questions where assignment_id = p_assignment));
end $$;

create function public.quiz_save(p_attempt uuid, p_answers jsonb, p_submit boolean) returns void language plpgsql security definer set search_path = '' as $$
declare a public.test_attempts;
begin
  select * into a from public.test_attempts where id = p_attempt and student_id = auth.uid() for update;
  if not found or not public.is_active_user() then raise exception 'not allowed'; end if;
  if a.submitted_at is not null then return; end if;
  -- 10 s grace for slow networks; later answers are ignored
  if now() <= a.deadline_at + interval '10 seconds' then update public.test_attempts set answers = p_answers where id = a.id; end if;
  if p_submit or now() > a.deadline_at then perform public.quiz_finish(a.id); end if;
end $$;

create function public.quiz_review(p_attempt uuid) returns table(body text, options text[], chosen int, correct int) language sql stable security definer set search_path = '' as $$
  select q.body, q.options, (a.answers->>q.id::text)::int, k.correct from public.test_attempts a
  join public.questions q on q.assignment_id = a.assignment_id join public.question_keys k on k.question_id = q.id
  where a.id = p_attempt and a.submitted_at is not null and (public.is_admin() or (a.student_id = auth.uid() and public.is_active_user())) order by q.position
$$;
revoke execute on function public.save_assignment(text,int,jsonb), public.quiz_finish(uuid), public.quiz_start(uuid), public.quiz_save(uuid,jsonb,boolean), public.quiz_review(uuid) from public, anon, authenticated;
grant execute on function public.save_assignment(text,int,jsonb), public.quiz_start(uuid), public.quiz_save(uuid,jsonb,boolean), public.quiz_review(uuid) to authenticated;
