-- 0006_polish.sql
-- Allow admins to delete assignments and toggle student chat_enabled.

grant delete on public.assignments to authenticated;
create policy admin_delete on public.assignments for delete to authenticated using (public.is_admin());

grant update (chat_enabled) on public.profiles to authenticated;
create policy admin_chat_toggle on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());
