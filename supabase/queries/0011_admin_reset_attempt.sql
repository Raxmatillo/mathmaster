-- 0011_admin_reset_attempt.sql
-- Allow admins to reset a student's test attempt and remove its quiz leaderboard points.

create function public.admin_reset_attempt(p_attempt uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  delete from public.leaderboard_scores where source = 'quiz' and source_id = p_attempt;
  delete from public.test_attempts where id = p_attempt;
end $$;

revoke execute on function public.admin_reset_attempt(uuid) from public, anon, authenticated;
grant execute on function public.admin_reset_attempt(uuid) to authenticated;
