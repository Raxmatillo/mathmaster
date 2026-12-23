-- 0007_race_invites.sql
-- Online presence heartbeat, direct race invitations, and global invite notifications.

alter table public.profiles add column if not exists last_seen_at timestamptz;

create table public.race_invites (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.profiles(id) on delete cascade,
  to_id uuid not null references public.profiles(id) on delete cascade,
  room_id uuid references public.race_rooms(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled','expired')),
  created_at timestamptz not null default now()
);

create index on public.race_invites (to_id, status, created_at desc);
create index on public.race_invites (from_id, status, created_at desc);

alter table public.race_invites enable row level security;
revoke all on public.race_invites from anon, authenticated;
grant select on public.race_invites to authenticated;
grant all on public.race_invites to service_role;

create policy invite_read on public.race_invites for select to authenticated using (
  public.is_active_user() and auth.uid() in (from_id, to_id)
);

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.race_invites;
  end if;
end $$;

create function public.ping_online() returns void language sql security definer set search_path = '' as $$
  update public.profiles set last_seen_at = now() where id = auth.uid() and is_active;
$$;

create function public.online_students() returns table(id uuid, display_name text, avatar_url text) language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.avatar_url
  from public.profiles p
  where public.is_active_user()
    and p.role = 'student'
    and p.is_active
    and p.id <> auth.uid()
    and p.last_seen_at > now() - interval '45 seconds'
  order by p.display_name
$$;

create function public.send_race_invite(p_to uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); iid uuid;
begin
  if not public.is_active_user() or p_to = me then raise exception 'not allowed'; end if;
  if not exists (select 1 from public.profiles where id = p_to and role = 'student' and is_active) then
    raise exception 'player not found';
  end if;
  update public.race_invites set status = 'cancelled' where from_id = me and status = 'pending';
  insert into public.race_invites(from_id, to_id) values (me, p_to) returning id into iid;
  return iid;
end $$;

create function public.cancel_race_invite(p_invite uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.race_invites set status = 'cancelled'
  where id = p_invite and from_id = auth.uid() and status = 'pending';
end $$;

create function public.respond_race_invite(p_invite uuid, p_accept boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare inv public.race_invites; r public.race_rooms; me uuid := auth.uid();
  a int; b int; t int; op int; ans int; i int; n int; opts int[];
begin
  if not public.is_active_user() then raise exception 'not allowed'; end if;
  select * into inv from public.race_invites where id = p_invite and to_id = me and status = 'pending' for update;
  if not found then raise exception 'invite not available'; end if;

  if not p_accept then
    update public.race_invites set status = 'declined' where id = inv.id;
    return null;
  end if;

  -- Clean up any old unfinished rooms for both players so unique indexes allow the new match
  update public.race_rooms set status = 'finished'
  where status <> 'finished' and (host in (inv.from_id, inv.to_id) or guest in (inv.from_id, inv.to_id));

  insert into public.race_rooms(host, guest, status, question_at)
  values (inv.from_id, inv.to_id, 'playing', now() + interval '4 seconds')
  returning * into r;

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

  update public.race_invites set status = 'accepted', room_id = r.id where id = inv.id;
  return r.id;
end $$;

revoke execute on function
  public.ping_online(),
  public.online_students(),
  public.send_race_invite(uuid),
  public.cancel_race_invite(uuid),
  public.respond_race_invite(uuid,boolean)
from public, anon, authenticated;

grant execute on function
  public.ping_online(),
  public.online_students(),
  public.send_race_invite(uuid),
  public.cancel_race_invite(uuid),
  public.respond_race_invite(uuid,boolean)
to authenticated;
