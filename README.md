# Gambit Coaching Platform

A standalone React + Vite coaching portal for Gambit Chess Academy: run four live classroom groups (Classroom-1 … Classroom-4), manage a student waiting room, teach on a synced online-class chess board with a proctored Jitsi video panel, and share attendance & games reports with parents.

This is an **original implementation** built from scratch (not copied from Chesslang or any vendor bundle).

## Live website (GitHub Pages)

| Page | Website address |
| --- | --- |
| Online classroom landing page | https://gambitacademy-karthik.github.io/gambit-coaching-platform/ |
| **Coach Online Classroom** | https://gambitacademy-karthik.github.io/gambit-coaching-platform/coach-online-classroom/ |
| **Student Online Classroom** | https://gambitacademy-karthik.github.io/gambit-coaching-platform/student-online-classroom/ |

Repository: https://github.com/gambitacademy-karthik/gambit-coaching-platform

## What is included (MVP)

| Screen | Route | What it does |
| --- | --- | --- |
| Login | `#/login` | Separate login pages: Coach Online Classroom (staff email + password with show/hide password, warm amber chessboard theme) and Student Online Classroom (registered parent mobile + date of birth) |
| Classrooms dashboard | `#/` | KPIs (total classes, total duration, active students), date filter, **waiting room** with Admit / Dismiss, live + completed classroom cards |
| Create classroom | `#/classrooms/new` | Title, searchable picker of **active students only** with removable chips; each chip has a dropdown to move that student to another classroom (coach can fix a student pushed into the wrong group). Classroom sessions: tick only the groups to run (Classroom-1 / Classroom-2 / Classroom-3 / Classroom-4 — **none selected by default**) with capacities. Each added student starts with no classroom selected; the coach picks their classroom from the chip dropdown (choosing one enables that classroom group). Defaults: Visibility **Private — invited students only**, **Open to all OFF**, **Notify via email OFF**, Scheduled OFF. Submitting validates that every ticked group has no stranded students |
| Classroom details | `#/classrooms/:id` | Attended/enrolled badges, session overview (only the groups this classroom runs), tabs: Students (Classroom column is a dropdown to move a student to another group of the same classroom), Leaderboard, Classroom Materials, Notes |
| Live classroom | `#/classrooms/:id/live` | Classroom-1…4 session tabs + shared **online-class chess board** (moves, playback `<` ← → `>`, Undo `U`, Flip `F`, draw arrows `A` + right-click drag, highlight squares `S`, pawn-structure blind mode `B`, all-square coordinates `C`, Setup Board editor, Copy FEN, Paste PGN `G`, Reset, illegal moves `I`, Move Assistance `M`, position search `Z` placeholder, Ask Question with timer/points/solution, Send Expression `N`, Record Screen, Erase annotations `Esc`, previous/next puzzle `‹ ›`). Real Stockfish (`E` plays the engine best move) for the coach only. **Jitsi External API panel auto-joins** (no Start video call gate, no popout/new-tab), display name `Coach`, Coach View / Student Locked toggle, student screen-share gate + proctoring alerts. Tabs: Moves, Chat, Leaderboard, Participants (+ waiting-room admits), Response poll, live Engine, Notes; *Load Games/Positions* drawer (demo library or Supabase `coaching_puzzles`); **"Moves are visible to participants"** and **Download PGN** |
| Student login & portal | `#/login` → `#/student` | Students sign in with the registered parent mobile number + date of birth, see their live classroom and join a read-only board that mirrors the coach (moves, flip, blind mode, annotations, questions, expressions). Their video auto-joins with their login name and asks them to share the entire screen; stopping the share, switching tabs, exiting fullscreen or losing focus raises an alert on the coach screen. Progress is at `#/reports` |
| Reports | `#/reports` | Attendance & games per student for a month / date range, attendance %, monthly trend, CSV export, print-friendly view for parents |
| Settings | `#/settings` | Student demographics with **Class Type** (Online / Offline / Both, from `students.class_type`), per-student **Restrict changes** lock (and Lock all), edit modal, parent report preferences, coach account + **Logout** |

Other details: dark icon sidebar, logout button in the sidebar and settings, responsive layout, hash-based routing (works on GitHub Pages sub-paths).

## Run locally

The Coach Online Classroom and the Student Online Classroom are two separate sites with separate login pages. Start each one in its own terminal:

```sh
npm install
npm run dev:coach     # Coach Online Classroom   -> http://localhost:4173/
npm run dev:student   # Student Online Classroom -> http://localhost:5173/
```

Without environment variables the Coach Online Classroom runs in **demo mode**: data is seeded and persisted in `localStorage`.

- **Coach demo login:** `coach@gambitchessacademy.com` / `gambit1234` (or any valid email + 4+ character password).
- **Student Online Classroom login:** registered parent/emergency mobile number + student date of birth (requires the Supabase environment variables).

```sh
npm run lint
```

### One repo, two builds - Coach Online Classroom and Student Online Classroom

The app is split at build time into two independent single-role sites. They share the same source, but each build only contains its own portal.

| Command | Online classroom | Output folder (in this project) | Notes |
| --- | --- | --- | --- |
| `npm run build:coach` | **Coach Online Classroom** | `Coach Online Classroom/` | Coach login + dashboard, create classroom, classroom details, reports, settings, live classroom, Stockfish engine |
| `npm run build:student` | **Student Online Classroom** | `Student Online Classroom/` | Student login (mobile + DOB), My classroom, live classroom (read-only board), My progress. No coach pages, no Stockfish binary |
| `npm run build` | Both | `Coach Online Classroom/`, `Student Online Classroom/` + GitHub Pages staging in `dist/` | cleans all previous outputs, builds both classrooms, then stages `dist/coach-online-classroom/`, `dist/student-online-classroom/` and `dist/index.html` |

- The portal is selected with the Vite mode `--mode coach` / `--mode student` or the `VITE_PORTAL_MODE=coach|student` env flag (`vite.config.js` turns it into `import.meta.env.VITE_PORTAL_MODE`). Entry points live in `src/portal/CoachApp.jsx` and `src/portal/StudentApp.jsx`.
- Local previews (each build served from its own folder):
  - `npm run preview:coach` -> `http://127.0.0.1:4173/` (serves `Coach Online Classroom/`)
  - `npm run preview:student` -> `http://127.0.0.1:5173/` (serves `Student Online Classroom/`)
  - `npm run dev:coach` -> `http://localhost:4173/` and `npm run dev:student` -> `http://localhost:5173/` start the Vite dev servers for each portal.
- On GitHub Pages (default base `/gambit-coaching-platform/`) the landing page at `/gambit-coaching-platform/` links to both: **Student Online Classroom** at `/gambit-coaching-platform/student-online-classroom/` and **Coach Online Classroom** at `/gambit-coaching-platform/coach-online-classroom/`. Each build shows its own name in the login heading, browser tab title and sidebar tooltip.

#### Login separation & role checks

- **Coach Online Classroom:** only the coach email + password form (no Student tab, no student fields). After `signInWithPassword` - and on every session restore - the app calls the Supabase SQL function `portal_is_staff()` (the same helper used by the staff RLS policies) and only creates a coach session when it returns `true`. Any other account (a student session, or any non-staff auth user) is signed out immediately, so "not a student" is never treated as "coach".
- **Student Online Classroom:** only the parent mobile + date of birth form (verified by the shared `verify-student` Edge Function). The student build never renders coach pages and rejects a staff session: an authenticated user without `user_metadata.student_id` is signed out.
- **What is in each bundle:** the student `Student Online Classroom/` build contains no coach pages (Dashboard, Create classroom, Classroom details, Settings) and no Stockfish asset; the shared live-classroom component and the shared login component remain in both bundles but every coach-only branch is gated by the portal mode and the server-side role check above. `Coach Online Classroom/` never exposes the student sign-in.
- **Future:** TOTP / Microsoft Authenticator MFA for coach accounts is planned as an additional factor on top of the staff check.

#### Browser storage keys, "remember me" and session expiry

| Key | Coach build | Student build |
| --- | --- | --- |
| Supabase auth token | `gambit_coach_auth_v1` | `gambit_student_auth_v1` (sessionStorage only) |
| "Remember" flag | `gambit_coach_remember_v1` | - |
| Live classroom state | `gambit_coach_live_state_v1` | `gambit_student_live_state_v1` |
| Demo state / demo session | `gambit_coach_demo_state_v1` / `gambit_coach_session_v1` | `gambit_student_demo_state_v1` / `gambit_student_session_v1` |
| Last coach email | `gambit_coach_last_email` | - |

- **Coach - "Remember this device"** (ticked by default, untick on shared computers): ticked -> the Supabase token is stored in `localStorage` and survives browser restarts; unticked -> the token is kept in `sessionStorage` only, so closing the tab/browser signs the coach out.
- **Student - short-lived sessions:** the token is always kept in `sessionStorage` (closing the tab/browser ends the session; reloading the same tab keeps it) and the portal signs the student out automatically after **30 minutes without interaction** (`STUDENT_IDLE_TIMEOUT_MS` in `src/lib/portalStorage.js`).
- Because the keys are namespaced per portal, the two builds can live on the same origin (GitHub Pages sub-paths) without ever reading each other's tokens or state.
- **Migration:** on first load the coach build moves the previous single-portal keys (`gambit_coaching_auth`, `gambit_coaching_platform_live_v1`, `gambit_coaching_platform_v2`, `gambit_coaching_session`) to the coach keys (only if the token is not a student token); the student build moves a legacy student token to `gambit_student_auth_v1` (only if it has `user_metadata.student_id`).

## Backend (Supabase) — next step

The UI is backed by a small local store (`src/lib/store.jsx`) so the prototype works immediately. The production data model is ready in [`supabase/migrations/20261221000000_coaching_platform.sql`](supabase/migrations/20261221000000_coaching_platform.sql) (profiles, students, classrooms, four classroom sessions per classroom, enrollments, attendance, materials, notes + RLS with a `coaching_is_coach()` helper). [`supabase/migrations/20261225000000_classroom_bands_and_puzzles.sql`](supabase/migrations/20261225000000_classroom_bands_and_puzzles.sql) renames Beginner/Intermediate/Advanced/Master to Classroom-1…4 and adds the `coaching_puzzles` table used by the board's puzzle library.

To switch to a real backend:

1. Create a Supabase project and apply both migrations.
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Replace the demo actions in `src/lib/store.jsx` with Supabase queries and enable Realtime presence for the waiting room (the `waitingRoom` array maps to a `classroom-presence` channel).

### Live session sync

`src/lib/liveSession.js` keeps the coach and students in sync per classroom session (`roomKey = classroomId:level`):

- When Supabase env vars are present it uses **Supabase Realtime Broadcast + Presence** on `gambit-live:<classroomId>:<level>`.
- Without Supabase it falls back to the browser **BroadcastChannel** so coach and student can be tested in two tabs/windows of the same browser (demo mode). Sessions show which transport is active in the classroom level bar.
- Synced events: board snapshot (start FEN, moves, view ply, orientation, blind mode, coordinates, arrows, highlights, free-move mode), lock state, proctoring alerts, questions/answers and expressions. Students also request a fresh snapshot when they join.

### Academy lobby (coach ⇄ student devices)

Classroom data lives in the coach's browser, so students on another device/origin learn about it through a second Realtime Broadcast channel, `gambit-live:academy-lobby` (`roomKey: 'academy-lobby'`, Supabase mode only):

- **Coach → students:** `lobby:classrooms` (snapshot of every live classroom: title, open-to-all, sessions, attendance), re-sent whenever a classroom changes, when a student says hello, and whenever a student joins the queue.
- **Student:** while on `#/student`, an enrolled student gets a toast “Live class started…” and is taken to the live room automatically. A student who is not enrolled sees a live card: **Ask to join class** (private) or is put in the waiting room automatically (Open to all).
- **Student → coach:** `lobby:join` adds the student (id, name, preferred classroom) to the coach's **Waiting room** on the dashboard and in the live room Participants tab.
- **Admitting:** `admitStudent` adds the student to the chosen session (their preferred classroom if the coach runs it, otherwise the coach's current tab), removes them from the waiting room and sends `lobby:admit` to that student only — the student gets a “You have been admitted…” toast and joins the live room automatically. The updated classroom snapshot is broadcast at the same time.
- **Ending:** `lobby:ended` (sent by **End Classroom**) shows the “Classroom ended” screen to every student, even those watching a different session tab (e.g. coach ends from Classroom-1 while the student is in Classroom-2), then returns them to *My classrooms*.
- **Supabase mode sign-in:** the login page uses the same design as the Student portal (`public/login-background.webp`). There is no role switch: the Coach Online Classroom shows only coach sign-in (staff email + password) and the Student Online Classroom shows only student sign-in (registered parent/emergency mobile + date of birth, verified by the shared `verify-student` Edge Function, which returns a real Supabase session).
- **Live student roster:** when Supabase is configured the portal never shows the demo/fake students. After coach sign-in it reads the shared `public.students` table (staff RLS) and maps `f_name`, `l_name`, `parent_name`, `parent_phone`, `dob`, `skills` (Beginner/Intermediate → Classroom-1/2…), `class_type` (Online/Offline/Both → Class Type in Student demographics) and `status` into the portal's student model (read-only). Settings shows the live list with a **Refresh students** button instead of demo editing. Live state is stored separately from the demo seed (`gambit_coach_live_state_v1` in the Coach build). Classrooms, attendance, waiting room, notes and materials are still created in the browser only until they are wired to Supabase tables.

## Notes on live class services

- **Shared board library**: the interactive board lives in `../my-react-app/Shared Libraries/online-class-chess-board` (React module `OnlineClassBoard`, `chessModel.js`, `engine.js`, modal/toolbar UI and CSS) and is imported through the `@gambit/online-board` alias in `vite.config.js`. The engine is the shared `Shared Libraries/engine/stockfish.js`, imported with Vite's `?url` and run in a Blob Web Worker. The Student portal can reuse the same folder.
- **Jitsi Meet**: the video panel uses the Jitsi **External API** (`https://<VITE_JITSI_DOMAIN>/external_api.js`) and auto-joins the room `GambitAcademy-<classroomId>-<level>` as soon as the live classroom opens, with the prejoin page disabled. **Default domain is `meet.opensuse.org`** because `meet.jit.si` now puts brand-new rooms behind a “waiting for a moderator — please log in” lobby, even for the first guest. The openSUSE community instance starts guest rooms immediately and allows embedding; set `VITE_JITSI_DOMAIN` in `.env.local` to use your own Jitsi Meet server or JaaS domain for production. Coach display name is `Coach`; students use their login name. The Popout and “Open in new tab” controls are removed, the Jitsi toolbar is restricted (mic, camera, desktop, participants, tile view, settings, hangup), fullscreen is disabled inside Jitsi and virtual backgrounds are disabled for students. The **Student Locked** toggle disconnects students from the room until the coach switches back to **Coach View**.
- **Exit vs End classroom**: the coach top bar has **Exit Classroom** and **End Classroom**. **Exit Classroom** only leaves the live room for the coach — the classroom stays live, students remain in the room, the lobby keeps announcing it, and the coach can reopen it from the dashboard. Only **End Classroom** (with confirmation) announces `lobby:ended`, marks the classroom completed and disconnects students, who see a “Classroom ended” screen and are returned to *My classrooms* automatically. Students have their own **Exit Classroom** that just returns them to *My classrooms*. Students no longer see the Classroom-1…4 tab bar — they only get their own class board. The coach's session bar always shows **Classroom-1, Classroom-2, Classroom-3 and Classroom-4** so the coach can switch groups with one click: groups ticked at creation show their student count, the others show `+` (dashed) and are opened on demand when selected (board, Jitsi room and an empty enrolment list are created for that group; existing groups and attendance are untouched).
- **Student proctoring**: students are asked to share their entire screen; when sharing stops, the tab is hidden, the window loses focus, fullscreen is exited or a popout is attempted, the student page broadcasts an alert that appears as a red banner, toast and beep on the coach screen. Browsers cannot forcibly select “Entire Screen” in the picker, and a second device or another monitor cannot be detected — these signals are best-effort. `JitsiPanel` exposes the student proctoring alerts.
- **Expressions (Send Expression / N)**: the Notify picker has Emoticons, Celebration, Characters, Appreciation and Award tabs. Drop your own licensed GIF files at `public/expressions/<category>/<id>.gif` (for example `public/expressions/emoticons/smile.gif`); until a GIF exists the matching emoji is shown. Copyrighted character GIFs are not bundled.
- **Screen recording**: the coach's Record Screen tool uses the browser Screen Capture API + MediaRecorder and downloads a `.webm` when stopped; allow screen capture when prompted.
- **Chess engine**: real Stockfish 10 (shared `stockfish.js`) runs in the browser for the coach only. `E` plays the engine's best move for the current position; `M` toggles Move Assistance (best-move hint arrow); the engine tool button / Engine tab shows eval, depth and top lines. Engine is disabled in Illegal Moves mode or when the position is not a legal chess position.
- **Waiting room**: in Supabase mode it is fed by the academy lobby (`lobby:join`) — students who ask to join (or are auto-queued for an Open-to-all class) appear on the coach's dashboard and in the live room Participants tab with a toast on the coach screen. In demo mode (no Supabase env) the lobby is disabled and the seeded entries remain.
- **Level rename migration**: existing localStorage demo data is migrated automatically from Beginner/Intermediate/Advanced/Master to Classroom-1…4 on load.

## Deploy to GitHub Pages

`.github/workflows/deploy-pages.yml` builds **both portals** and publishes `dist` on every push to `main` (optional `workflow_dispatch`). Set the repository **Actions variables** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_JITSI_DOMAIN` (Settings → Secrets and variables → Actions → Variables) so the deployed portals connect to Supabase instead of running in demo mode:

- `Coach Online Classroom/` -> staged as `dist/coach-online-classroom/` -> https://gambitacademy-karthik.github.io/gambit-coaching-platform/coach-online-classroom/ (Vite base `/gambit-coaching-platform/coach-online-classroom/`)
- `Student Online Classroom/` -> staged as `dist/student-online-classroom/` -> https://gambitacademy-karthik.github.io/gambit-coaching-platform/student-online-classroom/ (Vite base `/gambit-coaching-platform/student-online-classroom/`)
- `dist/index.html` -> landing page with two cards, **Student Online Classroom** and **Coach Online Classroom** (`scripts/write-landing.mjs`)

Under GitHub Actions the Vite base path is derived automatically per portal; override it with `VITE_BASE_PATH` if the repository name differs. The workflow checks out the shared `online-class-chess-board` and `engine` folders from `gambitacademy-karthik/students-portal` and points `GAMBIT_SHARED_LIBRARIES_DIR` at them. Locally the app uses `../my-react-app/Shared Libraries` by default. `scripts/clean-dist.mjs` wipes `dist/`, `Coach Online Classroom/` and `Student Online Classroom/` before each `npm run build` so old files never leak into the deploy.
