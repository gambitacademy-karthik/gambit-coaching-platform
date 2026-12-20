-- Gambit Coaching Platform — initial schema (profiles, students, classrooms, 4 level
-- sessions, enrollments, attendance, materials and notes) with coach-scoped RLS.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Profiles: links Supabase Auth users to a role. Coaches manage everything;
-- students / parents can read their own linked rows.
-- ---------------------------------------------------------------------------
create table if not exists public.coaching_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'coach' check (role in ('coach', 'student', 'parent')),
  display_name text,
  created_at timestamptz not null default now()
);

create or replace function public.coaching_is_coach()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.coaching_profiles p
    where p.id = auth.uid()
      and p.role = 'coach'
  );
$$;

revoke all on function public.coaching_is_coach() from public, anon;
grant execute on function public.coaching_is_coach() to authenticated;

create or replace function public.coaching_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Students
-- ---------------------------------------------------------------------------
create table if not exists public.coaching_students (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null,
  email text,
  parent_name text,
  parent_phone text,
  dob date,
  level text not null default 'Beginner' check (level in ('Beginner', 'Intermediate', 'Advanced', 'Master')),
  active boolean not null default true,
  demographics_locked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists coaching_students_touch on public.coaching_students;
create trigger coaching_students_touch
  before update on public.coaching_students
  for each row execute function public.coaching_touch_updated_at();

-- ---------------------------------------------------------------------------
-- Classrooms + four level sessions per classroom
-- ---------------------------------------------------------------------------
create table if not exists public.coaching_classrooms (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  status text not null default 'live' check (status in ('live', 'scheduled', 'completed')),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  open_to_all boolean not null default true,
  notify_by_email boolean not null default false,
  scheduled_at timestamptz,
  duration_min integer not null default 60 check (duration_min > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.coaching_classroom_sessions (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.coaching_classrooms (id) on delete cascade,
  level text not null check (level in ('Beginner', 'Intermediate', 'Advanced', 'Master')),
  capacity integer not null default 15 check (capacity > 0),
  duration_min integer not null default 60 check (duration_min > 0),
  room_key text not null,
  unique (classroom_id, level)
);

create table if not exists public.coaching_enrollments (
  classroom_id uuid not null references public.coaching_classrooms (id) on delete cascade,
  student_id uuid not null references public.coaching_students (id) on delete cascade,
  level text not null check (level in ('Beginner', 'Intermediate', 'Advanced', 'Master')),
  created_at timestamptz not null default now(),
  primary key (classroom_id, student_id)
);

create table if not exists public.coaching_attendance (
  classroom_id uuid not null references public.coaching_classrooms (id) on delete cascade,
  student_id uuid not null references public.coaching_students (id) on delete cascade,
  level text not null check (level in ('Beginner', 'Intermediate', 'Advanced', 'Master')),
  attended boolean not null default false,
  joined_at timestamptz,
  left_at timestamptz,
  minutes integer not null default 0 check (minutes >= 0),
  games integer not null default 0 check (games >= 0),
  primary key (classroom_id, student_id)
);

create table if not exists public.coaching_materials (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.coaching_classrooms (id) on delete cascade,
  kind text not null default 'Link' check (kind in ('PGN', 'PDF', 'Study', 'Link')),
  title text not null,
  detail text,
  url text,
  created_at timestamptz not null default now()
);

create table if not exists public.coaching_notes (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.coaching_classrooms (id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_name text,
  note text not null,
  created_at timestamptz not null default now()
);

create index if not exists coaching_classrooms_scheduled_idx on public.coaching_classrooms (scheduled_at desc);
create index if not exists coaching_enrollments_student_idx on public.coaching_enrollments (student_id);
create index if not exists coaching_attendance_student_idx on public.coaching_attendance (student_id);
create index if not exists coaching_notes_classroom_idx on public.coaching_notes (classroom_id);

-- ---------------------------------------------------------------------------
-- Row Level Security — staff (coaches) manage everything, everyone else is denied.
-- Add parent / student read policies when their sign-in flow is wired up.
-- ---------------------------------------------------------------------------
alter table public.coaching_profiles enable row level security;
alter table public.coaching_students enable row level security;
alter table public.coaching_classrooms enable row level security;
alter table public.coaching_classroom_sessions enable row level security;
alter table public.coaching_enrollments enable row level security;
alter table public.coaching_attendance enable row level security;
alter table public.coaching_materials enable row level security;
alter table public.coaching_notes enable row level security;

revoke all on table
  public.coaching_profiles,
  public.coaching_students,
  public.coaching_classrooms,
  public.coaching_classroom_sessions,
  public.coaching_enrollments,
  public.coaching_attendance,
  public.coaching_materials,
  public.coaching_notes
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.coaching_profiles,
  public.coaching_students,
  public.coaching_classrooms,
  public.coaching_classroom_sessions,
  public.coaching_enrollments,
  public.coaching_attendance,
  public.coaching_materials,
  public.coaching_notes
to authenticated;

grant select, insert, update on table public.coaching_profiles to authenticated;

create policy coaching_profiles_self_select on public.coaching_profiles
  for select to authenticated using (id = auth.uid() or public.coaching_is_coach());
create policy coaching_profiles_self_insert on public.coaching_profiles
  for insert to authenticated with check (id = auth.uid());

create policy coaching_students_coach_all on public.coaching_students
  for all to authenticated using (public.coaching_is_coach()) with check (public.coaching_is_coach());
create policy coaching_classrooms_coach_all on public.coaching_classrooms
  for all to authenticated using (public.coaching_is_coach()) with check (public.coaching_is_coach());
create policy coaching_sessions_coach_all on public.coaching_classroom_sessions
  for all to authenticated using (public.coaching_is_coach()) with check (public.coaching_is_coach());
create policy coaching_enrollments_coach_all on public.coaching_enrollments
  for all to authenticated using (public.coaching_is_coach()) with check (public.coaching_is_coach());
create policy coaching_attendance_coach_all on public.coaching_attendance
  for all to authenticated using (public.coaching_is_coach()) with check (public.coaching_is_coach());
create policy coaching_materials_coach_all on public.coaching_materials
  for all to authenticated using (public.coaching_is_coach()) with check (public.coaching_is_coach());
create policy coaching_notes_coach_all on public.coaching_notes
  for all to authenticated using (public.coaching_is_coach()) with check (public.coaching_is_coach());

-- Seed your first coach after creating the Auth user:
-- insert into public.coaching_profiles (id, role, display_name) values ('<auth-user-uuid>', 'coach', 'Coach Name');
