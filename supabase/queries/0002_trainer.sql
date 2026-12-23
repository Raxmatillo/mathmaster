create table public.trainer_questions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.trainer_sessions(id) on delete cascade,
  answer int not null,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.leaderboard_scores (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  source text not null check (source in ('quiz','trainer','race')),
  source_id uuid not null,
  points int not null check (points >= 0),
  created_at timestamptz not null default now(),
  unique (student_id, source, source_id)
);
alter table public.trainer_sessions add column question_count int not null default 10, add column streak int not null default 0;
alter table public.trainer_questions enable row level security;
alter table public.leaderboard_scores enable row level security;
revoke all on public.trainer_questions, public.leaderboard_scores from anon, authenticated;

create function public.trainer_next(p_session uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.trainer_sessions; lo int; hi int; a int; b int; t int; ans int; n int; opts int[]; q uuid;
begin
  select * into s from public.trainer_sessions where id = p_session;
  lo := case s.digits when 1 then 2 else (10 ^ (s.digits - 1))::int end;
  hi := (10 ^ s.digits)::int - 1;
  a := lo + floor(random() * (hi - lo + 1))::int;
  b := case s.difficulty when 'easy' then 2 + floor(random() * 4)::int when 'medium' then 2 + floor(random() * 8)::int
       else lo + floor(random() * (hi - lo + 1))::int end;
  if s.operation = 'sub' and b > a then t := a; a := b; b := t; end if;
  if s.operation = 'div' then a := a * b; end if;
  ans := case s.operation when 'add' then a + b when 'sub' then a - b when 'mul' then a * b else a / b end;
  opts := array[ans];
  while cardinality(opts) < 4 loop
    n := ans + (1 + floor(random() * 10)::int) * (case when random() < 0.5 then -1 else 1 end);
    if n >= 0 and not n = any(opts) then opts := opts || n; end if;
  end loop;
  insert into public.trainer_questions(session_id, answer) values (p_session, ans) returning id into q;
  return jsonb_build_object('id', q,
    'text', format('%s %s %s = ?', a, case s.operation when 'add' then '+' when 'sub' then '−' when 'mul' then '×' else '÷' end, b),
    'options', (select jsonb_agg(x order by random()) from unnest(opts) x));
end $$;

create function public.trainer_start(p_op text, p_digits int, p_level text, p_count int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if not public.is_active_user() or p_count not in (0, 10, 20, 50) then raise exception 'not allowed'; end if;
  insert into public.trainer_sessions(student_id, operation, digits, difficulty, question_count)
  values (auth.uid(), p_op, p_digits, p_level, p_count) returning id into sid;
  return public.trainer_next(sid);
end $$;

create function public.trainer_answer(p_question uuid, p_value int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.trainer_questions; s public.trainer_sessions; ok boolean; today int; gain int := 0; done boolean;
begin
  if not public.is_active_user() then raise exception 'not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  select tq.* into q from public.trainer_questions tq join public.trainer_sessions ts on ts.id = tq.session_id
    where tq.id = p_question and ts.student_id = auth.uid() and tq.answered_at is null;
  if not found then raise exception 'question not available'; end if;
  update public.trainer_questions set answered_at = now() where id = q.id;
  ok := p_value is not distinct from q.answer;
  if ok then
    select coalesce(sum(points), 0) into today from public.leaderboard_scores
      where student_id = auth.uid() and source = 'trainer' and (created_at at time zone 'Asia/Tashkent')::date = (now() at time zone 'Asia/Tashkent')::date;
    gain := greatest(0, least(10, 500 - today));
  end if;
  update public.trainer_sessions set total = total + 1, correct = correct + ok::int,
    streak = case when ok then streak + 1 else 0 end,
    best_streak = greatest(best_streak, case when ok then streak + 1 else 0 end), points = points + gain
    where id = q.session_id returning * into s;
  insert into public.leaderboard_scores(student_id, source, source_id, points) values (s.student_id, 'trainer', s.id, s.points)
    on conflict (student_id, source, source_id) do update set points = excluded.points;
  done := s.question_count > 0 and s.total >= s.question_count;
  if done then update public.trainer_sessions set finished_at = now() where id = s.id; end if;
  return jsonb_build_object('answer', q.answer, 'points', s.points, 'streak', s.streak, 'best', s.best_streak,
    'next', case when done then null else public.trainer_next(s.id) end);
end $$;

create function public.leaderboard(p_period text) returns table(name text, points bigint, me boolean) language sql stable security definer set search_path = '' as $$
  select p.display_name, sum(l.points), p.id = auth.uid()
  from public.leaderboard_scores l join public.profiles p on p.id = l.student_id
  where public.is_active_user() and p.role = 'student' and p.is_active
    and (p_period = 'all' or l.created_at >= date_trunc(p_period, now() at time zone 'Asia/Tashkent') at time zone 'Asia/Tashkent')
  group by p.id, p.display_name having sum(l.points) > 0 order by 2 desc, 1 limit 100
$$;

revoke execute on function public.trainer_next(uuid), public.trainer_start(text,int,text,int), public.trainer_answer(uuid,int), public.leaderboard(text) from public, anon, authenticated;
grant execute on function public.trainer_start(text,int,text,int), public.trainer_answer(uuid,int), public.leaderboard(text) to authenticated;
