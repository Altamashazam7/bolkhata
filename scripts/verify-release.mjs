import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const deploymentUrl = process.env.RELEASE_DEPLOYMENT_URL
const projectRef = process.env.SUPABASE_PROJECT_REF
const accessToken = process.env.SUPABASE_ACCESS_TOKEN

function requireEnvironment(name, value) {
  if (!value) throw new Error(`Missing required environment variable: ${name}`)
}

function parseMigrationVersions(payload) {
  const migrations = Array.isArray(payload) ? payload : payload.migrations
  if (!Array.isArray(migrations)) {
    throw new Error('Supabase migration history returned an unexpected response.')
  }
  return migrations.map((migration) => String(migration.version))
}

async function getLocalMigrationState() {
  const directory = join(process.cwd(), 'supabase', 'migrations')
  const files = (await readdir(directory)).filter((file) => file.endsWith('.sql')).sort()
  const hash = createHash('sha256')
  for (const file of files) {
    hash.update(file)
    hash.update(await readFile(join(directory, file)))
  }
  return {
    versions: files.map((file) => file.slice(0, file.indexOf('_'))),
    fingerprint: hash.digest('hex'),
  }
}

async function verifyMigrations(localState) {
  requireEnvironment('SUPABASE_PROJECT_REF', projectRef)
  requireEnvironment('SUPABASE_ACCESS_TOKEN', accessToken)

  const response = await fetch(
    `https://api.supabase.com/v1/projects/${projectRef}/migration-history`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    },
  )
  if (!response.ok) {
    throw new Error(`Supabase migration verification failed (${response.status}).`)
  }

  const remoteVersions = parseMigrationVersions(await response.json())
  const localSet = new Set(localState.versions)
  const remoteSet = new Set(remoteVersions)
  const missing = localState.versions.filter((version) => !remoteSet.has(version))
  const extra = remoteVersions.filter((version) => !localSet.has(version))

  if (missing.length || extra.length) {
    throw new Error(
      `Migration drift detected. Missing: ${missing.join(', ') || 'none'}; extra: ${extra.join(', ') || 'none'}.`,
    )
  }

  const latestLocal = localState.versions.at(-1)
  if (remoteVersions.at(-1) !== latestLocal) {
    throw new Error(`Latest migration ${latestLocal} is not applied in production.`)
  }
}

async function verifyDeployment(localState) {
  requireEnvironment('RELEASE_DEPLOYMENT_URL', deploymentUrl)
  const url = new URL('/build-info.json', deploymentUrl)
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Deployment build-info verification failed (${response.status}).`)
  }

  const buildInfo = await response.json()
  const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  if (buildInfo.commit !== sourceCommit) {
    throw new Error(
      `Deployment commit drift: production has ${buildInfo.commit}, source is ${sourceCommit}.`,
    )
  }
  if (buildInfo.migrationFingerprint !== localState.fingerprint) {
    throw new Error('Deployment migration fingerprint does not match the source commit.')
  }
}

function verifyCleanSource() {
  const status = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim()
  if (status) {
    throw new Error('Release verification requires a clean source worktree.')
  }
}

verifyCleanSource()
const localState = await getLocalMigrationState()
await verifyMigrations(localState)
await verifyDeployment(localState)
console.log(JSON.stringify({
  status: 'verified',
  latestMigration: localState.versions.at(-1),
  migrationFingerprint: localState.fingerprint,
  deploymentUrl,
}, null, 2))
