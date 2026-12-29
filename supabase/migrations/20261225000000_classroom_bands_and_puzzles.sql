-- Rename the four classroom levels to Classroom-1 … Classroom-4 and add the
-- puzzle library used by the live online-class board (previous / next puzzle).

-- 1. Drop the old level checks, migrate existing values, then add the new checks.
alter table public.coaching_students drop constraint if exists coaching_students_level_check;
alter table public.coaching_classroom_sessions drop constraint if exists coaching_classroom_sessions_level_check;
alter table public.coaching_enrollments drop constraint if exists coaching_enrollments_level_check;
alter table public.coaching_attendance drop constraint if exists coaching_attendance_level_check;

update public.coaching_students
set level = case level
  when 'Beginner' then 'Classroom-1'
  when 'Intermediate' then 'Classroom-2'
  when 'Advanced' then 'Classroom-3'
  when 'Master' then 'Classroom-4'
  else level
end
where level in ('Beginner', 'Intermediate', 'Advanced', 'Master');

update public.coaching_classroom_sessions
set level = case level
  when 'Beginner' then 'Classroom-1'
  when 'Intermediate' then 'Classroom-2'
  when 'Advanced' then 'Classroom-3'
  when 'Master' then 'Classroom-4'
  else level
end
where level in ('Beginner', 'Intermediate', 'Advanced', 'Master');

update public.coaching_enrollments
set level = case level
  when 'Beginner' then 'Classroom-1'
  when 'Intermediate' then 'Classroom-2'
  when 'Advanced' then 'Classroom-3'
  when 'Master' then 'Classroom-4'
  else level
end
where level in ('Beginner', 'Intermediate', 'Advanced', 'Master');

update public.coaching_attendance
set level = case level
  when 'Beginner' then 'Classroom-1'
  when 'Intermediate' then 'Classroom-2'
  when 'Advanced' then 'Classroom-3'
  when 'Master' then 'Classroom-4'
  else level
end
where level in ('Beginner', 'Intermediate', 'Advanced', 'Master');

alter table public.coaching_students alter column level set default 'Classroom-1';
alter table public.coaching_students
  add constraint coaching_students_level_check check (level in ('Classroom-1', 'Classroom-2', 'Classroom-3', 'Classroom-4'));
alter table public.coaching_classroom_sessions
  add constraint coaching_classroom_sessions_level_check check (level in ('Classroom-1', 'Classroom-2', 'Classroom-3', 'Classroom-4'));
alter table public.coaching_enrollments
  add constraint coaching_enrollments_level_check check (level in ('Classroom-1', 'Classroom-2', 'Classroom-3', 'Classroom-4'));
alter table public.coaching_attendance
  add constraint coaching_attendance_level_check check (level in ('Classroom-1', 'Classroom-2', 'Classroom-3', 'Classroom-4'));

-- 2. Puzzle library for the online-class chess board (Load Games/Positions + previous/next puzzle).
create table if not exists public.coaching_puzzles (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  meta text,
  fen text not null,
  solution text,
  group_name text not null default 'References',
  sort_order integer not null default 0,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists coaching_puzzles_sort_idx on public.coaching_puzzles (sort_order, created_at);

alter table public.coaching_puzzles enable row level security;

revoke all on table public.coaching_puzzles from public, anon;
grant select, insert, update, delete on table public.coaching_puzzles to authenticated;

drop policy if exists coaching_puzzles_read on public.coaching_puzzles;
create policy coaching_puzzles_read on public.coaching_puzzles
  for select to authenticated using (true);

drop policy if exists coaching_puzzles_coach_all on public.coaching_puzzles;
create policy coaching_puzzles_coach_all on public.coaching_puzzles
  for all to authenticated using (public.coaching_is_coach()) with check (public.coaching_is_coach());

insert into public.coaching_puzzles (title, meta, fen, solution, group_name, sort_order) values
  ('Italian Game — main line', 'Opening · Giuoco Piano', 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', 'Nf6', 'References', 1),
  ('King & queen mate', 'Endgame · technique', '8/8/8/8/8/2k5/8/K2Q4 w - - 0 1', 'Qd3+', 'References', 2),
  ('Rook & pawn finish', 'Endgame · conversion', '8/8/8/4k3/8/8/4P3/4K2R w K - 0 1', 'Rh5+', 'References', 3),
  ('Pins & discovered attacks — worksheet', 'PDF · 6 pages', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e4', 'PDF', 4),
  ('Back-rank mating patterns', 'PDF · 4 pages', '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'Ra8#', 'PDF', 5),
  ('Scholar’s mate trap', 'Masterbase · tactics', 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', 'Qxf7#', 'Masterbase', 6),
  ('Central tension — middlegame', 'Masterbase · strategy', 'r2q1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 8', 'Bg5', 'Masterbase', 7),
  ('Studies / Classroom-1 — Tactical motifs', 'Curriculum study', 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', 'Nf6', 'Studies', 8),
  ('Studies / Classroom-2 — Pawn structures', 'Curriculum study', 'r2q1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 8', 'Be3', 'Studies', 9)
on conflict do nothing;
