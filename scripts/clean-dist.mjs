// Removes every previous build output so stale files from the old single-portal build
// (or from the other portal) can never end up in the deployed site.
import { rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUTPUT_DIRS = ['dist', 'Coach Online Classroom', 'Student Online Classroom']
for (const dir of OUTPUT_DIRS) {
  rmSync(path.join(rootDir, dir), { recursive: true, force: true })
}
console.log('Cleaned previous builds:', OUTPUT_DIRS.join(', '))
