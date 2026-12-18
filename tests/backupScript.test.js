import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const scriptPath = fileURLToPath(new URL('../scripts/backup-supabase.sh', import.meta.url))
const projectRef = 'abcdefghijklmnopqrst'
const productionRef = 'dvsbzggrzedlamzbduuq'
const syntheticPassword = 'synthetic-only-password'

function createFixture({
  storageBuckets = 0,
  storageObjects = 0,
  pgMajor = 17,
  failDump = '',
} = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'bolkhata-backup-script-'))
  const outputDir = path.join(root, 'encrypted-volume')
  const binDir = path.join(root, 'bin')
  const passwordFile = path.join(root, 'db-password')
  const traceFile = path.join(root, 'supabase-args.txt')
  mkdirSync(outputDir)
  mkdirSync(binDir)
  writeFileSync(passwordFile, `${syntheticPassword}\n`)
  chmodSync(passwordFile, 0o600)

  const supabase = `#!/usr/bin/env bash
set -euo pipefail
  if [[ -n "\${SUPABASE_TEST_TRACE:-}" ]]; then
    redacted=()
    hide_next=0
    for arg in "$@"; do
      if ((hide_next)); then
        redacted+=('<password>')
        hide_next=0
      elif [[ "$arg" == "--password" ]]; then
        redacted+=("$arg")
        hide_next=1
      else
        redacted+=("$arg")
      fi
    done
    printf '%s\\n' "\${redacted[*]}" >>"$SUPABASE_TEST_TRACE"
  fi
if [[ "\${1:-}" == "--version" ]]; then
  printf '3.7.0\\n'
  exit 0
fi
if [[ "\${1:-}" == "db" && "\${2:-}" == "query" ]]; then
  printf '[{"backup_manifest":{"server_version":"17.12","counts":{"storage_buckets":${storageBuckets},"storage_objects":${storageObjects}}}}]\\n'
  exit 0
fi
if [[ "\${1:-}" == "db" && "\${2:-}" == "dump" ]]; then
  shift 2
  output=""
  auth_data=0
  data_only=0
  while (($#)); do
    case "$1" in
      --file) output="$2"; shift 2 ;;
      --schema=auth) auth_data=1; shift ;;
      --data-only) data_only=1; shift ;;
      *) shift ;;
    esac
  done
  if [[ "${failDump}" == "auth-data" && "$auth_data" == 1 && "$data_only" == 1 ]]; then
    printf 'synthetic CLI error\\n' >&2
    exit 9
  fi
  [[ -n "$output" ]]
  printf '%s\\n' '-- synthetic fixture; contains no real records' >"$output"
  exit 0
fi
exit 64
`
  writeTool(binDir, 'supabase', supabase)
  writeTool(binDir, 'docker', '#!/usr/bin/env bash\n[[ "${1:-}" == "info" ]] && printf "29.10\\n"\n')
  writeTool(binDir, 'findmnt', '#!/usr/bin/env bash\nprintf "fuse.gocryptfs\\n"\n')
  writeTool(binDir, 'pg_dump', `#!/usr/bin/env bash\nprintf 'pg_dump (PostgreSQL) ${pgMajor}.12\\n'\n`)
  writeTool(binDir, 'pg_restore', `#!/usr/bin/env bash\nprintf 'pg_restore (PostgreSQL) ${pgMajor}.12\\n'\n`)

  return { root, outputDir, passwordFile, binDir, traceFile }
}

function writeTool(directory, name, contents) {
  const file = path.join(directory, name)
  writeFileSync(file, contents)
  chmodSync(file, 0o700)
}

function runBackup(fixture, extra = [], sourceRef = projectRef) {
  const result = spawnSync('bash', [
    scriptPath,
    '--source-ref', sourceRef,
    '--confirm-source-ref', sourceRef,
    '--output-dir', fixture.outputDir,
    '--confirm-protected-destination',
    '--acknowledge-cli-password-argv',
    ...extra,
  ], {
    cwd: path.dirname(path.dirname(scriptPath)),
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${fixture.binDir}${path.delimiter}${process.env.PATH}`,
      SUPABASE_DB_PASSWORD_FILE: fixture.passwordFile,
      SUPABASE_TEST_TRACE: fixture.traceFile,
    },
  })
  return result
}

function cleanup(fixture) {
  rmSync(fixture.root, { recursive: true, force: true })
}

test('creates a protected synthetic bundle with checksums and no credential output', (t) => {
  const fixture = createFixture()
  t.after(() => cleanup(fixture))

  const result = runBackup(fixture)
  assert.equal(result.status, 0, `${result.stderr}\n${readFileSync(fixture.traceFile, 'utf8')}`)
  assert.match(result.stdout, /Checksums verified/)
  assert.equal(`${result.stdout}${result.stderr}`.includes(syntheticPassword), false)

  const match = result.stdout.match(/Backup bundle created: (.+)/)
  assert.ok(match)
  const bundleDir = match[1]
  const files = readdirSync(bundleDir).sort()
  assert.deepEqual(files, [
    'BUNDLE-MANIFEST.txt',
    'RESTORE-NOTES.txt',
    'SHA256SUMS',
    'auth-data.sql',
    'auth-schema.sql',
    'migration-history-data.sql',
    'migration-history-schema.sql',
    'public-data.sql',
    'public-schema.sql',
    'roles.sql',
    'source-baseline.json',
    'vault-data.sql',
    'vault-schema.sql',
  ])
  assert.equal(readFileSync(path.join(bundleDir, 'BUNDLE-MANIFEST.txt'), 'utf8').includes(syntheticPassword), false)
  const trace = readFileSync(fixture.traceFile, 'utf8')
  assert.equal(trace.includes(syntheticPassword), false)
  assert.match(trace, /db dump .*--schema=auth/)
  assert.match(trace, /db dump .*--schema=vault/)

  const checksum = spawnSync('sha256sum', ['--check', 'SHA256SUMS'], {
    cwd: bundleDir,
    encoding: 'utf8',
  })
  assert.equal(checksum.status, 0, checksum.stderr)
})

test('rejects a repository-relative backup destination before running dump commands', (t) => {
  const fixture = createFixture()
  t.after(() => cleanup(fixture))

  const result = spawnSync('bash', [
    scriptPath,
    '--source-ref', projectRef,
    '--confirm-source-ref', projectRef,
    '--output-dir', path.dirname(path.dirname(scriptPath)),
    '--confirm-protected-destination',
    '--acknowledge-cli-password-argv',
  ], {
    cwd: path.dirname(path.dirname(scriptPath)),
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${fixture.binDir}${path.delimiter}${process.env.PATH}`,
    },
  })

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /outside the Git repository/)
  assert.equal(readdirSync(fixture.outputDir).length, 0)
})

test('requires a separate production-export authorization for the production ref', (t) => {
  const fixture = createFixture()
  t.after(() => cleanup(fixture))

  const result = runBackup(fixture, [], productionRef)
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /production export requires the separate/)
  assert.equal(readdirSync(fixture.outputDir).length, 0)
})

test('refuses to create a claimed-complete bundle when Storage is populated', (t) => {
  const fixture = createFixture({ storageObjects: 1 })
  t.after(() => cleanup(fixture))

  const result = runBackup(fixture)
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /Storage buckets or objects exist/)
  assert.equal(readdirSync(fixture.outputDir).length, 0)
})

test('removes its own partial bundle and reports a dump failure', (t) => {
  const fixture = createFixture({ failDump: 'auth-data' })
  t.after(() => cleanup(fixture))

  const result = runBackup(fixture)
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /Auth data archive dump failed/)
  assert.match(result.stderr, /incomplete protected output removed/)
  assert.equal(readdirSync(fixture.outputDir).length, 0)
  assert.equal(`${result.stdout}${result.stderr}`.includes(syntheticPassword), false)
})

test('rejects a PostgreSQL client major that does not match the target', (t) => {
  const fixture = createFixture({ pgMajor: 18 })
  t.after(() => cleanup(fixture))

  const result = runBackup(fixture)
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /pg_dump major version must match expected PostgreSQL 17/)
  assert.equal(readdirSync(fixture.outputDir).length, 0)
})
