import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const scriptPath = fileURLToPath(new URL('../scripts/backup-postgres17.sh', import.meta.url))

function writeExecutable(directory, name, contents) {
  const file = path.join(directory, name)
  writeFileSync(file, contents)
  chmodSync(file, 0o700)
}

test('direct PostgreSQL 17 tool refuses an unmounted destination', (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'bolkhata-direct17-'))
  const outputDir = path.join(root, 'output')
  const passwordFile = path.join(root, 'password')
  const binDir = path.join(root, 'bin')
  mkdirSync(outputDir)
  mkdirSync(binDir)
  writeFileSync(passwordFile, 'synthetic-only\n')
  chmodSync(passwordFile, 0o600)
  t.after(() => rmSync(root, { recursive: true, force: true }))

  writeExecutable(binDir, 'findmnt', '#!/usr/bin/env bash\nprintf "ext4\\n"\n')
  writeExecutable(binDir, 'docker', '#!/usr/bin/env bash\nexit 0\n')

  const result = spawnSync('bash', [
    scriptPath,
    '--host', '127.0.0.1',
    '--port', '55434',
    '--database', 'postgres',
    '--username', 'postgres',
    '--password-file', passwordFile,
    '--output-dir', outputDir,
    '--owner-approved-destination', outputDir,
    '--confirm-protected-destination',
  ], {
    cwd: path.dirname(path.dirname(scriptPath)),
    encoding: 'utf8',
    env: { ...process.env, PATH: `${binDir}:${process.env.PATH}` },
  })

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /mounted gocryptfs destination/)
})

test('direct PostgreSQL 17 tool refuses plaintext TLS downgrade on non-loopback hosts', (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'bolkhata-direct17-tls-'))
  const outputDir = path.join(root, 'output')
  const passwordFile = path.join(root, 'password')
  const binDir = path.join(root, 'bin')
  mkdirSync(outputDir)
  mkdirSync(binDir)
  writeFileSync(passwordFile, 'synthetic-only\n')
  chmodSync(passwordFile, 0o600)
  t.after(() => rmSync(root, { recursive: true, force: true }))

  const result = spawnSync('bash', [
    scriptPath,
    '--host', 'db.example.invalid',
    '--port', '5432',
    '--database', 'postgres',
    '--username', 'postgres',
    '--password-file', passwordFile,
    '--output-dir', outputDir,
    '--owner-approved-destination', outputDir,
    '--confirm-protected-destination',
    '--sslmode', 'disable',
  ], {
    cwd: path.dirname(path.dirname(scriptPath)),
    encoding: 'utf8',
    env: { ...process.env, PATH: `${binDir}:${process.env.PATH}` },
  })

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /require TLS/)
})

