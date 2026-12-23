create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name text not null check (length(trim(display_name)) between 1 and 60),
  avatar_url text,
  role text not null default 'student' check (role in ('admin','student')),
  is_active boolean not null default true,
  chat_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  teacher_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.class_students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (class_id, student_id)
);
create table public.trainer_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  operation text not null check (operation in ('add','sub','mul','div')),
  digits int not null check (digits between 1 and 3),
  difficulty text not null check (difficulty in ('easy','medium','hard')),
  total int not null default 0 check (total >= 0),
  correct int not null default 0 check (correct between 0 and total),
  best_streak int not null default 0,
  points int not null default 0 check (points >= 0),
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.classes (teacher_id);
create index on public.class_students (student_id);
create index on public.trainer_sessions (student_id, created_at desc);

create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as
$$ begin new.updated_at = now(); return new; end $$;
create function public.is_active_user() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = auth.uid() and is_active) $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = auth.uid() and is_active and role = 'admin') $$;

do $$ declare t text; begin
  foreach t in array array['profiles','classes','class_students','trainer_sessions'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy admin_read on public.%I for select to authenticated using (public.is_admin())', t);
  end loop;
end $$;

grant insert, update, delete on public.classes, public.class_students to authenticated;
create policy admin_write on public.classes for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_write on public.class_students for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy own_read on public.profiles for select to authenticated using (id = auth.uid());
create policy own_read on public.class_students for select to authenticated using (student_id = auth.uid() and public.is_active_user());
create policy member_read on public.classes for select to authenticated using (
  public.is_active_user() and exists (select 1 from public.class_students s where s.class_id = classes.id and s.student_id = auth.uid()));
create policy own_read on public.trainer_sessions for select to authenticated using (student_id = auth.uid() and public.is_active_user());
-- profiles and trainer_sessions have no client writes: they go through server functions.
