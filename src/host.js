// Host half of dsh-publish-redact.
//
// Three surfaces share one release checklist:
//
//   tools/pre-execute      blocks a publish/export call while any scanned item
//                          in that call's visible content is not approved
//   publish_scan           lets the agent list the checklist before publishing
//   /dsh-publish-redact    the panel: paste a draft, approve or reject items
//
// Fail-closed is deliberate here. Unlike an advisory reviewer, a publish gate
// that crashes must not silently let the publish through: a scan error is a
// denial with the error text, recorded in the attempts list.

import { mkdirSync, readFileSync, renameSync, writeFileSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { collectContent, isPublishTool, readSourcesFromPaths } from './collect.js'
import { scanSources } from './scan.js'
import { STATUSES, createStore } from './state.js'

export const name = 'dsh-publish-redact'

const ROUTE = '/dsh-publish-redact'
const MAX_BODY = 1024 * 1024
const MAX_PANEL_TEXT = 1024 * 1024
const MAX_IDS = 240

function dshHome() {
  const fromEnv = process.env.DSH_HOME
  if (typeof fromEnv === 'string' && fromEnv.length > 0) return fromEnv
  return join(homedir(), '.dsh')
}

function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

function readBody(req) {
  return new Promise(function (resolve) {
    let raw = ''
    req.on('data', function (chunk) {
      raw += chunk
      if (raw.length > MAX_BODY) req.destroy()
    })
    req.on('end', function () {
      try {
        const parsed = raw.length > 0 ? JSON.parse(raw) : {}
        resolve(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {})
      } catch (error) {
        resolve(undefined)
      }
    })
    req.on('error', function () {
      resolve(undefined)
    })
  })
}

function methodFromUrl(url) {
  const path = String(url || '').split('?')[0]
  const rest = path.replace(/^\/dsh-publish-redact\/?/, '')
  return rest || 'state'
}

function readJson(path) {
  try {
    const text = readFileSync(path, 'utf8')
    if (text.trim().length === 0) return undefined
    const parsed = JSON.parse(text)
    return parsed && typeof parsed === 'object' ? parsed : undefined
  } catch (error) {
    return undefined
  }
}

function writeJsonAtomic(path, data) {
  mkdirSync(dirname(path), { recursive: true })
  const temp = path + '.tmp-' + String(process.pid) + '-' + String(Date.now())
  try {
    writeFileSync(temp, JSON.stringify(data), { encoding: 'utf8', mode: 0o600 })
    renameSync(temp, path)
  } catch (error) {
    try {
      unlinkSync(temp)
    } catch (inner) {
      // The temp file may not exist; nothing else to clean.
    }
    throw error
  }
}

function positive(value, fallback) {
  return Number.isInteger(value) && value > 0 ? value : fallback
}

function cleanList(value, maxItems, maxLength) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const entry of value) {
    if (typeof entry !== 'string') continue
    const trimmed = entry.trim()
    if (trimmed.length === 0 || trimmed.length > maxLength) continue
    out.push(trimmed)
    if (out.length >= maxItems) break
  }
  return out
}

function clip(text, max) {
  const value = String(text || '')
  return value.length > max ? value.slice(0, max - 1) + '…' : value
}

function releaseOf(items) {
  const seen = new Map()
  for (const item of items) seen.set(item.id, item)
  let pending = 0
  let approved = 0
  let rejected = 0
  for (const item of seen.values()) {
    if (item.status === 'approved') approved += 1
    else if (item.status === 'rejected') rejected += 1
    else pending += 1
  }
  return {
    checked: seen.size,
    pending: pending,
    approved: approved,
    rejected: rejected,
    clear: pending === 0 && rejected === 0,
    statuses: new Map(Array.from(seen.values()).map(function (item) { return [item.id, item.status] })),
  }
}

function findingView(finding, statuses) {
  return {
    id: finding.id,
    category: finding.category,
    label: finding.label,
    severity: finding.severity,
    line: finding.line,
    column: finding.column,
    source: finding.source,
    match: finding.match,
    snippet: finding.snippet,
    reason: finding.reason,
    status: statuses.get(finding.id) || 'pending',
  }
}

function toolTextForScan(value) {
  const lines = []
  lines.push('发布前扫描：' + String(value.scanned.sources) + ' 个来源，' + String(value.scanned.chars) + ' 字符，' + String(value.findings.length) + ' 项。')
  if (value.scanned.truncated) lines.push('注意：扫描达到上限，结果不是完整清单。')
  lines.push('放行清单：待放行 ' + String(value.release.pending) + ' · 已放行 ' + String(value.release.approved) + ' · 已拒绝 ' + String(value.release.rejected) + '。')
  if (value.findings.length === 0) {
    lines.push('没有命中价格、库存、凭据、客户名或未确认字段。')
    return lines.join('\n')
  }
  for (const item of value.findings.slice(0, 30)) {
    lines.push('[' + (item.status === 'approved' ? '已放行' : item.status === 'rejected' ? '已拒绝' : '待放行') + '] ' + item.label + ' · 第 ' + String(item.line) + ' 行 · ' + item.snippet)
  }
  if (value.findings.length > 30) lines.push('……其余 ' + String(value.findings.length - 30) + ' 项见面板。')
  if (value.release.clear === false) lines.push('发布闸门当前为拦截状态：先用 publish_decide 或面板逐项放行。')
  return lines.join('\n')
}

function toolTextForStatus(snapshot) {
  const counts = snapshot.counts
  const lines = [
    '放行清单：共 ' + String(counts.total) + ' 项，待放行 ' + String(counts.pending) + '，已放行 ' + String(counts.approved) + '，已拒绝 ' + String(counts.rejected) + '。',
    counts.pending + counts.rejected === 0 ? '闸门状态：放行。' : '闸门状态：拦截。',
  ]
  for (const item of snapshot.items.slice(0, 20)) {
    lines.push('[' + (item.status === 'approved' ? '已放行' : item.status === 'rejected' ? '已拒绝' : '待放行') + '] ' + item.id + ' · ' + item.label + ' · ' + item.snippet)
  }
  if (snapshot.items.length > 20) lines.push('……其余条目见面板。')
  return lines.join('\n')
}

function toolTextForDecision(value) {
  const parts = ['已更新 ' + String(value.updated.length) + ' 项。']
  if (value.unknown.length > 0) parts.push('未找到 ' + String(value.unknown.length) + ' 个 id。')
  if (value.release) {
    parts.push('当前清单：待放行 ' + String(value.release.pending) + '，已放行 ' + String(value.release.approved) + '，已拒绝 ' + String(value.release.rejected) + '。')
    parts.push(value.release.clear ? '闸门状态：放行。' : '闸门状态：拦截。')
  }
  return parts.join(' ')
}

export function apply(ctx, config) {
  const settings = config && typeof config === 'object' ? config : {}
  const home = typeof settings.dshHome === 'string' && settings.dshHome.length > 0 ? settings.dshHome : dshHome()
  const statePath = typeof settings.statePath === 'string' && settings.statePath.length > 0
    ? settings.statePath
    : join(home, 'publish-redact.json')
  const mode = settings.mode === 'strict' ? 'strict' : 'content'
  const customerNames = cleanList(settings.customerNames, 40, 80)
  const maxFileBytes = positive(settings.maxFileBytes, 512 * 1024)
  const maxFiles = positive(settings.maxFiles, 10)
  const capture = {
    maxFileBytes: maxFileBytes,
    maxFiles: maxFiles,
  }

  const initial = readJson(statePath)
  const store = createStore(initial, {})
  const stats = { calls: 0, intents: 0, scanned: 0, allowed: 0, denied: 0, unscanned: 0, failed: 0, persistFailed: 0 }
  let lastScan

  function persist() {
    try {
      writeJsonAtomic(statePath, store.toJSON())
    } catch (error) {
      stats.persistFailed += 1
      // In-memory state still gates this process; only durability is lost.
    }
  }

  function cwdFor(exec) {
    try {
      const working = ctx.get('workingDirectory')
      if (working !== undefined && typeof working.get === 'function' && exec !== undefined && exec.agent !== undefined) {
        const dir = working.get(exec.agent)
        if (typeof dir === 'string' && dir.length > 0) return dir
      }
    } catch (error) {
      // Fall through to the process directory.
    }
    return process.cwd()
  }

  function scanNow(sources, meta) {
    const result = scanSources(sources, { customerNames: customerNames })
    const assessment = store.assess(result.findings)
    const snapshot = store.snapshot()
    const release = releaseOf(assessment.items)
    lastScan = {
      at: Date.now(),
      target: meta && meta.target ? String(meta.target) : '',
      tool: meta && meta.tool ? String(meta.tool) : '',
      sources: sources.length,
      chars: result.chars,
      files: sources.filter(function (source) { return source.kind === 'file' }).length,
      findings: result.findings.length,
      truncated: result.truncated || (meta && meta.truncated === true),
      byCategory: result.byCategory,
    }
    persist()
    return { result: result, assessment: assessment, release: release, snapshot: snapshot }
  }

  function denyReason(blockers, assessment) {
    const categories = {}
    for (const item of blockers) categories[item.label] = (categories[item.label] || 0) + 1
    const summary = Object.keys(categories).map(function (key) { return key + ' ×' + String(categories[key]) }).join('、')
    const samples = blockers.slice(0, 3).map(function (item) {
      return item.label + ' · ' + clip(item.source, 40) + ' · 第 ' + String(item.line) + ' 行 · ' + clip(item.snippet, 60)
    })
    const more = blockers.length > samples.length ? '；另 ' + String(blockers.length - samples.length) + ' 项' : ''
    const purpose = assessment && assessment.created > 0 ? '本次扫描新增 ' + String(assessment.created) + ' 项。' : ''
    return '[发布闸门] ' + String(blockers.length) + ' 项未放行（' + summary + '）：' + samples.join('；') + more +
      '。' + purpose + '在「发布闸门」面板逐项放行后再发布。'
  }

  // The one hook that can actually stop a publish. It never answers "ask":
  // approval prompts disabled would degrade ask to deny and kill ordinary work,
  // while an allow/deny answer is the contract this plugin exists to provide.
  ctx.on('tools/pre-execute', async function (exec, next) {
    const started = Date.now()
    stats.calls += 1
    try {
      const args = exec && exec.arguments
      const name = exec && typeof exec.name === 'string' ? exec.name : ''
      if (exec && exec.signal !== undefined && exec.signal.aborted === true) return next()
      const content = collectContent({
        name: name,
        args: args,
        cwd: cwdFor(exec),
        settings: capture,
      })
      if (!content.applicable) return next()
      stats.intents += 1
      const tool = isPublishTool(name) ? name : 'shell publish command'

      if (content.sources.length === 0) {
        if (mode === 'strict') {
          stats.denied += 1
          const reason = '[发布闸门] strict 模式：调用参数与引用文档里没有可扫描的稿件，发布被拦截。先用 publish_scan 指定稿件路径并放行清单。'
          store.recordAttempt({ at: started, tool: tool, decision: 'deny', blockers: 0, scanned: 0, files: 0, reason: reason, ms: Date.now() - started })
          persist()
          return { kind: 'deny', reason: reason }
        }
        stats.unscanned += 1
        store.recordAttempt({
          at: started, tool: tool, decision: 'unscanned', blockers: 0, scanned: 0, files: 0,
          reason: 'content 模式：调用没有暴露可扫描内容，已记录为未扫描放行。', ms: Date.now() - started,
        })
        persist()
        return next()
      }

      if (content.truncated) {
        stats.denied += 1
        const reason = '[发布闸门] 稿件超过扫描上限（文件数/单文件/总字符），无法确认全部内容，发布被拦截。减少一次发布涉及的文件，或提高 config.maxFiles。'
        store.recordAttempt({
          at: started, tool: tool, decision: 'deny', blockers: 0, scanned: content.sources.length, files: content.files,
          reason: reason, ms: Date.now() - started,
        })
        persist()
        return { kind: 'deny', reason: reason }
      }

      stats.scanned += 1
      const scan = scanNow(content.sources, { tool: tool })
      if (scan.result.truncated) {
        stats.denied += 1
        const reason = '[发布闸门] 命中数量超过清单上限，结果被截断，发布被拦截。缩小扫描范围或先逐项清理清单。'
        store.recordAttempt({
          at: started, tool: tool, decision: 'deny', blockers: 0, scanned: content.sources.length, files: content.files,
          reason: reason, ms: Date.now() - started,
        })
        persist()
        return { kind: 'deny', reason: reason }
      }

      const blockers = scan.assessment.blockers
      if (blockers.length > 0) {
        stats.denied += 1
        const reason = denyReason(blockers, scan.assessment)
        store.recordAttempt({
          at: started, tool: tool, decision: 'deny', blockers: blockers.length,
          scanned: content.sources.length, files: content.files, reason: reason, ms: Date.now() - started,
        })
        persist()
        return { kind: 'deny', reason: reason }
      }

      stats.allowed += 1
      store.recordAttempt({
        at: started, tool: tool, decision: 'allow', blockers: 0,
        scanned: content.sources.length, files: content.files, reason: '', ms: Date.now() - started,
      })
      persist()
      return next()
    } catch (error) {
      stats.failed += 1
      const message = String((error && error.message) || error)
      try {
        store.recordAttempt({
          at: started, tool: exec && exec.name ? String(exec.name) : 'unknown', decision: 'error',
          reason: '扫描失败：' + message, ms: Date.now() - started,
        })
        persist()
      } catch (inner) {
        // Persistence must never replace the gate's own denial.
      }
      return { kind: 'deny', reason: '[发布闸门] 扫描失败，发布被拦截：' + message }
    }
  })

  // Model-facing half. The agent can list the checklist, and is told that a
  // scan alone does not release anything.
  ctx.effect(function () {
    const tools = ctx.get('tools')
    if (tools === undefined || typeof tools.register !== 'function') return function () {}
    const disposers = []

    function register(definition) {
      try {
        const dispose = tools.register(definition)
        if (typeof dispose === 'function') disposers.push(dispose)
      } catch (error) {
        if (typeof console !== 'undefined' && console.warn) console.warn('[dsh-publish-redact] tool registration failed', error)
      }
    }

    register({
      name: 'publish_scan',
      description:
        '发布前扫描稿件，把价格、库存、密钥/凭据、客户名与未确认字段逐项列成放行清单。' +
        '扫描不会自动放行任何一项，也不会发出去：必须由人或 publish_decide 逐项确认。' +
        'text 是直接粘贴的稿件；paths 是要读取的 .md/.html/.txt/.json/.yaml 等文档路径（相对当前工作目录）。',
      parameters: {
        type: 'object',
        properties: {
          text: { type: 'string', description: '直接粘贴的稿件正文，可选' },
          paths: {
            type: 'array',
            description: '要扫描的文档路径或目录，可选',
            items: { type: 'string' },
          },
          target: { type: 'string', description: '这次发布的页面或渠道名，用于面板显示，可选' },
        },
        additionalProperties: false,
      },
      output: {
        schema: {
          type: 'object',
          properties: {
            ok: { type: 'boolean' },
            scanned: {
              type: 'object',
              properties: {
                sources: { type: 'integer' },
                files: { type: 'integer' },
                chars: { type: 'integer' },
                truncated: { type: 'boolean' },
              },
              required: ['sources', 'files', 'chars', 'truncated'],
              additionalProperties: false,
            },
            release: {
              type: 'object',
              properties: {
                checked: { type: 'integer' },
                pending: { type: 'integer' },
                approved: { type: 'integer' },
                rejected: { type: 'integer' },
                clear: { type: 'boolean' },
              },
              required: ['checked', 'pending', 'approved', 'rejected', 'clear'],
              additionalProperties: false,
            },
            findings: { type: 'array', items: { type: 'object' } },
            error: { type: 'string' },
          },
          required: ['ok'],
          additionalProperties: false,
        },
        render: function (args, value) {
          return [{ type: 'text', text: value.ok === false ? String(value.error || '扫描失败') : toolTextForScan(value) }]
        },
      },
      async execute(args, exec) {
        const input = args && typeof args === 'object' ? args : {}
        const cwd = cwdFor(exec)
        const sources = []
        if (typeof input.text === 'string' && input.text.length > 0) {
          const text = input.text.length > MAX_PANEL_TEXT ? input.text.slice(0, MAX_PANEL_TEXT) : input.text
          sources.push({ label: 'publish_scan 文本', text: text, kind: 'inline' })
        }
        const paths = cleanList(input.paths, maxFiles * 2, 400)
        let readTruncated = false
        if (paths.length > 0) {
          const read = readSourcesFromPaths(paths, cwd, capture)
          for (const source of read.sources) sources.push(source)
          readTruncated = read.truncated
        }
        if (sources.length === 0) {
          return { ok: false, error: '请提供 text 或 paths：发布前扫描需要能看到稿件内容。' }
        }
        const scan = scanNow(sources, { target: input.target, tool: 'publish_scan', truncated: readTruncated })
        const statuses = new Map(scan.assessment.items.map(function (item) { return [item.id, item.status] }))
        return {
          ok: true,
          scanned: {
            sources: sources.length,
            files: sources.filter(function (source) { return source.kind === 'file' }).length,
            chars: scan.result.chars,
            truncated: scan.result.truncated || readTruncated,
          },
          release: {
            checked: scan.assessment.items.length,
            pending: scan.release.pending,
            approved: scan.release.approved,
            rejected: scan.release.rejected,
            clear: scan.release.clear,
          },
          findings: scan.result.findings.map(function (finding) { return findingView(finding, statuses) }),
        }
      },
    })

    register({
      name: 'publish_decide',
      description:
        '逐项处理发布放行清单：approved 表示“这一项确认可以公开”，rejected 表示“这一项必须改掉”。' +
        '不会发布任何内容；它只改变闸门状态。id 来自 publish_scan 或面板。',
      parameters: {
        type: 'object',
        properties: {
          ids: { type: 'array', description: '清单项 id', items: { type: 'string' } },
          status: { type: 'string', description: 'approved / rejected / pending', enum: STATUSES },
          note: { type: 'string', description: '放行或拒绝的理由，可选' },
        },
        required: ['ids', 'status'],
        additionalProperties: false,
      },
      output: {
        schema: {
          type: 'object',
          properties: {
            ok: { type: 'boolean' },
            updated: { type: 'array', items: { type: 'object' } },
            unknown: { type: 'array', items: { type: 'string' } },
            release: { type: 'object' },
            error: { type: 'string' },
          },
          required: ['ok'],
          additionalProperties: false,
        },
        render: function (args, value) {
          return [{ type: 'text', text: value.ok === false ? String(value.error || '更新失败') : toolTextForDecision(value) }]
        },
      },
      async execute(args) {
        const input = args && typeof args === 'object' ? args : {}
        const ids = cleanList(input.ids, MAX_IDS, 80)
        if (ids.length === 0) return { ok: false, error: '请提供至少一个清单项 id。' }
        if (!STATUSES.includes(input.status)) return { ok: false, error: 'status 必须是 approved / rejected / pending。' }
        const result = store.decide(ids, input.status, typeof input.note === 'string' ? input.note : '')
        const snapshot = store.snapshot()
        persist()
        return {
          ok: result.ok,
          updated: result.updated.map(function (item) { return { id: item.id, label: item.label, status: item.status, snippet: item.snippet } }),
          unknown: result.unknown,
          release: {
            pending: snapshot.counts.pending,
            approved: snapshot.counts.approved,
            rejected: snapshot.counts.rejected,
            clear: snapshot.counts.pending === 0 && snapshot.counts.rejected === 0,
          },
          error: result.ok ? undefined : (result.error || '没有匹配的清单项。'),
        }
      },
    })

    register({
      name: 'publish_status',
      description: '读取当前发布放行清单与闸门状态，不扫描、不发布、不修改任何条目。',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      output: {
        schema: {
          type: 'object',
          properties: {
            ok: { type: 'boolean' },
            counts: { type: 'object' },
            items: { type: 'array', items: { type: 'object' } },
            attempts: { type: 'array', items: { type: 'object' } },
            mode: { type: 'string' },
          },
          required: ['ok', 'counts', 'items'],
          additionalProperties: true,
        },
        render: function (args, value) {
          return [{ type: 'text', text: toolTextForStatus(value) }]
        },
      },
      async execute() {
        const snapshot = store.snapshot()
        return {
          ok: true,
          counts: snapshot.counts,
          items: snapshot.items,
          attempts: snapshot.attempts,
          mode: mode,
        }
      },
    })

    return function () {
      while (disposers.length > 0) {
        const dispose = disposers.pop()
        try {
          dispose()
        } catch (error) {
          // Unload must not cascade one failing disposer into the rest.
        }
      }
    }
  })

  // Panel route. Like warden, the panel is the disposable half: a changed
  // webServer contract must not take the publish gate down with it.
  ctx.effect(function () {
    let disposeRoute
    try {
      const webServer = ctx.get('webServer')
      if (webServer === undefined || typeof webServer.register !== 'function') return function () {}
      disposeRoute = webServer.register({
        kind: 'prefix',
        path: ROUTE,
        handler: async function (req, res) {
          try {
            const method = methodFromUrl(req.url)
            if (req.method === 'GET' || method === 'state') {
              const snapshot = store.snapshot()
              sendJson(res, 200, {
                stats: stats,
                mode: mode,
                statePath: statePath,
                customerNames: customerNames.length,
                limits: { maxFileBytes: maxFileBytes, maxFiles: maxFiles },
                lastScan: lastScan || null,
                items: snapshot.items,
                counts: snapshot.counts,
                attempts: snapshot.attempts,
                updatedAt: snapshot.updatedAt,
              })
              return
            }
            if (req.method !== 'POST') {
              sendJson(res, 405, { error: 'method not allowed' })
              return
            }
            const body = await readBody(req)
            if (body === undefined) {
              sendJson(res, 400, { error: 'invalid JSON body' })
              return
            }

            if (method === 'scan') {
              const text = typeof body.text === 'string' ? clip(body.text, MAX_PANEL_TEXT) : ''
              const paths = cleanList(body.paths, maxFiles * 2, 400)
              const sources = []
              let readTruncated = false
              if (text.length > 0) sources.push({ label: '面板粘贴', text: text, kind: 'inline' })
              if (paths.length > 0) {
                const read = readSourcesFromPaths(paths, process.cwd(), capture)
                for (const source of read.sources) sources.push(source)
                readTruncated = read.truncated
              }
              if (sources.length === 0) {
                sendJson(res, 400, { error: '请粘贴稿件正文或填写文档路径' })
                return
              }
              const scan = scanNow(sources, { target: typeof body.target === 'string' ? body.target : '', tool: 'panel', truncated: readTruncated })
              const statuses = new Map(scan.assessment.items.map(function (item) { return [item.id, item.status] }))
              sendJson(res, 200, {
                ok: true,
                scanned: {
                  sources: sources.length,
                  files: sources.filter(function (source) { return source.kind === 'file' }).length,
                  chars: scan.result.chars,
                  truncated: scan.result.truncated || readTruncated,
                },
                release: {
                  checked: scan.assessment.items.length,
                  pending: scan.release.pending,
                  approved: scan.release.approved,
                  rejected: scan.release.rejected,
                  clear: scan.release.clear,
                },
                findings: scan.result.findings.map(function (finding) { return findingView(finding, statuses) }),
              })
              return
            }

            if (method === 'decide') {
              const ids = cleanList(body.ids, MAX_IDS, 80)
              const status = typeof body.status === 'string' ? body.status : ''
              const note = typeof body.note === 'string' ? body.note : ''
              const result = store.decide(ids, status, note)
              persist()
              sendJson(res, result.ok ? 200 : 400, {
                ok: result.ok,
                error: result.error,
                updated: result.updated.map(function (item) { return item.id }),
                unknown: result.unknown,
                counts: store.counts(),
              })
              return
            }

            if (method === 'clear') {
              store.clear()
              persist()
              sendJson(res, 200, { ok: true })
              return
            }

            sendJson(res, 404, { error: 'unknown method' })
          } catch (error) {
            sendJson(res, 500, { error: String((error && error.message) || error) })
          }
        },
      })
    } catch (error) {
      disposeRoute = undefined
      if (typeof console !== 'undefined' && console.warn) console.warn('[dsh-publish-redact] panel route unavailable; the gate still runs', error)
    }
    return function () {
      if (typeof disposeRoute === 'function') disposeRoute()
    }
  })
}
