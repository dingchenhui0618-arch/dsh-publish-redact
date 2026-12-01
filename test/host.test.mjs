import { strict as assert } from 'node:assert'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import { apply } from '../src/host.js'

function makeHome() {
  return mkdtempSync(join(tmpdir(), 'redact-home-'))
}

function setup(options) {
  const settings = options || {}
  const home = settings.home || makeHome()
  const statePath = settings.statePath || join(home, 'publish-redact.json')
  const listeners = new Map()
  const routes = []
  const toolDefs = []
  const disposers = []

  const webServer = {
    register(route) {
      if (settings.registerThrows === true) throw new Error('webServer.register is unavailable')
      routes.push(route)
      return function () {
        const index = routes.indexOf(route)
        if (index >= 0) routes.splice(index, 1)
      }
    },
  }
  const tools = {
    register(definition) {
      const entry = { definition: definition }
      toolDefs.push(entry)
      return function () {
        const index = toolDefs.indexOf(entry)
        if (index >= 0) toolDefs.splice(index, 1)
      }
    },
  }
  const workingDirectory = { get: function () { return settings.cwd || process.cwd() } }

  const services = { webServer: webServer, tools: tools, workingDirectory: workingDirectory }
  if (settings.noTools === true) delete services.tools
  if (settings.noWebServer === true) delete services.webServer

  const ctx = {
    get(name) { return services[name] },
    on(event, listener) {
      listeners.set(event, listener)
      const dispose = function () {
        if (listeners.get(event) === listener) listeners.delete(event)
      }
      disposers.push(dispose)
      return dispose
    },
    effect(fn) {
      const dispose = fn()
      const wrapped = typeof dispose === 'function' ? dispose : function () {}
      disposers.push(wrapped)
      return wrapped
    },
  }

  apply(ctx, {
    dshHome: home,
    statePath: statePath,
    mode: settings.mode,
    maxFileBytes: settings.maxFileBytes,
    maxFiles: settings.maxFiles,
    customerNames: settings.customerNames,
  })

  function tool(name) {
    const entry = toolDefs.find(function (candidate) { return candidate.definition.name === name })
    return entry ? entry.definition : undefined
  }

  async function runTool(name, args) {
    const definition = tool(name)
    assert.ok(definition, 'tool registered: ' + name)
    return definition.execute(args, { name: name, arguments: args, callId: 't1', agent: { id: 'a1' }, signal: { aborted: false } })
  }

  async function call(name, args, signal) {
    const listener = listeners.get('tools/pre-execute')
    assert.ok(listener, 'tools/pre-execute listener registered')
    let nextCalls = 0
    const next = async function () { nextCalls += 1; return { kind: 'allow' } }
    const result = await listener({
      name: name,
      arguments: args,
      callId: 'c1',
      agent: { id: 'a1' },
      signal: signal,
    }, next)
    return { result: result, nextCalls: nextCalls }
  }

  async function http(method, path, body) {
    const route = routes[0]
    assert.ok(route, 'panel route registered')
    const raw = body === undefined ? undefined : JSON.stringify(body)
    const req = Readable.from(raw === undefined ? [] : [raw])
    req.method = method
    req.url = '/dsh-publish-redact' + path
    let payload = ''
    const res = {
      statusCode: 200,
      setHeader() {},
      end(text) { payload = text },
    }
    await route.handler(req, res)
    let parsed = {}
    try {
      parsed = payload.length > 0 ? JSON.parse(payload) : {}
    } catch (error) {
      parsed = { raw: payload }
    }
    return { status: res.statusCode, body: parsed }
  }

  return {
    home: home,
    statePath: statePath,
    routes: routes,
    listeners: listeners,
    tools: toolDefs,
    tool: tool,
    runTool: runTool,
    call: call,
    http: http,
    readState() {
      return JSON.parse(readFileSync(statePath, 'utf8'))
    },
    dispose() {
      const pending = disposers.splice(0)
      for (const dispose of pending) dispose()
    },
  }
}

const PRICE_TEXT = '产品页\n价格：199 元\n库存：12 件'

test('a publish call with an unapproved price is denied before dispatch', async () => {
  const h = setup({})
  const out = await h.call('publish_page', { target: 'landing', text: PRICE_TEXT })
  assert.equal(out.result.kind, 'deny')
  assert.equal(out.nextCalls, 0)
  assert.match(out.result.reason, /未放行/)
  assert.match(out.result.reason, /价格/)
  const state = h.readState()
  assert.equal(state.items.length, 2)
  assert.equal(state.items[0].status, 'pending')
  assert.equal(state.attempts[0].decision, 'deny')
  assert.equal(state.attempts[0].blockers, 2)
})

test('approving each checklist item lets the identical publish through', async () => {
  const h = setup({})
  const out = await h.call('publish_page', { text: PRICE_TEXT })
  assert.equal(out.result.kind, 'deny')
  const state = await h.http('GET', '/state')
  const ids = state.body.items.map(function (item) { return item.id })

  const decided = await h.http('POST', '/decide', { ids: ids, status: 'approved', note: '确认可公开' })
  assert.equal(decided.status, 200)
  assert.equal(decided.body.counts.pending, 0)

  const again = await h.call('publish_page', { text: PRICE_TEXT })
  assert.equal(again.result.kind, 'allow')
  assert.equal(again.nextCalls, 1)
  const attempts = h.readState().attempts
  assert.equal(attempts[attempts.length - 1].decision, 'allow')
})

test('changing an approved price blocks the next publish again', async () => {
  const h = setup({})
  await h.call('publish_page', { text: '价格：199 元' })
  const item = (await h.http('GET', '/state')).body.items[0]
  await h.http('POST', '/decide', { ids: [item.id], status: 'approved' })
  const changed = await h.call('publish_page', { text: '价格：299 元' })
  assert.equal(changed.result.kind, 'deny')
  assert.equal(changed.nextCalls, 0)
})

test('a rejected item keeps blocking after a fresh scan', async () => {
  const h = setup({})
  await h.call('publish_page', { text: '客户：王总' })
  const item = (await h.http('GET', '/state')).body.items[0]
  await h.http('POST', '/decide', { ids: [item.id], status: 'rejected', note: '客户未授权' })
  const out = await h.call('publish_page', { text: '客户：王总' })
  assert.equal(out.result.kind, 'deny')
  assert.match(out.result.reason, /已拒绝|未放行/)
})

test('a live credential blocks and never reaches the state file or denial text', async () => {
  const secret = 'sk-zzzzzzzzzzzzzzzzzzzzzzzz'
  const h = setup({})
  const out = await h.call('publish_page', { text: 'api_key = ' + secret })
  assert.equal(out.result.kind, 'deny')
  assert.equal(new RegExp(secret).test(out.result.reason), false)
  const file = readFileSync(h.statePath, 'utf8')
  assert.equal(new RegExp(secret).test(file), false)
  const state = h.readState()
  const item = state.items.find(function (entry) { return entry.category === 'secret' })
  assert.ok(item)
  assert.equal(item.match, '[已隐藏]')
})

test('ordinary tools never reach the scanner or create checklist items', async () => {
  const h = setup({})
  const read = await h.call('read', { file_path: 'README.md' })
  const grep = await h.call('grep', { pattern: '价格' })
  assert.equal(read.result.kind, 'allow')
  assert.equal(grep.result.kind, 'allow')
  assert.equal(read.nextCalls, 1)
  const state = await h.http('GET', '/state')
  assert.equal(state.body.counts.total, 0)
  assert.equal(state.body.stats.intents, 0)
})

test('content mode records an unscanned publish instead of silently claiming success', async () => {
  const h = setup({})
  const out = await h.call('publish_page', {})
  assert.equal(out.result.kind, 'allow')
  assert.equal(out.nextCalls, 1)
  const state = await h.http('GET', '/state')
  assert.equal(state.body.stats.unscanned, 1)
  assert.equal(state.body.attempts[0].decision, 'unscanned')
  assert.match(state.body.attempts[0].reason, /未扫描/)
})

test('strict mode denies a publish whose content cannot be seen', async () => {
  const h = setup({ mode: 'strict' })
  const out = await h.call('publish_page', {})
  assert.equal(out.result.kind, 'deny')
  assert.equal(out.nextCalls, 0)
  assert.match(out.result.reason, /strict/)
})

test('a truncated scan is denied rather than treated as clear', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'redact-repo-'))
  writeFileSync(join(repo, 'README.md'), '# Demo\n\n价格：199 元\n', 'utf8')
  const h = setup({ cwd: repo, maxFileBytes: 20 })
  const out = await h.call('pwsh', { command: 'git push' })
  assert.equal(out.result.kind, 'deny')
  assert.match(out.result.reason, /扫描上限/)
  assert.equal(out.nextCalls, 0)
})

test('a scanner exception fails closed and is recorded as an error attempt', async () => {
  const h = setup({})
  const args = new Proxy({}, {
    ownKeys() { throw new Error('boom') },
    get() { return undefined },
  })
  const out = await h.call('publish_page', args)
  assert.equal(out.result.kind, 'deny')
  assert.match(out.result.reason, /扫描失败/)
  assert.match(out.result.reason, /boom/)
  const state = h.readState()
  assert.equal(state.attempts[0].decision, 'error')
})

test('a shell git push scans repository documents and blocks a priced README', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'redact-repo-'))
  writeFileSync(join(repo, 'README.md'), '# Demo\n\n价格：199 元\n', 'utf8')
  const h = setup({ cwd: repo })
  const blocked = await h.call('pwsh', { command: 'git push origin main' })
  assert.equal(blocked.result.kind, 'deny')
  assert.equal(blocked.nextCalls, 0)
  assert.match(blocked.result.reason, /README/)
  const item = (await h.http('GET', '/state')).body.items[0]
  await h.http('POST', '/decide', { ids: [item.id], status: 'approved' })
  const allowed = await h.call('pwsh', { command: 'git push origin main' })
  assert.equal(allowed.result.kind, 'allow')
  assert.equal(allowed.nextCalls, 1)
})

test('a command that merely mentions git push is ordinary work', async () => {
  const h = setup({})
  const out = await h.call('pwsh', { command: 'echo "git push"' })
  assert.equal(out.result.kind, 'allow')
  assert.equal(out.nextCalls, 1)
  assert.equal((await h.http('GET', '/state')).body.stats.intents, 0)
})

test('publish_scan lists every item without releasing anything', async () => {
  const h = setup({})
  const result = await h.runTool('publish_scan', { text: '价格：199 元\n客户：王总' })
  assert.equal(result.ok, true)
  assert.equal(result.findings.length, 2)
  assert.equal(result.release.pending, 2)
  assert.equal(result.release.clear, false)
  assert.equal(result.findings[0].status, 'pending')
  assert.equal(h.readState().items.length, 2)
})

test('publish_decide releases one item by id, and a rescan shows the new status', async () => {
  const h = setup({})
  const scan = await h.runTool('publish_scan', { text: '价格：199 元' })
  assert.equal(scan.release.clear, false)
  const decided = await h.runTool('publish_decide', { ids: [scan.findings[0].id], status: 'approved', note: '价格已批' })
  assert.equal(decided.ok, true)
  assert.equal(decided.release.clear, true)
  const rescan = await h.runTool('publish_scan', { text: '价格：199 元' })
  assert.equal(rescan.findings[0].status, 'approved')
  assert.equal(rescan.release.clear, true)
  const status = await h.runTool('publish_status', {})
  assert.equal(status.counts.total, 1)
  assert.equal(status.counts.approved, 1)
})

test('publish_scan reads explicit file paths', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'redact-files-'))
  const file = join(dir, 'draft.md')
  writeFileSync(file, '价格：199 元\n', 'utf8')
  const h = setup({})
  const result = await h.runTool('publish_scan', { paths: [file] })
  assert.equal(result.ok, true)
  assert.equal(result.findings.length, 1)
  assert.equal(result.scanned.files, 1)
  assert.match(result.findings[0].source, /draft\.md/)
})

test('publish_scan without content and publish_decide with bad input are explicit failures', async () => {
  const h = setup({})
  const noContent = await h.runTool('publish_scan', {})
  assert.equal(noContent.ok, false)
  assert.match(noContent.error, /text 或 paths/)
  const badStatus = await h.runTool('publish_decide', { ids: ['missing'], status: 'nope' })
  assert.equal(badStatus.ok, false)
  assert.match(badStatus.error, /status/)
  const noIds = await h.runTool('publish_decide', { ids: [], status: 'approved' })
  assert.equal(noIds.ok, false)
  assert.match(noIds.error, /至少一个/)
})

test('the panel can scan, report state, decide and clear', async () => {
  const h = setup({})
  const scan = await h.http('POST', '/scan', { text: '价格：199 元\nTODO' })
  assert.equal(scan.status, 200)
  assert.equal(scan.body.findings.length, 2)
  const state = await h.http('GET', '/state')
  assert.equal(state.body.counts.pending, 2)
  const ids = state.body.items.map(function (item) { return item.id })
  const decided = await h.http('POST', '/decide', { ids: [ids[0]], status: 'approved' })
  assert.equal(decided.status, 200)
  assert.equal(decided.body.counts.approved, 1)
  const cleared = await h.http('POST', '/clear', {})
  assert.equal(cleared.status, 200)
  const after = await h.http('GET', '/state')
  assert.equal(after.body.counts.total, 0)
})

test('the panel rejects invalid JSON and scans without content', async () => {
  const h = setup({})
  const bad = await h.http('POST', '/scan', 'not json')
  assert.equal(bad.status, 400)
  const empty = await h.http('POST', '/scan', {})
  assert.equal(empty.status, 400)
  assert.match(empty.body.error, /粘贴稿件/)
})

test('the panel state reports counters and the last scan', async () => {
  const h = setup({})
  const scan = await h.http('POST', '/scan', { text: '价格：199 元' })
  assert.equal(scan.body.scanned.truncated, false)
  const state = await h.http('GET', '/state')
  assert.equal(state.body.stats.intents, 0)
  assert.equal(state.body.counts.total, 1)
  assert.equal(state.body.lastScan.findings, 1)
  assert.equal(state.body.mode, 'content')
  assert.ok(state.body.statePath.endsWith('publish-redact.json'))
})

test('approvals survive a plugin unload and a fresh apply against the same state file', async () => {
  const home = makeHome()
  const first = setup({ home: home })
  await first.call('publish_page', { text: '价格：199 元' })
  const item = (await first.http('GET', '/state')).body.items[0]
  await first.http('POST', '/decide', { ids: [item.id], status: 'approved' })
  first.dispose()

  const second = setup({ home: home })
  const out = await second.call('publish_page', { text: '价格：199 元' })
  assert.equal(out.result.kind, 'allow')
  assert.equal(out.nextCalls, 1)
})

test('unloading removes the route, listener and all three tools', () => {
  const h = setup({})
  assert.equal(h.routes.length, 1)
  assert.ok(h.listeners.get('tools/pre-execute'))
  assert.equal(h.tools.length, 3)
  h.dispose()
  assert.equal(h.routes.length, 0)
  assert.equal(h.listeners.get('tools/pre-execute'), undefined)
  assert.equal(h.tools.length, 0)
})

test('a webServer that refuses to register does not take the gate down', async () => {
  const h = setup({ registerThrows: true })
  assert.equal(h.routes.length, 0)
  const out = await h.call('publish_page', { text: '价格：199 元' })
  assert.equal(out.result.kind, 'deny')
})

test('a host without a web server or a tools service still gates publishes', async () => {
  const noWeb = setup({ noWebServer: true })
  const noWebOut = await noWeb.call('publish_page', { text: '价格：199 元' })
  assert.equal(noWebOut.result.kind, 'deny')

  const noTools = setup({ noTools: true })
  assert.equal(noTools.tools.length, 0)
  const noToolsOut = await noTools.call('publish_page', { text: '价格：199 元' })
  assert.equal(noToolsOut.result.kind, 'deny')
})

test('an already-aborted publish call is passed through untouched', async () => {
  const h = setup({})
  const out = await h.call('publish_page', { text: '价格：199 元' }, { aborted: true })
  assert.equal(out.result.kind, 'allow')
  assert.equal(out.nextCalls, 1)
  assert.equal((await h.http('GET', '/state')).body.stats.intents, 0)
})

test('the configured customer list turns an unlabelled name into a checklist item', async () => {
  const h = setup({ customerNames: ['Acme'] })
  const out = await h.call('publish_page', { text: 'Thanks to Acme for the photos.' })
  assert.equal(out.result.kind, 'deny')
  assert.match(out.result.reason, /客户名/)
})
