import { strict as assert } from 'node:assert'
import test from 'node:test'
import { createStore } from '../src/state.js'
import { scanText } from '../src/scan.js'

function findingsOf(text) {
  return scanText(text, { source: 'draft.md' }).findings
}

test('a new scan starts every item as pending and blocks the release', () => {
  const store = createStore(undefined)
  const result = store.assess(findingsOf('价格：199 元\n客户：王总'))
  assert.equal(result.blockers.length, 2)
  assert.equal(store.counts().pending, 2)
  assert.equal(store.counts().approved, 0)
})

test('one approval does not release a different item', () => {
  const store = createStore(undefined)
  const findings = findingsOf('价格：199 元\n客户：王总')
  store.ingest(findings)
  const first = store.snapshot().items[0]
  store.decide([first.id], 'approved')
  const assessed = store.assess(findings)
  assert.equal(assessed.blockers.length, 1)
  assert.equal(store.counts().approved, 1)
  assert.equal(store.counts().pending, 1)
})

test('approving every item clears the gate, and a re-scan keeps the approvals', () => {
  const store = createStore(undefined)
  const findings = findingsOf('价格：199 元\n库存：12 件')
  store.ingest(findings)
  for (const item of store.snapshot().items) store.decide([item.id], 'approved')
  assert.equal(store.assess(findings).blockers.length, 0)
  assert.equal(store.counts().approved, 2)
  assert.equal(store.counts().pending, 0)
})

test('changing a price invalidates its approval and blocks again', () => {
  const store = createStore(undefined)
  const original = findingsOf('价格：199 元')
  store.ingest(original)
  store.decide([original[0].id], 'approved')
  const changed = findingsOf('价格：299 元')
  const assessed = store.assess(changed)
  assert.equal(assessed.blockers.length, 1)
  assert.equal(store.counts().approved, 1, 'old item remains approved but is not the changed one')
  assert.equal(store.counts().pending, 1)
})

test('a rejected item blocks even after a fresh scan', () => {
  const store = createStore(undefined)
  const findings = findingsOf('价格：199 元')
  store.ingest(findings)
  store.decide([findings[0].id], 'rejected', '价格未获批准')
  const assessed = store.assess(findings)
  assert.equal(assessed.blockers.length, 1)
  assert.equal(assessed.blockers[0].status, 'rejected')
})

test('decide validates ids and statuses instead of silently succeeding', () => {
  const store = createStore(undefined)
  assert.equal(store.decide([], 'approved').ok, false)
  assert.equal(store.decide(['missing-id'], 'nonsense').ok, false)
  const result = store.decide(['missing-id'], 'approved')
  assert.equal(result.ok, false)
  assert.deepEqual(result.unknown, ['missing-id'])
})

test('snapshot orders pending first and exposes counts and attempts', () => {
  const store = createStore(undefined)
  store.ingest(findingsOf('价格：199 元\n库存：12 件'))
  const pending = store.snapshot().items[0]
  store.decide([pending.id], 'approved')
  store.recordAttempt({ at: 100, tool: 'publish_page', decision: 'deny', blockers: 1, reason: 'blocked' })
  const snapshot = store.snapshot()
  assert.equal(snapshot.counts.pending, 1)
  assert.equal(snapshot.counts.approved, 1)
  assert.equal(snapshot.attempts.length, 1)
  assert.equal(snapshot.attempts[0].decision, 'deny')
  assert.equal(snapshot.items[snapshot.items.length - 1].status, 'approved', 'approved item is ordered after pending')
})

test('clear empties both the checklist and the attempts trail', () => {
  const store = createStore(undefined)
  store.ingest(findingsOf('价格：199 元'))
  store.recordAttempt({ at: 1, tool: 'x', decision: 'deny' })
  store.clear()
  assert.equal(store.counts().total, 0)
  assert.equal(store.snapshot().attempts.length, 0)
})

test('re-ingesting the same finding refreshes lastSeen and keeps a single item', () => {
  let now = 1000
  const store = createStore(undefined, { now: function () { return now } })
  const findings = findingsOf('价格：199 元')
  store.ingest(findings)
  now = 2000
  store.ingest(findings)
  const snapshot = store.snapshot()
  assert.equal(snapshot.items.length, 1)
  assert.equal(snapshot.items[0].hits, 2)
  assert.equal(snapshot.items[0].lastSeen, 2000)
  assert.equal(snapshot.items[0].status, 'pending')
})

test('a corrupted state file is normalised instead of crashing the plugin', () => {
  const store = createStore({
    version: 'nope',
    items: [
      null,
      { id: 'short', category: 'price', status: 'nope' },
      { id: 'abcdefabcdef1234', category: 'price', status: 'approved', snippet: '价格', line: 3 },
    ],
    attempts: [null, { tool: 'x' }],
  }, { now: function () { return 42 } })
  const snapshot = store.snapshot()
  assert.equal(snapshot.items.length, 1)
  assert.equal(snapshot.items[0].status, 'approved')
  assert.equal(snapshot.items[0].label, '价格')
  assert.equal(snapshot.attempts.length, 1)
})

test('attempt history is capped', () => {
  const store = createStore(undefined, { maxAttempts: 3 })
  for (let index = 0; index < 6; index += 1) {
    store.recordAttempt({ at: index, tool: 't' + String(index), decision: 'deny' })
  }
  const snapshot = store.snapshot()
  assert.equal(snapshot.attempts.length, 3)
  assert.deepEqual(snapshot.attempts.map(function (a) { return a.tool }), ['t5', 't4', 't3'])
})

test('the checklist is capped without dropping pending items first', () => {
  const store = createStore(undefined, { maxItems: 3 })
  const findings = findingsOf('价格：199 元\n价格：299 元\n价格：399 元\n价格：499 元')
  store.ingest(findings)
  store.ingest(findings)
  assert.equal(store.counts().total, 3)
})
