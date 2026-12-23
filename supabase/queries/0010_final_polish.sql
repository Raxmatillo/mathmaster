-- 0010_final_polish.sql
-- Connect scoring_rules to trainer_answer & race_advance, and allow editing assignment title/duration.

grant update (title, duration_min, published) on public.assignments to authenticated;

create or replace function public.trainer_answer(p_question uuid, p_value int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q public.trainer_questions; s public.trainer_sessions; ok boolean; today int; gain int := 0; done boolean;
  pts int := 10; cap int := 500;
begin
  if not public.is_active_user() then raise exception 'not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  select tq.* into q from public.trainer_questions tq join public.trainer_sessions ts on ts.id = tq.session_id
    where tq.id = p_question and ts.student_id = auth.uid() and tq.answered_at is null;
  if not found then raise exception 'question not available'; end if;
  update public.trainer_questions set answered_at = now() where id = q.id;
  ok := p_value is not distinct from q.answer;
  if ok then
    select points_per_correct, daily_cap into pts, cap from public.scoring_rules where source = 'trainer';
    pts := coalesce(pts, 10); cap := coalesce(cap, 500);
    select coalesce(sum(points), 0) into today from public.leaderboard_scores
      where student_id = auth.uid() and source = 'trainer' and (created_at at time zone 'Asia/Tashkent')::date = (now() at time zone 'Asia/Tashkent')::date;
    gain := greatest(0, least(pts, cap - today));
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

create or replace function public.race_advance(p_room uuid, p_at timestamptz) returns void language plpgsql security definer set search_path = '' as $$
declare r public.race_rooms; p record; today int;
  pts int := 10; bon int := 50; cap int := 500;
begin
  update public.race_rooms set seq = seq + 1, question_at = p_at, status = case when seq >= 15 then 'finished' else status end where id = p_room returning * into r;
  if r.status <> 'finished' then return; end if;
  select points_per_correct, bonus, daily_cap into pts, bon, cap from public.scoring_rules where source = 'race';
  pts := coalesce(pts, 10); bon := coalesce(bon, 50); cap := coalesce(cap, 500);
  for p in select * from (values (r.host, r.host_score, r.guest_score), (r.guest, r.guest_score, r.host_score)) v(id, mine, theirs) loop
    select coalesce(sum(points), 0) into today from public.leaderboard_scores where student_id = p.id and source = 'race' and (created_at at time zone 'Asia/Tashkent')::date = (now() at time zone 'Asia/Tashkent')::date;
    insert into public.leaderboard_scores(student_id, source, source_id, points)
    values (p.id, 'race', r.id, greatest(0, least(p.mine * pts + case when p.mine > p.theirs then bon else 0 end, cap - today)));
  end loop;
end $$;
