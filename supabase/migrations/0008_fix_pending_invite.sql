-- 0008_fix_pending_invite.sql
-- Fetch pending race invite using server time and include sender display_name/avatar_url safely.

create function public.my_pending_invite()
returns table(id uuid, from_id uuid, sender_name text, sender_avatar text)
language sql stable security definer set search_path = '' as $$
  select i.id, i.from_id, p.display_name, p.avatar_url
  from public.race_invites i
  join public.profiles p on p.id = i.from_id
  where public.is_active_user()
    and i.to_id = auth.uid()
    and i.status = 'pending'
    and i.created_at > now() - interval '90 seconds'
  order by i.created_at desc
  limit 1
$$;

revoke execute on function public.my_pending_invite() from public, anon, authenticated;
grant execute on function public.my_pending_invite() to authenticated;
