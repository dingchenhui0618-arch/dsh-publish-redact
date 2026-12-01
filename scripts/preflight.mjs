#!/usr/bin/env node
// Pre-push preflight. Three checks, no dependencies:
//
//   1. secret/token scan over every text file in the repository
//   2. .gitignore covers credentials, dependencies, logs and local state
//   3. expected-file cleanup: no temp files, no third-party copies, no stray
//      artifacts, and no unexpected paths at all
//
// This is a repository hygiene gate, not a replacement for GitHub secret
// scanning. It reports synthetic test fixtures (one repeated character after
// sk-) as ignored so the tests can keep using them without embedding a
// credential-shaped value in the allowlist itself.

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')

const EXPECTED = new Set([
  '.gitattributes',
  '.gitignore',
  '.github/workflows/ci.yml',
  'CHANGELOG.md',
  'LICENSE',
  'README.md',
  'SECURITY.md',
  'cordis.patch.yml',
  'docs/screenshot-1.png',
  'icon.svg',
  'locale/en.json',
  'locale/zh.json',
  'package.json',
  'screenshots.json',
  'src/client-css.cjs',
  'src/client.cjs',
  'src/collect.js',
  'src/host.js',
  'src/scan.js',
  'src/state.js',
  'scripts/build.mjs',
  'scripts/preflight.mjs',
  'scripts/wrap-client.mjs',
  'test/gate.test.mjs',
  'test/host.test.mjs',
  'test/scan.test.mjs',
  'test/state.test.mjs',
  'lib/client.js',
  'lib/collect.js',
  'lib/index.js',
  'lib/scan.js',
  'lib/state.js',
])

const REQUIRED_IGNORE = [
  'node_modules/',
  '*.log',
  '.env',
  '.env.*',
  '.npmrc',
  'publish-redact.json',
  '.publish-redact-state.json',
  '*.pem',
  '*.key',
  '*.p12',
  '*.pfx',
]

const SECRET_PATTERNS = [
  { name: 'GitHub token', pattern: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g },
  { name: 'GitHub fine-grained token', pattern: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g },
  { name: 'provider API key', pattern: /\bsk-[A-Za-z0-9_-]{16,}\b/g },
  { name: 'AWS access key', pattern: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'Slack token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
  { name: 'Google API key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { name: 'private key header', pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g },
  { name: 'bearer token', pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/g },
  { name: 'credential URL', pattern: /\b(?:postgres|postgresql|mysql|mongodb|redis|amqp|mssql):\/\/[^\s:@/]+:[^\s@/]{8,}@/g },
]

const TEMP_NAME = /(?:^|[\\/])(?:\.DS_Store|Thumbs\.db|.*\.(?:tmp|bak|orig|rej|zip|7z|tar|gz|log))$/i

function walk(dir, out) {
  for (const entry of readdirSync(dir)) {
    if (entry === '.git' || entry === 'node_modules') continue
    const absolute = join(dir, entry)
    const info = statSync(absolute)
    if (info.isDirectory()) walk(absolute, out)
    else out.push(relative(root, absolute).split(sep).join('/'))
  }
}

function isText(buffer) {
  if (buffer.includes(0)) return false
  return true
}

function isSynthetic(match) {
  // sk- followed by one repeated character (tests) or an obvious x-placeholder.
  if (/^sk-([A-Za-z0-9_])\1{15,}$/.test(match)) return true
  if (/^sk-[xX]{8,}$/.test(match)) return true
  return false
}

const files = []
walk(root, files)
const failures = []
const allowedSynthetic = []
let textFiles = 0

for (const rel of files) {
  const absolute = join(root, rel)
  let buffer
  try {
    buffer = readFileSync(absolute)
  } catch (error) {
    failures.push('cannot read ' + rel + ': ' + String(error.message || error))
    continue
  }
  if (!isText(buffer)) continue
  textFiles += 1
  const text = buffer.toString('utf8')
  const lines = text.split(/\r?\n/)
  for (let index = 0; index < lines.length; index += 1) {
    for (const rule of SECRET_PATTERNS) {
      rule.pattern.lastIndex = 0
      let match
      while ((match = rule.pattern.exec(lines[index])) !== null) {
        if (isSynthetic(match[0])) {
          allowedSynthetic.push(rel + ':' + String(index + 1) + ' ' + rule.name)
          continue
        }
        failures.push(rel + ':' + String(index + 1) + ' ' + rule.name + ' -> ' + match[0].slice(0, 8) + '…')
      }
    }
  }
}

if (files.includes('publish-redact.json')) failures.push('local checklist state is present in the repository')
if (files.some(function (rel) { return /^\.env(?:\.|$)/i.test(rel) })) failures.push('an .env file is present in the repository')
if (files.some(function (rel) { return /\.(?:pem|key|p12|pfx)$/i.test(rel) })) failures.push('a key material file is present in the repository')

const ignoreText = readFileSync(join(root, '.gitignore'), 'utf8')
for (const rule of REQUIRED_IGNORE) {
  if (ignoreText.indexOf(rule) < 0) failures.push('.gitignore is missing: ' + rule)
}

const unexpected = files.filter(function (rel) { return !EXPECTED.has(rel) })
for (const rel of unexpected) failures.push('unexpected file: ' + rel)
for (const rel of files) {
  if (TEMP_NAME.test(rel)) failures.push('temporary-looking file: ' + rel)
  const size = statSync(join(root, rel)).size
  if (size > 1024 * 1024) failures.push('file over 1 MiB: ' + rel + ' (' + String(size) + ' bytes)')
}

if (failures.length > 0) {
  console.error('PREFLIGHT FAILED')
  for (const failure of failures) console.error(' - ' + failure)
  process.exit(1)
}

console.log('PREFLIGHT PASS')
console.log('secret scan: 0 real credential hits across ' + String(textFiles) + ' text files')
if (allowedSynthetic.length > 0) {
  console.log('secret scan: ignored ' + String(allowedSynthetic.length) + ' synthetic test fixture(s):')
  for (const item of allowedSynthetic) console.log('  - ' + item)
}
console.log('.gitignore: required credential/dependency/state rules present')
console.log('file cleanup: ' + String(files.length) + ' expected files, no temp or third-party artifacts')
