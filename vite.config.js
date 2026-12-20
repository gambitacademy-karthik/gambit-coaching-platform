import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Hash routing is used so the built app works from any GitHub Pages sub-path.
export default defineConfig({
  base:
    process.env.VITE_BASE_PATH ??
    (process.env.GITHUB_ACTIONS === 'true' ? '/gambit-coaching-platform/' : '/'),
  plugins: [react()],
})
