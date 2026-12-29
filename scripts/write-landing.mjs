// After both portals are built into their own folders:
//   "Coach Online Classroom/"   - coach site
//   "Student Online Classroom/" - student site
// this script
//   1. writes a small landing page (dist/index.html) that links to both online classrooms,
//   2. copies the two sites into dist/ under kebab-case names for the GitHub Pages artifact:
//        dist/coach-online-classroom/   -> /gambit-coaching-platform/coach-online-classroom/
//        dist/student-online-classroom/ -> /gambit-coaching-platform/student-online-classroom/
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDir = path.join(rootDir, 'dist')
const SITES = [
  { src: 'Student Online Classroom', dest: 'student-online-classroom' },
  { src: 'Coach Online Classroom', dest: 'coach-online-classroom' },
]

for (const site of SITES) {
  const source = path.join(rootDir, site.src)
  if (!existsSync(source)) {
    console.error(`Missing build output: ${site.src}/ - run build:coach and build:student first.`)
    process.exit(1)
  }
  const target = path.join(distDir, site.dest)
  rmSync(target, { recursive: true, force: true })
  cpSync(source, target, { recursive: true })
}

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Gambit Chess Academy - Online Classrooms</title>
    <style>
      :root { color-scheme: light; }
      * { box-sizing: border-box; }
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 2rem;
        font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #1a0802; color: #fff7ec; }
      main { width: 100%; max-width: 760px; text-align: center; }
      p.eyebrow { margin: 0; color: #f59e0b; font-size: 0.75rem; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; }
      h1 { margin: 0.5rem 0 0.4rem; font-size: clamp(1.6rem, 3vw, 2.2rem); }
      p.sub { margin: 0 0 2rem; color: #f5d9b8; }
      .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem; }
      a.card { display: block; padding: 1.5rem 1.4rem; border-radius: 16px; text-decoration: none; text-align: left;
        background: rgb(255 255 255 / 97%); color: #0f172a; box-shadow: 0 24px 60px rgb(25 10 3 / 45%); transition: transform 0.15s ease; }
      a.card:hover { transform: translateY(-2px); }
      a.card strong { display: block; font-size: 1.15rem; margin-bottom: 0.35rem; }
      a.card span { color: #5b6478; font-size: 0.86rem; line-height: 1.5; }
      a.card small { display: inline-block; margin-top: 0.7rem; font-size: 0.7rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
      a.card.student strong { color: #b45309; }
      a.card.student small { color: #1d4ed8; }
      a.card.coach strong { color: #b45309; }
      a.card.coach small { color: #64748b; }
      .links { margin-top: 1.4rem; font-size: 0.75rem; color: #f5d9b8; word-break: break-all; }
    </style>
  </head>
  <body>
    <main>
      <p class="eyebrow">Gambit Chess Academy</p>
      <h1>Online Classrooms</h1>
      <p class="sub">Choose your online classroom.</p>
      <div class="cards">
        <a class="card student" href="./student-online-classroom/">
          <strong>Student Online Classroom</strong>
          <span>Sign in with your registered parent mobile number and date of birth to join your live chess class, watch the coach's board and share your screen.</span>
          <small>Students enter here</small>
        </a>
        <a class="card coach" href="./coach-online-classroom/">
          <strong>Coach Online Classroom</strong>
          <span>Academy staff only. Sign in with your coach email and password to run live classrooms, the interactive board and reports.</span>
          <small>Coaches only</small>
        </a>
      </div>
      <p class="links">Direct links: ./student-online-classroom/ &amp; ./coach-online-classroom/</p>
    </main>
  </body>
</html>
`

mkdirSync(distDir, { recursive: true })
writeFileSync(path.join(distDir, 'index.html'), html, 'utf8')
console.log('Landing page written to dist/index.html (links to ./student-online-classroom/ and ./coach-online-classroom/)')
console.log('GitHub Pages artifact staged in dist/: student-online-classroom/, coach-online-classroom/, index.html')
