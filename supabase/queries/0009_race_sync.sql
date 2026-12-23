-- 0009_race_sync.sql
-- Include exact wait_ms in race_state so both clients reveal each question in sync.

create or replace function public.race_state(p_room uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.race_rooms; me uuid := auth.uid(); h boolean;
begin
  if not exists (select 1 from public.race_rooms where id = p_room and me in (host, guest)) then raise exception 'not allowed'; end if;
  r := public.race_tick(p_room);
  h := r.host = me;
  if h and r.status = 'waiting' then update public.race_rooms set seen_at = now() where id = p_room; end if;
  return jsonb_build_object(
    'status', r.status,
    'seq', r.seq,
    'mine', case when h then r.host_score else r.guest_score end,
    'theirs', case when h then r.guest_score else r.host_score end,
    'rival', (select display_name from public.profiles where id = case when h then r.guest else r.host end),
    'wait', greatest(0, ceil(extract(epoch from r.question_at - now()))),
    'wait_ms', greatest(0, ceil(extract(epoch from r.question_at - now()) * 1000)::int),
    'answered', exists (select 1 from public.race_answers where room_id = p_room and seq = r.seq and student_id = me),
    'question', (select jsonb_build_object('text', body, 'options', options) from public.race_questions where room_id = p_room and seq = r.seq and now() >= r.question_at)
  );
end $$;
