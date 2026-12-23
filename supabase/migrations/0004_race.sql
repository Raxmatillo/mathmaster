create table public.race_rooms (id uuid primary key default gen_random_uuid(), host uuid not null references public.profiles(id), guest uuid references public.profiles(id),
  status text not null default 'waiting' check (status in ('waiting','playing','finished')), seq int not null default 1, host_score int not null default 0, guest_score int not null default 0,
  question_at timestamptz, seen_at timestamptz not null default now(), created_at timestamptz not null default now());
create unique index on public.race_rooms(host) where status <> 'finished';
create unique index on public.race_rooms(guest) where status <> 'finished';
create table public.race_questions (room_id uuid references public.race_rooms(id) on delete cascade, seq int, body text not null, options int[] not null, answer int not null, primary key (room_id, seq));
create table public.race_answers (room_id uuid references public.race_rooms(id) on delete cascade, seq int, student_id uuid references public.profiles(id), primary key (room_id, seq, student_id));
alter table public.race_rooms enable row level security;
alter table public.race_questions enable row level security;
alter table public.race_answers enable row level security;
revoke all on public.race_rooms, public.race_questions, public.race_answers from anon, authenticated;
grant select on public.race_rooms to authenticated;
create policy players on public.race_rooms for select to authenticated using (auth.uid() in (host, guest));
do $$ begin if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then alter publication supabase_realtime add table public.race_rooms; end if; end $$;

create function public.race_advance(p_room uuid, p_at timestamptz) returns void language plpgsql security definer set search_path = '' as $$
declare r public.race_rooms; p record; today int;
begin
  update public.race_rooms set seq = seq + 1, question_at = p_at, status = case when seq >= 15 then 'finished' else status end where id = p_room returning * into r;
  if r.status <> 'finished' then return; end if;
  for p in select * from (values (r.host, r.host_score, r.guest_score), (r.guest, r.guest_score, r.host_score)) v(id, mine, theirs) loop
    select coalesce(sum(points), 0) into today from public.leaderboard_scores where student_id = p.id and source = 'race' and (created_at at time zone 'Asia/Tashkent')::date = (now() at time zone 'Asia/Tashkent')::date;
    insert into public.leaderboard_scores(student_id, source, source_id, points)
    values (p.id, 'race', r.id, greatest(0, least(p.mine * 10 + case when p.mine > p.theirs then 50 else 0 end, 500 - today)));
  end loop;
end $$;

-- questions nobody solves expire after 15 s, so a disconnected player cannot freeze a race
create function public.race_tick(p_room uuid) returns public.race_rooms language plpgsql security definer set search_path = '' as $$
declare r public.race_rooms;
begin
  loop
    select * into r from public.race_rooms where id = p_room for update;
    exit when r.status is distinct from 'playing' or now() < r.question_at + interval '15 seconds';
    perform public.race_advance(p_room, r.question_at + interval '15 seconds');
  end loop;
  return r;
end $$;

create function public.race_join() returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.race_rooms; me uuid := auth.uid(); a int; b int; t int; op int; ans int; i int; n int; opts int[];
begin
  if not exists (select 1 from public.profiles where id = me and is_active and role = 'student') then raise exception 'not allowed'; end if;
  perform pg_advisory_xact_lock(777);
  for r in select * from public.race_rooms where status = 'playing' loop perform public.race_tick(r.id); end loop;
  delete from public.race_rooms where status = 'waiting' and (host = me or seen_at < now() - interval '10 seconds');
  select * into r from public.race_rooms where status = 'playing' and me in (host, guest);
  if found then return r.id; end if;
  select * into r from public.race_rooms where status = 'waiting' limit 1;
  if not found then insert into public.race_rooms(host) values (me) returning * into r; return r.id; end if;
  for i in 1..15 loop
    op := floor(random() * 3)::int; a := 2 + floor(random() * 19)::int; b := 2 + floor(random() * 19)::int;
    if op = 1 and b > a then t := a; a := b; b := t; end if;
    if op = 2 then a := 2 + a % 8; b := 2 + b % 4; end if;
    ans := case op when 0 then a + b when 1 then a - b else a * b end;
    opts := array[ans];
    while cardinality(opts) < 4 loop
      n := ans + floor(random() * 13)::int - 6;
      if n >= 0 and not n = any(opts) then opts := opts || n; end if;
    end loop;
    insert into public.race_questions values (r.id, i, format('%s %s %s', a, (array['+','−','×'])[op + 1], b), array(select x from unnest(opts) x order by random()), ans);
  end loop;
  update public.race_rooms set guest = me, status = 'playing', question_at = now() + interval '4 seconds' where id = r.id;
  return r.id;
end $$;

create function public.race_state(p_room uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.race_rooms; me uuid := auth.uid(); h boolean;
begin
  if not exists (select 1 from public.race_rooms where id = p_room and me in (host, guest)) then raise exception 'not allowed'; end if;
  r := public.race_tick(p_room);
  h := r.host = me;
  if h and r.status = 'waiting' then update public.race_rooms set seen_at = now() where id = p_room; end if;
  return jsonb_build_object('status', r.status, 'seq', r.seq, 'mine', case when h then r.host_score else r.guest_score end, 'theirs', case when h then r.guest_score else r.host_score end,
    'rival', (select display_name from public.profiles where id = case when h then r.guest else r.host end),
    'wait', greatest(0, ceil(extract(epoch from r.question_at - now()))),
    'answered', exists (select 1 from public.race_answers where room_id = p_room and seq = r.seq and student_id = me),
    'question', (select jsonb_build_object('text', body, 'options', options) from public.race_questions where room_id = p_room and seq = r.seq and now() >= r.question_at));
end $$;

create function public.race_answer(p_room uuid, p_seq int, p_value int) returns void language plpgsql security definer set search_path = '' as $$
declare r public.race_rooms; me uuid := auth.uid();
begin
  if not public.is_active_user() or not exists (select 1 from public.race_rooms where id = p_room and me in (host, guest)) then raise exception 'not allowed'; end if;
  r := public.race_tick(p_room);
  if r.status <> 'playing' or r.seq <> p_seq or now() < r.question_at then return; end if;
  insert into public.race_answers values (p_room, p_seq, me) on conflict do nothing;
  if not found then return; end if;
  if p_value = (select answer from public.race_questions where room_id = p_room and seq = p_seq) then
    update public.race_rooms set host_score = host_score + (host = me)::int, guest_score = guest_score + (guest = me)::int where id = p_room;
    perform public.race_advance(p_room, now() + interval '1 second');
  elsif (select count(*) from public.race_answers where room_id = p_room and seq = p_seq) = 2 then
    perform public.race_advance(p_room, now() + interval '1 second');
  end if;
end $$;
revoke execute on function public.race_advance(uuid,timestamptz), public.race_tick(uuid), public.race_join(), public.race_state(uuid), public.race_answer(uuid,int,int) from public, anon, authenticated;
grant execute on function public.race_join(), public.race_state(uuid), public.race_answer(uuid,int,int) to authenticated;
