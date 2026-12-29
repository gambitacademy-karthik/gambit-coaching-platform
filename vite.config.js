import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const rootDir = path.dirname(fileURLToPath(import.meta.url))
const sharedLibrariesDir = process.env.GAMBIT_SHARED_LIBRARIES_DIR
  ? path.resolve(rootDir, process.env.GAMBIT_SHARED_LIBRARIES_DIR)
  : path.resolve(rootDir, '../my-react-app/Shared Libraries')
const nodeModulesDir = path.join(rootDir, 'node_modules')

const PORTAL_MODES = ['coach', 'student']

// One repo, two separate online classrooms - one folder per portal:
//   npm run build:coach   -> "Coach Online Classroom"    folder (coach only)
//   npm run build:student -> "Student Online Classroom"  folder (student only)
// `--mode coach|student` or the VITE_PORTAL_MODE env flag selects the portal.
const PORTAL_OUTPUT_DIR = {
  coach: 'Coach Online Classroom',
  student: 'Student Online Classroom',
}
// GitHub Pages sub-paths (kebab-case, no spaces in URLs).
const PORTAL_PAGES_SLUG = {
  coach: 'coach-online-classroom',
  student: 'student-online-classroom',
}
const PORTAL_TITLE = {
  coach: 'Coach Online Classroom - Gambit Chess Academy',
  student: 'Student Online Classroom - Gambit Chess Academy',
}

function resolvePortalMode(mode) {
  if (PORTAL_MODES.includes(mode)) return mode
  const envFlag = String(process.env.VITE_PORTAL_MODE || '').toLowerCase()
  if (PORTAL_MODES.includes(envFlag)) return envFlag
  throw new Error('Choose a portal with --mode coach or --mode student (npm run dev:coach / dev:student).')
}

export default defineConfig(({ mode }) => {
  const portalMode = resolvePortalMode(mode)
  const defaultBase = process.env.GITHUB_ACTIONS === 'true'
    ? `/gambit-coaching-platform/${PORTAL_PAGES_SLUG[portalMode]}/`
    : '/'
  const outDir = PORTAL_OUTPUT_DIR[portalMode]

  return {
    // Hash routing is used so the built app works from any GitHub Pages sub-path.
    base: process.env.VITE_BASE_PATH ?? defaultBase,
    define: {
      // Literal string so the bundler can drop the other portal's code paths.
      'import.meta.env.VITE_PORTAL_MODE': JSON.stringify(portalMode),
    },
    plugins: [
      react(),
      {
        name: 'gambit-portal-title',
        transformIndexHtml(html) {
          return html.replace(/<title>.*?<\/title>/, `<title>${PORTAL_TITLE[portalMode]}</title>`)
        },
      },
    ],
    resolve: {
      // The shared board library lives outside this project, so bare `react` imports inside it
      // would otherwise resolve to whatever React copy sits above that folder (e.g. C:\Users\<name>\node_modules\react).
      // Pin every React import (app + shared library) to this project's single React copy, otherwise
      // the production build ships two React runtimes and hooks crash with "Cannot read properties of null (reading 'useState')".
      dedupe: ['react', 'react-dom'],
      alias: [
        { find: 'react/jsx-runtime', replacement: path.join(nodeModulesDir, 'react/jsx-runtime') },
        { find: 'react/jsx-dev-runtime', replacement: path.join(nodeModulesDir, 'react/jsx-dev-runtime') },
        { find: 'react-dom', replacement: path.join(nodeModulesDir, 'react-dom') },
        { find: 'react', replacement: path.join(nodeModulesDir, 'react') },
        // Portal entry: each build only pulls in its own pages.
        { find: '@portal/app', replacement: path.join(rootDir, 'src', 'portal', portalMode === 'student' ? 'StudentApp.jsx' : 'CoachApp.jsx') },
        // Stockfish is only downloaded by the coach build.
        { find: '@portal/engine-url', replacement: path.join(rootDir, 'src/portal', portalMode === 'student' ? 'engineUrl.student.js' : 'engineUrl.js') },
        { find: '@gambit/online-board', replacement: path.join(sharedLibrariesDir, 'online-class-chess-board') },
        { find: '@gambit/engine', replacement: path.join(sharedLibrariesDir, 'engine') },
        // The shared board lives outside this app, so point its bare imports at this app's node_modules.
        { find: 'chess.js', replacement: path.join(nodeModulesDir, 'chess.js') },
      ],
    },
    build: {
      outDir,
      emptyOutDir: true,
    },
    server: {
      fs: {
        allow: [rootDir, sharedLibrariesDir],
      },
    },
  }
})
