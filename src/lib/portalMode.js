// Which portal this bundle is: 'coach' or 'student', set by vite.config.js from
// `--mode coach` / `--mode student` (or the VITE_PORTAL_MODE env flag).
export const PORTAL_MODE = import.meta.env.VITE_PORTAL_MODE
