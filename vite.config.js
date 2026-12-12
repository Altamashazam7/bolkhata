import react from '@vitejs/plugin-react'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from 'vite'

function getBuildCommit() {
  const configuredCommit = process.env.VITE_BUILD_COMMIT ??
    process.env.VERCEL_GIT_COMMIT_SHA ??
    process.env.GITHUB_SHA

  if (configuredCommit) return configuredCommit

  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    throw new Error('Unable to determine the source commit for this build.')
  }
}

function getMigrationFingerprint() {
  const migrationsDirectory = join(process.cwd(), 'supabase', 'migrations')
  const hash = createHash('sha256')
  for (const file of readdirSync(migrationsDirectory).sort()) {
    hash.update(file)
    hash.update(readFileSync(join(migrationsDirectory, file)))
  }
  return hash.digest('hex')
}

function buildInfoPlugin() {
  return {
    name: 'bolkhata-build-info',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'build-info.json',
        source: JSON.stringify({
          commit: getBuildCommit(),
          migrationFingerprint: getMigrationFingerprint(),
        }),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), buildInfoPlugin()],
  build: {
    chunkSizeWarningLimit: 600,
  },
})
