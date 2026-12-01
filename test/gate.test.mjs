import { strict as assert } from 'node:assert'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { collectContent, isPublishCommand, isPublishTool, readSourcesFromPaths } from '../src/collect.js'

const FAKE_KEY = 'sk-' + 'z'.repeat(24)

function makeRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'redact-repo-'))
  writeFileSync(join(dir, 'README.md'), '# Demo\n\n价格：199 元\n库存：12 件\n', 'utf8')
  mkdirSync(join(dir, 'docs'))
  writeFileSync(join(dir, 'docs', 'page.html'), '<h1>Demo</h1><p>客户：王总</p>', 'utf8')
  return dir
}

test('publish tool names and shell commands are recognised; ordinary ones are not', () => {
  assert.equal(isPublishTool('publish_page'), true)
  assert.equal(isPublishTool('export_site'), true)
  assert.equal(isPublishTool('deploy_preview'), true)
  assert.equal(isPublishTool('upload_asset'), true)
  assert.equal(isPublishTool('release_note'), true)
  assert.equal(isPublishTool('publish_scan'), false)
  assert.equal(isPublishTool('read'), false)
  assert.equal(isPublishTool('web_search'), false)

  assert.equal(isPublishCommand('git push origin main'), true)
  assert.equal(isPublishCommand('cd repo && git push'), true)
  assert.equal(isPublishCommand('gh repo create demo --public --source . --push'), true)
  assert.equal(isPublishCommand('npm publish --access public'), true)
  assert.equal(isPublishCommand('docker push registry/demo:latest'), true)
  assert.equal(isPublishCommand('echo "git push"'), false)
  assert.equal(isPublishCommand('git commit -m "git push docs"'), false)
  assert.equal(isPublishCommand('npm test'), false)
})

test('a publish tool call exposes its inline text, including nested fields', () => {
  const result = collectContent({
    name: 'publish_page',
    args: { target: 'landing', page: { html: '<p>价格：199 元</p>' } },
    cwd: process.cwd(),
  })
  assert.equal(result.applicable, true)
  assert.equal(result.intent, 'tool')
  assert.equal(result.sources.length >= 2, true)
  const text = result.sources.map(function (source) { return source.text }).join('\n')
  assert.match(text, /199/)
  assert.match(text, /landing/)
})

test('a shell publish command is scanned itself and its referenced notes file is read', () => {
  const repo = makeRepo()
  const notes = join(repo, 'docs', 'notes.md')
  writeFileSync(notes, '发布说明\n价格：199 元\n', 'utf8')
  const result = collectContent({
    name: 'pwsh',
    args: { command: 'gh release create v1.0 ' + notes },
    cwd: repo,
  })
  assert.equal(result.applicable, true)
  assert.equal(result.intent, 'command')
  const labels = result.sources.map(function (source) { return source.label })
  assert.ok(labels.includes('命令'))
  assert.ok(labels.some(function (label) { return label.indexOf('notes.md') >= 0 }), JSON.stringify(labels))
  const text = result.sources.map(function (source) { return source.text }).join('\n')
  assert.match(text, /199/)
})

test('git push and gh repo create scan the repository README and docs pages', () => {
  const repo = makeRepo()
  for (const command of ['git push origin main', 'gh repo create demo --public --source ' + repo + ' --push']) {
    const result = collectContent({ name: 'pwsh', args: { command: command }, cwd: repo })
    assert.equal(result.applicable, true)
    assert.equal(result.repoDir, repo)
    assert.ok(result.files >= 1, command)
    const text = result.sources.map(function (source) { return source.text }).join('\n')
    assert.match(text, /199/)
    assert.match(text, /王总/)
    assert.ok(result.sources.some(function (source) { return source.kind === 'file' }))
  }
})

test('npm publish scans the README because that is what the registry page shows', () => {
  const repo = makeRepo()
  const result = collectContent({ name: 'pwsh', args: { command: 'npm publish' }, cwd: repo })
  assert.equal(result.applicable, true)
  assert.ok(result.sources.some(function (source) { return /README\.md/.test(source.label) }))
})

test('a command that merely mentions git push is not a publish intent', () => {
  const result = collectContent({ name: 'pwsh', args: { command: 'echo "git push" > notes.txt' }, cwd: process.cwd() })
  assert.equal(result.applicable, false)
  assert.equal(result.sources.length, 0)
})

test('a credential in the publish command itself is visible to the scanner', () => {
  const result = collectContent({
    name: 'pwsh',
    args: { command: 'git push origin main && echo ' + FAKE_KEY },
    cwd: process.cwd(),
  })
  assert.equal(result.applicable, true)
  assert.equal(result.sources.map(function (source) { return source.text }).join('\n').includes(FAKE_KEY), true)
})

test('readSourcesFromPaths reads explicit documents and refuses directories outside the text list', () => {
  const repo = makeRepo()
  const result = readSourcesFromPaths([join(repo, 'README.md'), join(repo, 'docs')], repo, {})
  assert.equal(result.files, 2)
  assert.ok(result.sources.some(function (source) { return /README\.md/.test(source.label) }))
  assert.ok(result.sources.some(function (source) { return /page\.html/.test(source.label) }))
  const missing = readSourcesFromPaths([join(repo, 'missing.md')], repo, {})
  assert.equal(missing.files, 0)
})

test('an oversized document marks the collection as truncated instead of failing open', () => {
  const repo = makeRepo()
  const result = collectContent({
    name: 'pwsh',
    args: { command: 'gh repo create demo --source ' + repo + ' --push' },
    cwd: repo,
    settings: { maxFileBytes: 20 },
  })
  assert.equal(result.applicable, true)
  assert.equal(result.truncated, true)
  assert.equal(result.files, 0)
})

test('missing paths and weird argument shapes never throw', () => {
  for (const args of [undefined, null, {}, { command: 42 }, { command: '' }]) {
    const result = collectContent({ name: 'pwsh', args: args, cwd: process.cwd() })
    assert.equal(result.applicable, false)
    assert.equal(Array.isArray(result.sources), true)
  }
  const weird = collectContent({ name: 'publish_page', args: { text: 42, paths: [null, 7, ''] }, cwd: process.cwd() })
  assert.equal(weird.applicable, true)
  assert.equal(weird.sources.length, 0)
})

test('the collector caps files and reports truncation', () => {
  const repo = mkdtempSync(join(tmpdir(), 'redact-many-'))
  for (let index = 0; index < 15; index += 1) {
    writeFileSync(join(repo, 'readme-' + String(index) + '.md'), '价格：' + String(index) + ' 元\n', 'utf8')
  }
  writeFileSync(join(repo, 'README.md'), '价格：199 元\n', 'utf8')
  const result = collectContent({
    name: 'pwsh',
    args: { command: 'git push' },
    cwd: repo,
    settings: { maxFiles: 3 },
  })
  assert.equal(result.applicable, true)
  assert.equal(result.files, 3)
  assert.equal(result.truncated, true)
})
