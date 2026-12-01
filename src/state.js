// Release checklist state. Findings are content-addressed: an approval covers
// the exact line and exact matched value that was reviewed. Change the price,
// swap the customer, or edit the sentence around the secret and the finding
// gets a new id and returns to "pending" on its own.
//
// This module is pure: the host owns the JSON file and passes the parsed object
// in, so every rule below can be tested without touching a disk.

import { CATEGORIES, CATEGORY_ORDER } from './scan.js'

export const STATUSES = ['pending', 'approved', 'rejected']
export const MAX_ITEMS = 300
export const MAX_ATTEMPTS = 80

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function integer(value, fallback) {
  return Number.isInteger(value) && value >= 0 ? value : fallback
}

function cleanString(value, fallback, maxLength) {
  if (typeof value !== 'string') return fallback
  return value.length > maxLength ? value.slice(0, maxLength) : value
}

function normalizeItem(raw, index) {
  if (!isObject(raw)) return undefined
  if (typeof raw.id !== 'string' || raw.id.length < 8 || raw.id.length > 64) return undefined
  const category = CATEGORY_ORDER.includes(raw.category) ? raw.category : 'unconfirmed'
  const meta = CATEGORIES[category]
  const status = STATUSES.includes(raw.status) ? raw.status : 'pending'
  const source = cleanString(raw.source, 'unknown', 240)
  return {
    id: raw.id,
    category: category,
    label: meta.label,
    severity: meta.severity,
    status: status,
    snippet: cleanString(raw.snippet, '', 240),
    match: cleanString(raw.match, '', 120),
    source: source,
    line: integer(raw.line, 0),
    column: integer(raw.column, 0),
    firstSeen: integer(raw.firstSeen, 0),
    lastSeen: integer(raw.lastSeen, 0),
    hits: integer(raw.hits, 1),
    note: cleanString(raw.note, '', 240),
    decidedAt: integer(raw.decidedAt, 0),
    sources: Array.isArray(raw.sources)
      ? raw.sources.filter(function (entry) {
        return isObject(entry) && typeof entry.source === 'string' && entry.source.length <= 240
      }).slice(0, 8).map(function (entry) {
        return { source: entry.source, line: integer(entry.line, 0) }
      })
      : [{ source: source, line: integer(raw.line, 0) }],
    _index: index,
  }
}

function normalizeState(raw, now) {
  if (!isObject(raw)) return { version: 1, items: [], attempts: [], updatedAt: now }
  const items = []
  const seen = new Set()
  const rawItems = Array.isArray(raw.items) ? raw.items : []
  for (let index = 0; index < rawItems.length; index += 1) {
    const item = normalizeItem(rawItems[index], index)
    if (item === undefined || seen.has(item.id)) continue
    seen.add(item.id)
    items.push(item)
  }
  const attempts = Array.isArray(raw.attempts)
    ? raw.attempts.filter(isObject).slice(-MAX_ATTEMPTS)
    : []
  return {
    version: 1,
    items: items,
    attempts: attempts,
    updatedAt: integer(raw.updatedAt, now),
  }
}

function sortItems(a, b) {
  const rank = { pending: 0, rejected: 1, approved: 2 }
  if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status]
  const order = CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category)
  if (order !== 0) return order
  return b.lastSeen - a.lastSeen
}

function trimItems(items, maxItems) {
  while (items.length > maxItems) {
    let victim = -1
    let victimRank = 99
    let victimSeen = Infinity
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index]
      const rank = item.status === 'pending' ? 2 : (item.status === 'rejected' ? 1 : 0)
      if (rank < victimRank || (rank === victimRank && item.lastSeen < victimSeen)) {
        victim = index
        victimRank = rank
        victimSeen = item.lastSeen
      }
    }
    if (victim < 0) break
    items.splice(victim, 1)
  }
}

export function createStore(initial, options) {
  const settings = options && typeof options === 'object' ? options : {}
  const clock = typeof settings.now === 'function' ? settings.now : function () { return Date.now() }
  const maxItems = integer(settings.maxItems, MAX_ITEMS)
  const maxAttempts = integer(settings.maxAttempts, MAX_ATTEMPTS)
  const data = normalizeState(initial, clock())
  const map = new Map(data.items.map(function (item) { return [item.id, item] }))

  function counts() {
    const byCategory = {}
    for (const category of CATEGORY_ORDER) byCategory[category] = 0
    const byStatus = { pending: 0, approved: 0, rejected: 0 }
    let total = 0
    for (const item of map.values()) {
      total += 1
      byStatus[item.status] += 1
      byCategory[item.category] += 1
    }
    return { total: total, pending: byStatus.pending, approved: byStatus.approved, rejected: byStatus.rejected, byCategory: byCategory }
  }

  function ingest(findings) {
    const at = clock()
    const accepted = []
    let created = 0
    let refreshed = 0
    for (const finding of findings) {
      if (!isObject(finding) || typeof finding.id !== 'string' || finding.id.length < 8) continue
      const category = CATEGORY_ORDER.includes(finding.category) ? finding.category : 'unconfirmed'
      const meta = CATEGORIES[category]
      let item = map.get(finding.id)
      if (item === undefined) {
        item = {
          id: finding.id,
          category: category,
          label: meta.label,
          severity: meta.severity,
          status: 'pending',
          snippet: cleanString(finding.snippet, '', 240),
          match: cleanString(finding.match, '', 120),
          source: cleanString(finding.source, 'unknown', 240),
          line: integer(finding.line, 0),
          column: integer(finding.column, 0),
          firstSeen: at,
          lastSeen: at,
          hits: 1,
          note: '',
          decidedAt: 0,
          sources: [{ source: cleanString(finding.source, 'unknown', 240), line: integer(finding.line, 0) }],
        }
        map.set(item.id, item)
        created += 1
      } else {
        item.lastSeen = at
        item.hits += 1
        item.snippet = cleanString(finding.snippet, item.snippet, 240)
        item.match = cleanString(finding.match, item.match, 120)
        item.source = cleanString(finding.source, item.source, 240)
        item.line = integer(finding.line, item.line)
        item.column = integer(finding.column, item.column)
        const sourceEntry = { source: item.source, line: item.line }
        const exists = item.sources.some(function (entry) {
          return entry.source === sourceEntry.source && entry.line === sourceEntry.line
        })
        if (!exists) {
          item.sources.push(sourceEntry)
          if (item.sources.length > 8) item.sources.splice(0, item.sources.length - 8)
        }
        refreshed += 1
      }
      accepted.push(item)
    }
    // trimItems works on a candidate list; rebuild the map from the survivors
    // so evicted ids really disappear.
    const all = Array.from(map.values())
    trimItems(all, maxItems)
    const kept = new Set(all.map(function (item) { return item.id }))
    for (const id of Array.from(map.keys())) {
      if (!kept.has(id)) map.delete(id)
    }
    data.items = Array.from(map.values())
    data.updatedAt = at
    return { items: accepted.filter(function (item) { return map.has(item.id) }), created: created, refreshed: refreshed }
  }

  function assess(findings) {
    const result = ingest(findings)
    const seen = new Set()
    const blockers = []
    for (const item of result.items) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      if (item.status !== 'approved') blockers.push(item)
    }
    return { blockers: blockers, items: result.items, created: result.created, refreshed: result.refreshed }
  }

  function decide(ids, status, note) {
    if (!Array.isArray(ids) || ids.length === 0) {
      return { ok: false, error: '至少选择一个条目', updated: [], unknown: [] }
    }
    if (!STATUSES.includes(status)) {
      return { ok: false, error: '状态必须是 pending / approved / rejected', updated: [], unknown: [] }
    }
    const at = clock()
    const updated = []
    const unknown = []
    for (const id of ids) {
      const item = typeof id === 'string' ? map.get(id) : undefined
      if (item === undefined) {
        unknown.push(String(id))
        continue
      }
      item.status = status
      item.note = cleanString(note, '', 240)
      item.decidedAt = at
      updated.push(item)
    }
    data.updatedAt = at
    return { ok: updated.length > 0, updated: updated, unknown: unknown }
  }

  function clear() {
    map.clear()
    data.items = []
    data.attempts = []
    data.updatedAt = clock()
    return { ok: true }
  }

  function recordAttempt(attempt) {
    if (!isObject(attempt)) return
    const entry = {
      at: integer(attempt.at, clock()),
      tool: cleanString(attempt.tool, 'unknown', 120),
      decision: cleanString(attempt.decision, 'unknown', 40),
      blockers: integer(attempt.blockers, 0),
      scanned: integer(attempt.scanned, 0),
      files: integer(attempt.files, 0),
      reason: cleanString(attempt.reason, '', 300),
      ms: integer(attempt.ms, 0),
    }
    data.attempts.push(entry)
    if (data.attempts.length > maxAttempts) data.attempts.splice(0, data.attempts.length - maxAttempts)
    data.updatedAt = entry.at
  }

  function snapshot() {
    const current = counts()
    return {
      version: 1,
      updatedAt: data.updatedAt,
      items: Array.from(map.values()).sort(sortItems).map(function (item) {
        const copy = Object.assign({}, item)
        delete copy._index
        return copy
      }),
      counts: current,
      attempts: data.attempts.slice(-20).slice().reverse(),
    }
  }

  function toJSON() {
    return {
      version: 1,
      updatedAt: data.updatedAt,
      items: Array.from(map.values()).sort(sortItems).map(function (item) {
        const copy = Object.assign({}, item)
        delete copy._index
        return copy
      }),
      attempts: data.attempts.slice(-maxAttempts),
    }
  }

  return {
    ingest: ingest,
    assess: assess,
    decide: decide,
    clear: clear,
    recordAttempt: recordAttempt,
    snapshot: snapshot,
    counts: counts,
    toJSON: toJSON,
  }
}
