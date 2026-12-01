import { strict as assert } from 'node:assert'
import test from 'node:test'
import { CATEGORIES, describeFinding, scanSources, scanText } from '../src/scan.js'

const FAKE_KEY = 'sk-' + 'z'.repeat(24)

const draft = [
  '产品价格：199 元',
  '库存：12 件',
  '客户名称：王总',
  'api_key = ' + FAKE_KEY,
  '发布日期：待确认',
].join('\n')

test('the five commercial categories are all detected with their line numbers', () => {
  const result = scanText(draft, { source: 'draft.md' })
  const categories = new Set(result.findings.map(function (finding) { return finding.category }))
  assert.deepEqual(Array.from(categories).sort(), ['customer', 'inventory', 'price', 'secret', 'unconfirmed'])
  assert.equal(result.byCategory.price, 1)
  assert.equal(result.byCategory.inventory, 1)
  assert.equal(result.byCategory.customer, 1)
  assert.equal(result.byCategory.secret, 1)
  assert.ok(result.byCategory.unconfirmed >= 1)

  const price = result.findings.find(function (finding) { return finding.category === 'price' })
  assert.equal(price.line, 1)
  assert.match(price.snippet, /199/)
  assert.equal(price.source, 'draft.md')
  assert.equal(price.label, '价格')
  assert.equal(price.severity, 'high')
})

test('a live credential is never echoed in the scan result', () => {
  const result = scanText(draft, { source: 'draft.md' })
  const serialized = JSON.stringify(result)
  assert.equal(serialized.includes(FAKE_KEY), false, 'raw secret appeared in the scan result')
  const secret = result.findings.find(function (finding) { return finding.category === 'secret' })
  assert.equal(secret.match, '[已隐藏]')
  assert.equal(secret.severity, 'critical')
  assert.match(secret.reason, /轮换/)
})

test('a placeholder-shaped credential is unconfirmed, not a live secret', () => {
  const placeholder = 'sk-' + 'x'.repeat(16)
  const result = scanText('api_key = ' + placeholder, { source: 'draft.md' })
  const secret = result.findings.find(function (finding) { return finding.category === 'secret' })
  assert.equal(secret, undefined)
  const unconfirmed = result.findings.find(function (finding) { return finding.category === 'unconfirmed' })
  assert.ok(unconfirmed, 'placeholder still needs a human decision')
  assert.equal(unconfirmed.match, '[占位凭据]')
})

test('price detection ignores years, ordinary dollar identifiers and prose numbers', () => {
  const result = scanText('发布于 2026 年\nconst total = $items.length\n今天走了 12 公里', { source: 'notes.md' })
  assert.equal(result.findings.some(function (finding) { return finding.category === 'price' }), false)
})

test('price labels and currency amounts are caught in several shapes', () => {
  const result = scanText('报价: 1,299 CNY\n售价 ¥49.00\n总价：3.5 万', { source: 'page.html' })
  const prices = result.findings.filter(function (finding) { return finding.category === 'price' })
  assert.equal(prices.length, 3)
  for (const price of prices) assert.match(price.snippet, /1,299|49|3\.5/)
})

test('inventory numbers, sold-out words and Chinese units are caught', () => {
  const result = scanText('库存量：0\n仅剩 3 件现货\n已售罄\n补货中', { source: 'page.html' })
  const inventory = result.findings.filter(function (finding) { return finding.category === 'inventory' })
  assert.ok(inventory.length >= 2)
  assert.ok(inventory.some(function (finding) { return /3 件/.test(finding.match) }))
})

test('labelled customer fields are caught, and no unlabelled name is guessed', () => {
  const result = scanText('客户：王总\n甲方：杭州某某有限公司\n今天和王总喝了咖啡', { source: 'case.md' })
  const customer = result.findings.filter(function (finding) { return finding.category === 'customer' })
  assert.equal(customer.length, 2)
  assert.ok(customer.some(function (finding) { return /王总/.test(finding.match) }))
  assert.ok(customer.some(function (finding) { return /甲方/.test(finding.match) }))
  assert.equal(customer.some(function (finding) { return /喝了咖啡/.test(finding.match) }), false)
})

test('an explicitly configured customer name is a customer finding even without a label', () => {
  const result = scanText('本次交付由 Acme 团队验收，页面公开可见。', {
    source: 'page.md',
    customerNames: ['Acme'],
  })
  const finding = result.findings.find(function (item) { return item.category === 'customer' })
  assert.ok(finding)
  assert.equal(finding.match, 'Acme')
  assert.equal(finding.reason, '命中配置的客户名单')
})

test('unconfirmed fields cover TODO markers, placeholders and empty values', () => {
  const result = scanText('TODO 补上价格\n{{price}}\n[[待补]]\n联系人：\n[待填]', { source: 'draft.md' })
  const unconfirmed = result.findings.filter(function (finding) { return finding.category === 'unconfirmed' })
  assert.ok(unconfirmed.length >= 5, JSON.stringify(unconfirmed))
  assert.ok(unconfirmed.some(function (finding) { return /TODO/.test(finding.match) }))
  assert.ok(unconfirmed.some(function (finding) { return /\{\{price\}\}/.test(finding.match) }))
})

test('identical content has a stable id; a changed price gets a different id', () => {
  const one = scanText('价格：199 元', { source: 'a.md' }).findings[0]
  const two = scanText('价格：199 元', { source: 'b.md' }).findings[0]
  const changed = scanText('价格：299 元', { source: 'a.md' }).findings[0]
  assert.equal(one.id, two.id, 'same line and same value should share an approval id')
  assert.notEqual(one.id, changed.id, 'changing the price must invalidate the approval')
})

test('changing an unrelated earlier line does not invalidate a later approval', () => {
  const before = scanText('标题：团购\n价格：199 元', { source: 'a.md' }).findings[0]
  const after = scanText('标题：新的团购\n价格：199 元', { source: 'a.md' }).findings[0]
  assert.equal(before.id, after.id)
})

test('scanSources preserves source labels and aggregates the category counts', () => {
  const result = scanSources([
    { label: 'README.md', text: '价格：199 元' },
    { label: 'docs/page.html', text: '库存：3 件' },
  ], { source: 'ignored' })
  assert.equal(result.sources, 2)
  assert.equal(result.findings.length, 2)
  assert.equal(result.findings[0].source, 'README.md')
  assert.equal(result.findings[1].source, 'docs/page.html')
  assert.equal(result.byCategory.price, 1)
  assert.equal(result.byCategory.inventory, 1)
  assert.equal(result.chars, '价格：199 元库存：3 件'.length)
})

test('scanning stops at the configured finding cap and reports truncation', () => {
  const result = scanText('价格：199 元\n价格：299 元\n价格：399 元', { maxFindings: 2 })
  assert.equal(result.findings.length, 2)
  assert.equal(result.truncated, true)
  assert.equal(result.byCategory.price, 2)
})

test('a secret on a later part of a long line still has a visible redacted snippet', () => {
  const filler = '说明文字 '.repeat(40)
  const result = scanText(filler + 'api_key = ' + FAKE_KEY, { source: 'long.html' })
  const secret = result.findings.find(function (finding) { return finding.category === 'secret' })
  assert.ok(secret)
  assert.equal(secret.snippet.includes(FAKE_KEY.slice(0, 8)), false)
  assert.equal(secret.snippet.includes('[已隐藏]'), true)
})

test('every category carries a label, severity and a stable human description', () => {
  for (const category of Object.keys(CATEGORIES)) {
    assert.equal(typeof CATEGORIES[category].label, 'string')
    assert.equal(CATEGORIES[category].label.length > 0, true)
    assert.equal(['critical', 'high', 'medium'].includes(CATEGORIES[category].severity), true)
  }
  const finding = scanText('价格：199 元').findings[0]
  assert.match(describeFinding(finding), /价格/)
  assert.match(describeFinding(finding), /第 1 行/)
})

test('malformed scanner input never throws', () => {
  for (const value of [undefined, null, 42, {}, []]) {
    const result = scanText(value)
    assert.equal(result.findings.length, 0)
    assert.equal(typeof result.chars, 'number')
  }
})
