-- 0012_quiz_retake.sql
-- Allow active students to reset their own attempt for an assignment and retake it.

create function public.quiz_retake(p_assignment uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_user() or not exists (select 1 from public.profiles where id = auth.uid() and role = 'student') then
    raise exception 'not allowed';
  end if;
  delete from public.leaderboard_scores
  where student_id = auth.uid()
    and source = 'quiz'
    and source_id in (
      select id from public.test_attempts where assignment_id = p_assignment and student_id = auth.uid()
    );
  delete from public.test_attempts
  where assignment_id = p_assignment and student_id = auth.uid();
end $$;

revoke execute on function public.quiz_retake(uuid) from public, anon, authenticated;
grant execute on function public.quiz_retake(uuid) to authenticated;
