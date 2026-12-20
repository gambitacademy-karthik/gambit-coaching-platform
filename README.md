# Gambit Coaching Platform

A standalone React + Vite coaching portal for Gambit Chess Academy: run four-level live classrooms, manage a student waiting room, teach on an interactive chess board with a Jitsi video panel, and share attendance & games reports with parents.

This is an **original implementation** built from scratch (not copied from Chesslang or any vendor bundle).

## What is included (MVP)

| Screen | Route | What it does |
| --- | --- | --- |
| Login | `#/login` | Coach sign-in with show/hide password, warm amber chessboard theme, demo-mode credentials |
| Classrooms dashboard | `#/` | KPIs (total classes, total duration, active students), date filter, **waiting room** with Admit / Dismiss, live + completed classroom cards |
| Create classroom | `#/classrooms/new` | Title, searchable student picker with removable chips, 4 level sessions (Beginner / Intermediate / Advanced / Master) with capacities, Public/Private, Open to all, Notify via email, Scheduled toggle |
| Classroom details | `#/classrooms/:id` | Attended/enrolled badges, session overview, tabs: Students, Leaderboard, Classroom Materials, Notes |
| Live classroom | `#/classrooms/:id/live` | Light classroom workspace: interactive board (`chess.js` legal moves, coordinates outside the board, solid pieces), 4 level session tabs, playback controls (first / previous / next / last, undo, flip, clear), board tools (analyse, expand, theme, copy FEN/PGN, live position, FEN info, load positions, help, reaction, video), **Jitsi Meet panel with Popout / Size, "Start video call" and Coach View / Student Locked toggle**, tabs: Moves, Chat, Leaderboard, Participants (+ waiting-room admits), Response poll, Engine, Notes, *Load Games/Positions* drawer (References, PDF, Masterbase, Studies), **"Moves are visible to participants"** switch and **Download PGN** |
| Student login & portal | `#/login` → `#/student` | Students sign in with their username + initial password (see Settings → *Click to Reveal*), see their live classroom and join it in a view-only board; their own progress is at `#/reports` |
| Reports | `#/reports` | Attendance & games per student for a month / date range, attendance %, monthly trend, CSV export, print-friendly view for parents |
| Settings | `#/settings` | Student demographics with per-student **Restrict changes** lock (and Lock all), edit modal, parent report preferences, coach account + **Logout** |

Other details: dark icon sidebar, logout button in the sidebar and settings, responsive layout, hash-based routing (works on GitHub Pages sub-paths).

## Run locally

```sh
npm install
npm run dev
```

Open the printed Vite URL. Without environment variables the app runs in **demo mode**: data is seeded and persisted in `localStorage`.

- **Coach demo login:** `coach@gambitchessacademy.com` / `gambit1234` (or any valid email + 4+ character password).
- **Student demo logins:** usernames `gambit_1` … `gambit_14` (e.g. `gambit_1` = Aarav Sharma) with initial password `gambit@123` (also shown in Settings → Student demographics → *Click to Reveal*).

```sh
npm run lint
npm run build
npm run preview
```

## Backend (Supabase) — next step

The UI is backed by a small local store (`src/lib/store.jsx`) so the prototype works immediately. The production data model is ready in [`supabase/migrations/20261221000000_coaching_platform.sql`](supabase/migrations/20261221000000_coaching_platform.sql) (profiles, students, classrooms, 4 level sessions per classroom, enrollments, attendance, materials, notes + RLS with a `coaching_is_coach()` helper).

To switch to a real backend:

1. Create a Supabase project and apply the migration.
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Replace the demo actions in `src/lib/store.jsx` with Supabase queries and enable Realtime presence for the waiting room (the `waitingRoom` array maps to a `classroom-presence` channel).

## Notes on live class services

- **Jitsi Meet**: the video panel embeds `https://meet.jit.si/GambitAcademy-<classroomId>-<level>`. `meet.jit.si` rooms are public by default — for a production academy use a JWT-protected Jitsi deployment (or 8x8 JaaS) and pass the token to the iframe. The **Student Locked** toggle hides and mutes the room for students until the coach switches back to **Coach View**.
- **Chess engine**: the Engine tab shows a demo evaluation. Connect the bundled Stockfish worker (like the Student Portal's `Shared Libraries/engine/stockfish.js`) for real analysis.
- **Waiting room presence**: in demo mode it is seeded; in production use Supabase Realtime Presence so students appear when they come online.

## Deploy to GitHub Pages

`.github/workflows/deploy-pages.yml` builds the app and publishes `dist` on every push to `main` (optional `workflow_dispatch`). The Vite base path defaults to `/gambit-coaching-platform/` under GitHub Actions; override it with `VITE_BASE_PATH` if the repository name differs.
