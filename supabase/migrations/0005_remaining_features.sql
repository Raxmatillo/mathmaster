-- 0005_remaining_features.sql
-- Adds admin read policies, question management RPCs, student summary/profile RPCs,
-- messaging (with student-to-student private chat blocked), and scoring_rules.

-- 1. Admin & own read policies for existing tables
grant select on public.questions to authenticated;
create policy admin_read on public.questions for select to authenticated using (public.is_admin());

create policy admin_read on public.race_rooms for select to authenticated using (public.is_admin());

grant select on public.leaderboard_scores to authenticated;
create policy admin_read on public.leaderboard_scores for select to authenticated using (public.is_admin());
create policy own_read on public.leaderboard_scores for select to authenticated using (student_id = auth.uid() and public.is_active_user());

-- 2. Question management RPCs (admin only; question_keys never exposed to students)
create function public.admin_list_questions(p_assignment uuid)
returns table(id uuid, assignment_id uuid, "position" int, body text, image_url text, options text[], points int, correct int)
language sql stable security definer set search_path = '' as $$
  select q.id, q.assignment_id, q.position, q.body, q.image_url, q.options, q.points, k.correct
  from public.questions q
  join public.question_keys k on k.question_id = q.id
  where public.is_admin() and (p_assignment is null or q.assignment_id = p_assignment)
  order by q.assignment_id, q.position
$$;

create function public.admin_save_question(
  p_id uuid,
  p_assignment uuid,
  p_body text,
  p_image_url text,
  p_options text[],
  p_correct int,
  p_points int
) returns uuid language plpgsql security definer set search_path = '' as $$
declare qid uuid; next_pos int;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if trim(coalesce(p_body, '')) = '' or cardinality(p_options) <> 4 or exists (select 1 from unnest(p_options) o where trim(o) = '') then
    raise exception 'invalid question';
  end if;
  if p_correct not between 0 and 3 or p_points not between 1 and 100 then
    raise exception 'invalid bounds';
  end if;

  if p_id is null then
    select coalesce(max(position), 0) + 1 into next_pos from public.questions where assignment_id = p_assignment;
    insert into public.questions(assignment_id, position, body, image_url, options, points)
    values (p_assignment, next_pos, trim(p_body), nullif(trim(coalesce(p_image_url, '')), ''), p_options, p_points)
    returning id into qid;
    insert into public.question_keys(question_id, correct) values (qid, p_correct);
  else
    update public.questions
    set body = trim(p_body), image_url = nullif(trim(coalesce(p_image_url, '')), ''), options = p_options, points = p_points
    where id = p_id returning id into qid;
    if not found then raise exception 'not found'; end if;
    update public.question_keys set correct = p_correct where question_id = qid;
  end if;
  return qid;
end $$;

create function public.admin_delete_question(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  delete from public.questions where id = p_id;
end $$;

-- 3. Student summary & profile update RPCs
create function public.student_summary() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'today_points', coalesce((select sum(points) from public.leaderboard_scores where student_id = auth.uid() and created_at >= date_trunc('day', now() at time zone 'Asia/Tashkent') at time zone 'Asia/Tashkent'), 0),
    'week_points', coalesce((select sum(points) from public.leaderboard_scores where student_id = auth.uid() and created_at >= date_trunc('week', now() at time zone 'Asia/Tashkent') at time zone 'Asia/Tashkent'), 0),
    'all_points', coalesce((select sum(points) from public.leaderboard_scores where student_id = auth.uid()), 0),
    'quiz_points', coalesce((select sum(points) from public.leaderboard_scores where student_id = auth.uid() and source = 'quiz'), 0),
    'trainer_points', coalesce((select sum(points) from public.leaderboard_scores where student_id = auth.uid() and source = 'trainer'), 0),
    'race_points', coalesce((select sum(points) from public.leaderboard_scores where student_id = auth.uid() and source = 'race'), 0),
    'trainer_sessions', (select count(*) from public.trainer_sessions where student_id = auth.uid()),
    'trainer_correct', coalesce((select sum(correct) from public.trainer_sessions where student_id = auth.uid()), 0),
    'trainer_total', coalesce((select sum(total) from public.trainer_sessions where student_id = auth.uid()), 0),
    'best_streak', coalesce((select max(best_streak) from public.trainer_sessions where student_id = auth.uid()), 0),
    'races_played', (select count(*) from public.race_rooms where status = 'finished' and auth.uid() in (host, guest)),
    'races_won', (select count(*) from public.race_rooms where status = 'finished' and ((host = auth.uid() and host_score > guest_score) or (guest = auth.uid() and guest_score > host_score))),
    'quizzes_done', (select count(*) from public.test_attempts where student_id = auth.uid() and submitted_at is not null),
    'active_tasks', (select count(*) from public.assignments a where a.published and not exists (select 1 from public.test_attempts t where t.assignment_id = a.id and t.student_id = auth.uid() and t.submitted_at is not null))
  )
  where public.is_active_user()
$$;

create function public.update_my_profile(p_display_name text, p_avatar_url text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_user() then raise exception 'not allowed'; end if;
  if length(trim(coalesce(p_display_name, ''))) not between 1 and 60 then raise exception 'invalid name'; end if;
  update public.profiles
  set display_name = trim(p_display_name),
      avatar_url = nullif(trim(coalesce(p_avatar_url, '')), '')
  where id = auth.uid();
end $$;

-- 4. Messaging tables & RLS (student-to-student private chat impossible)
create table public.chat_rooms (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('private','announcement','class')),
  title text not null check (length(trim(title)) between 1 and 80),
  class_id uuid references public.classes(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.chat_members (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.chat_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (room_id, user_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.chat_rooms(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 1000),
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.message_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null default 'Nomaqbul xabar',
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id)
);

create index on public.chat_members (user_id);
create index on public.messages (room_id, created_at desc);

alter table public.chat_rooms enable row level security;
alter table public.chat_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_reports enable row level security;

revoke all on public.chat_rooms, public.chat_members, public.messages, public.message_reports from anon, authenticated;
grant select on public.chat_rooms, public.chat_members, public.messages, public.message_reports to authenticated;
grant update (last_read_at) on public.chat_members to authenticated;
grant update (deleted_at) on public.messages to authenticated;
grant insert on public.message_reports to authenticated;
grant all on public.chat_rooms, public.chat_members, public.messages, public.message_reports to service_role;

create policy room_read on public.chat_rooms for select to authenticated using (
  public.is_admin() or (
    public.is_active_user() and (
      type = 'announcement'
      or exists (select 1 from public.chat_members m where m.room_id = id and m.user_id = auth.uid())
    )
  )
);

create policy member_read on public.chat_members for select to authenticated using (
  public.is_admin() or (user_id = auth.uid() and public.is_active_user())
);
create policy member_read_at on public.chat_members for update to authenticated using (user_id = auth.uid() and public.is_active_user()) with check (user_id = auth.uid());

create policy message_read on public.messages for select to authenticated using (
  public.is_admin() or (
    public.is_active_user() and deleted_at is null and exists (
      select 1 from public.chat_rooms r
      where r.id = room_id and (
        r.type = 'announcement'
        or exists (select 1 from public.chat_members m where m.room_id = r.id and m.user_id = auth.uid())
      )
    )
  )
);
create policy message_admin_delete on public.messages for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy report_read on public.message_reports for select to authenticated using (public.is_admin() or (reporter_id = auth.uid() and public.is_active_user()));
create policy report_insert on public.message_reports for insert to authenticated with check (reporter_id = auth.uid() and public.is_active_user());

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

insert into public.chat_rooms(type, title) values ('announcement', 'Umumiy eʼlonlar');

create function public.open_teacher_chat(p_student uuid default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); partner uuid; rid uuid; partner_name text; my_name text;
begin
  if not public.is_active_user() then raise exception 'not allowed'; end if;
  if public.is_admin() then
    if p_student is null then raise exception 'student required'; end if;
    select id, display_name into partner, partner_name from public.profiles where id = p_student and role = 'student' and is_active;
    if not found then raise exception 'student not found'; end if;
    select display_name into my_name from public.profiles where id = me;
    select r.id into rid from public.chat_rooms r
      join public.chat_members m1 on m1.room_id = r.id and m1.user_id = me
      join public.chat_members m2 on m2.room_id = r.id and m2.user_id = partner
      where r.type = 'private' limit 1;
    if found then return rid; end if;
    insert into public.chat_rooms(type, title, created_by) values ('private', partner_name || ' — ' || my_name, me) returning id into rid;
    insert into public.chat_members(room_id, user_id) values (rid, me), (rid, partner);
    return rid;
  else
    select id, display_name into partner, partner_name from public.profiles where role = 'admin' and is_active order by created_at limit 1;
    if not found then raise exception 'teacher not found'; end if;
    select display_name into my_name from public.profiles where id = me;
    select r.id into rid from public.chat_rooms r
      join public.chat_members m1 on m1.room_id = r.id and m1.user_id = me
      join public.chat_members m2 on m2.room_id = r.id and m2.user_id = partner
      where r.type = 'private' limit 1;
    if found then return rid; end if;
    insert into public.chat_rooms(type, title, created_by) values ('private', my_name || ' — ' || partner_name, me) returning id into rid;
    insert into public.chat_members(room_id, user_id) values (rid, me), (rid, partner);
    return rid;
  end if;
end $$;

create function public.send_chat_message(p_room uuid, p_body text) returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.chat_rooms; me uuid := auth.uid(); mid uuid; ok boolean;
begin
  if not public.is_active_user() then raise exception 'not allowed'; end if;
  if length(trim(coalesce(p_body, ''))) not between 1 and 1000 then raise exception 'invalid body'; end if;
  select * into r from public.chat_rooms where id = p_room;
  if not found then raise exception 'room not found'; end if;

  if not public.is_admin() then
    select chat_enabled into ok from public.profiles where id = me;
    if not ok or r.type = 'announcement' then raise exception 'not allowed'; end if;
    if not exists (select 1 from public.chat_members where room_id = p_room and user_id = me) then raise exception 'not member'; end if;
  end if;

  insert into public.messages(room_id, sender_id, body) values (p_room, me, trim(p_body)) returning id into mid;
  insert into public.chat_members(room_id, user_id, last_read_at) values (p_room, me, now())
    on conflict (room_id, user_id) do update set last_read_at = now();
  return mid;
end $$;

create function public.create_class_chat(p_class uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare c public.classes; rid uuid;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into c from public.classes where id = p_class;
  if not found then raise exception 'class not found'; end if;
  select id into rid from public.chat_rooms where type = 'class' and class_id = p_class limit 1;
  if not found then
    insert into public.chat_rooms(type, title, class_id, created_by) values ('class', c.name, p_class, auth.uid()) returning id into rid;
  end if;
  insert into public.chat_members(room_id, user_id)
  select rid, student_id from public.class_students where class_id = p_class
  on conflict (room_id, user_id) do nothing;
  insert into public.chat_members(room_id, user_id) values (rid, auth.uid()) on conflict (room_id, user_id) do nothing;
  return rid;
end $$;

-- 5. Scoring rules
create table public.scoring_rules (
  source text primary key check (source in ('quiz','trainer','race')),
  points_per_correct int not null check (points_per_correct between 0 and 500),
  bonus int not null default 0 check (bonus between 0 and 500),
  daily_cap int not null default 500 check (daily_cap between 0 and 10000),
  updated_at timestamptz not null default now()
);
insert into public.scoring_rules(source, points_per_correct, bonus, daily_cap) values
  ('quiz', 10, 0, 1000),
  ('trainer', 10, 0, 500),
  ('race', 10, 50, 500);

alter table public.scoring_rules enable row level security;
revoke all on public.scoring_rules from anon, authenticated;
grant select, update on public.scoring_rules to authenticated;
create policy read_all on public.scoring_rules for select to authenticated using (public.is_active_user());
create policy admin_write on public.scoring_rules for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Revoke & grant execute on new RPCs
revoke execute on function
  public.admin_list_questions(uuid),
  public.admin_save_question(uuid,uuid,text,text,text[],int,int),
  public.admin_delete_question(uuid),
  public.student_summary(),
  public.update_my_profile(text,text),
  public.open_teacher_chat(uuid),
  public.send_chat_message(uuid,text),
  public.create_class_chat(uuid)
from public, anon, authenticated;

grant execute on function
  public.admin_list_questions(uuid),
  public.admin_save_question(uuid,uuid,text,text,text[],int,int),
  public.admin_delete_question(uuid),
  public.student_summary(),
  public.update_my_profile(text,text),
  public.open_teacher_chat(uuid),
  public.send_chat_message(uuid,text),
  public.create_class_chat(uuid)
to authenticated;
