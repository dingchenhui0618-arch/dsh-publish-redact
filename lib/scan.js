// Pure scanning logic for dsh-publish-redact.
//
// No I/O, no service access, no persistence: one string in, one list out. That
// keeps the risky part of the gate (what counts as a commercial field or a
// credential) unit-testable without a running harness.
//
// Honesty note: "customer name" is matched only from labelled fields
// (客户/甲方/联系人/...), an explicitly configured name list, and labelled
// customer-case sections. There is deliberately no guess-the-person heuristic;
// an unlabelled human name is outside what this scanner can prove.

import { createHash } from 'node:crypto'

export const MAX_FINDINGS = 240
export const MAX_SNIPPET = 220

export const CATEGORIES = {
  secret: {
    label: '密钥/凭据',
    severity: 'critical',
    advice: '凭据一旦进入公开页面就必须轮换，不能只靠“删掉再发布”。',
  },
  price: {
    label: '价格',
    severity: 'high',
    advice: '价格是商业承诺；未确认的金额不能随稿件一起发出去。',
  },
  inventory: {
    label: '库存',
    severity: 'high',
    advice: '库存数字会实时变化，发布前要确认它代表当前事实。',
  },
  customer: {
    label: '客户名',
    severity: 'high',
    advice: '客户身份属于客户资产，公开前需要客户或负责人放行。',
  },
  unconfirmed: {
    label: '未确认字段',
    severity: 'medium',
    advice: '占位符、待确认标记和空字段代表信息还没定稿。',
  },
}

export const CATEGORY_ORDER = ['secret', 'price', 'inventory', 'customer', 'unconfirmed']

const SECRET_PATTERNS = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  /\bAIza[0-9A-Za-z_-]{35}\b/g,
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/gi,
  /\b(?:api[_-]?key|access[_-]?key|secret[_-]?key|auth[_-]?token|access[_-]?token|client[_-]?secret|password|passwd|pwd)\b\s*[:=]\s*["']?[^\s"'<>]{8,}/gi,
  /["'](?:api[_-]?key|auth[_-]?token|access[_-]?token|client[_-]?secret|password|passwd|pwd|token|secret)["']\s*:\s*["'][^"'\n]{8,}["']/gi,
  /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp|mssql):\/\/[^\s:@/]+:[^\s@/]+@/gi,
  /\b(?:Authorization|X-Api-Key|X-Auth-Token)\s*[:=]\s*[^\s]{8,}/gi,
]

const PRICE_PATTERNS = [
  /[¥￥$€£]\s?\d[\d,]*(?:\.\d+)?/g,
  /\d[\d,]*(?:\.\d+)?\s*(?:元|CNY|RMB|美元|欧元|日元|万元|亿元|块)/g,
  /\b(?:price|amount|cost|fee|subtotal|total)\b\s*[:=]\s*[¥￥$€£]?\s*\d[\d,]*(?:\.\d+)?/gi,
  /(?:价格|售价|定价|报价|单价|总价|费用|金额|首付|月供)\s*[:：=]?\s*[¥￥$€£]?\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:元|万|千|美元|CNY|RMB|欧元))?/g,
  /(?:价格|售价|定价|报价)\s*[:：=]?\s*(?:面议|另议|待定)/g,
]

const INVENTORY_PATTERNS = [
  /(?:库存(?:量|数|状态)?|存货|现货|在库|可售|剩余数量|库存余量|stock|inventory|quantity|qty)\s*[:：=]?\s*(?:为|有|剩)?\s*\d[\d,]*\s*(?:件|台|个|套|箱|瓶|份|kg|千克|吨)?/gi,
  /\d[\d,]*\s*(?:件|台|套|箱|瓶|份)\s*(?:库存|现货|在库|可售|余量)/g,
  /(?:库存|现货|在库)\s*(?:紧张|不足|告急|充足|售罄|缺货)/g,
  /(?:售罄|缺货|断货|补货中)/g,
]

const CUSTOMER_PATTERNS = [
  /(?:客户(?:名称|名|公司|单位)?|甲方|乙方|联系人|对接人|采购方|委托方)\s*[:：=]\s*[^\s,，。;；|/]{1,40}/g,
  /\b(?:customer|client|account\s+name|company|contact)\b\s*[:=]\s*[^\n,;]{1,40}/gi,
  /(?:客户案例|客户名单|合作客户|签约客户)\s*[:：]?\s*[^\n]{1,80}/g,
]

const UNCONFIRMED_PATTERNS = [
  /\b(?:TODO|TBD|FIXME|HACK|PLACEHOLDER|CHANGEME|REPLACE[-_ ]?ME)\b/gi,
  /(?:待确认|待核实|待补充|待定|暂定|未确认|待商榷|待更新|以最终为准|以实际为准|占位符|占位|示例数据|示意数据|模拟数据|虚构数据|草稿数据)/g,
  /\{\{[^}\n]{1,80}\}\}/g,
  /\[\[[^\]\n]{1,80}\]\]/g,
  /\[(?:待填|待补|待定|TBD|TODO|填写)[^\]]{0,40}\]/gi,
  /(?:价格|库存|客户|联系人|电话|地址|日期|规格|型号)\s*[:：=]\s*(?:\n|$)/gm,
  /\b(?:x{4,}|X{4,})\b/g,
  /lorem ipsum/gi,
]

const RULES = [
  { category: 'secret', patterns: SECRET_PATTERNS },
  { category: 'price', patterns: PRICE_PATTERNS },
  { category: 'inventory', patterns: INVENTORY_PATTERNS },
  { category: 'customer', patterns: CUSTOMER_PATTERNS },
  { category: 'unconfirmed', patterns: UNCONFIRMED_PATTERNS },
]

function looksLikePlaceholder(text) {
  return /(?:<[^>\n]+>|\{\{|\}\}|\[\[|\]\]|your[-_ ]|example|sample|placeholder|redacted|changeme|replace[-_ ]?me|dummy|fake|mock|\.\.\.|\*\*\*|x{4,})/i.test(text)
}

function normalize(text) {
  return String(text || '').replace(/\s+/g, ' ').trim().toLowerCase()
}

function fingerprint(category, line, match) {
  const material = category + '\u0000' + normalize(line) + '\u0000' + normalize(match)
  return createHash('sha256').update(material).digest('hex').slice(0, 16)
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function clip(text, max) {
  const value = String(text || '')
  return value.length > max ? value.slice(0, max - 1) + '…' : value
}

// Collect raw candidates for one line. Ranges are half-open offsets into the
// original line; the redacted snippet is derived later from all secret ranges,
// so no display path can echo a credential.
function candidatesForLine(line, customerNames) {
  const found = []
  for (const rule of RULES) {
    for (const pattern of rule.patterns) {
      pattern.lastIndex = 0
      let match
      while ((match = pattern.exec(line)) !== null) {
        if (match[0].length === 0) {
          pattern.lastIndex += 1
          continue
        }
        found.push({
          category: rule.category,
          start: match.index,
          end: match.index + match[0].length,
          raw: match[0],
        })
      }
    }
  }

  for (const name of customerNames) {
    const trimmed = String(name || '').trim()
    if (trimmed.length < 2) continue
    const re = new RegExp(escapeRegExp(trimmed), 'gi')
    let match
    while ((match = re.exec(line)) !== null) {
      found.push({
        category: 'customer',
        start: match.index,
        end: match.index + match[0].length,
        raw: match[0],
        viaNameList: true,
      })
    }
  }

  // A placeholder-shaped credential is not a live credential. It still blocks
  // publication, but it belongs in the "unconfirmed" bucket rather than the
  // "rotate this now" bucket.
  for (const item of found) {
    if (item.category === 'secret' && looksLikePlaceholder(item.raw)) {
      item.originalCategory = 'secret'
      item.category = 'unconfirmed'
      item.placeholderSecret = true
    }
  }

  found.sort(function (a, b) {
    if (a.start !== b.start) return a.start - b.start
    if (a.end !== b.end) return b.end - a.end
    return CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category)
  })

  const kept = []
  for (const item of found) {
    const overlap = kept.some(function (other) {
      return other.category === item.category && item.start < other.end && other.start < item.end
    })
    if (overlap) continue
    kept.push(item)
  }
  return kept
}

function secretRanges(items) {
  const byRange = new Map()
  for (const item of items) {
    if (item.category !== 'secret' && item.originalCategory !== 'secret') continue
    byRange.set(item.start + ':' + item.end, [item.start, item.end])
  }
  return Array.from(byRange.values()).sort(function (a, b) { return a[0] - b[0] })
}

function redactLine(line, items) {
  const ranges = secretRanges(items)
  let out = ''
  let cursor = 0
  for (const range of ranges) {
    if (range[0] < cursor) continue
    out += line.slice(cursor, range[0]) + '[已隐藏]'
    cursor = range[1]
  }
  out += line.slice(cursor)
  return out
}

function displayStart(item, items) {
  let shift = 0
  for (const range of secretRanges(items)) {
    if (range[0] < item.start) shift += (range[1] - range[0]) - 5
  }
  return Math.max(0, item.start - shift)
}

function snippetFor(item, redactedLine, items) {
  // The snippet is always taken from the redacted line: no display path may
  // echo a credential. The window is centred on the redacted offset so a hit
  // late in a long line is still visible.
  const start = Math.max(0, Math.min(
    displayStart(item, items) - 36,
    Math.max(0, redactedLine.length - MAX_SNIPPET),
  ))
  const text = redactedLine.slice(start, start + MAX_SNIPPET)
  return (start > 0 ? '…' : '') + clip(text, MAX_SNIPPET)
}

/**
 * Scan one text.
 *
 * options:
 *   source          label shown in the checklist (file path, "面板粘贴", ...)
 *   customerNames   optional explicit names treated as customer assets
 *   maxFindings     override for tests
 *
 * Returns findings without any status: status belongs to the release checklist,
 * not to a single scan.
 */
export function scanText(text, options) {
  const settings = options && typeof options === 'object' ? options : {}
  const source = typeof settings.source === 'string' && settings.source.length > 0 ? settings.source : 'inline'
  const customerNames = Array.isArray(settings.customerNames) ? settings.customerNames : []
  const maxFindings = Number.isInteger(settings.maxFindings) && settings.maxFindings > 0
    ? settings.maxFindings
    : MAX_FINDINGS
  const input = typeof text === 'string' ? text : ''
  const lines = input.split(/\r?\n/)
  const findings = []
  let truncated = false

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.length === 0) continue
    const items = candidatesForLine(line, customerNames)
    if (items.length === 0) continue
    const redactedLine = redactLine(line, items)

    for (const item of items) {
      if (findings.length >= maxFindings) {
        truncated = true
        break
      }
      const meta = CATEGORIES[item.category]
      const isSecret = item.category === 'secret'
      const match = isSecret
        ? '[已隐藏]'
        : (item.placeholderSecret ? '[占位凭据]' : clip(item.raw, 100))
      findings.push({
        id: fingerprint(item.category, line, item.raw),
        category: item.category,
        label: meta.label,
        severity: meta.severity,
        line: index + 1,
        column: item.start + 1,
        match: match,
        snippet: snippetFor(item, redactedLine, items),
        source: source,
        reason: item.viaNameList === true ? '命中配置的客户名单' : meta.advice,
      })
    }
    if (truncated) break
  }

  findings.sort(function (a, b) {
    if (a.line !== b.line) return a.line - b.line
    if (a.column !== b.column) return a.column - b.column
    return CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category)
  })

  const byCategory = {}
  for (const category of CATEGORY_ORDER) byCategory[category] = 0
  for (const finding of findings) byCategory[finding.category] += 1

  return {
    findings: findings,
    truncated: truncated,
    chars: input.length,
    lines: lines.length,
    byCategory: byCategory,
  }
}

/** Merge several scans (inline text + files) into one ordered list. */
export function scanSources(sources, options) {
  const settings = options && typeof options === 'object' ? options : {}
  const merged = []
  let chars = 0
  let truncated = false
  const customerNames = Array.isArray(settings.customerNames) ? settings.customerNames : []
  const maxFindings = Number.isInteger(settings.maxFindings) && settings.maxFindings > 0
    ? settings.maxFindings
    : MAX_FINDINGS

  for (const source of sources) {
    const scanned = scanText(source.text, {
      source: source.label,
      customerNames: customerNames,
      maxFindings: Math.max(1, maxFindings - merged.length),
    })
    chars += scanned.chars
    if (scanned.truncated) truncated = true
    for (const finding of scanned.findings) {
      merged.push(finding)
      if (merged.length >= maxFindings) {
        truncated = true
        break
      }
    }
    if (merged.length >= maxFindings) break
  }

  merged.sort(function (a, b) {
    if (a.source !== b.source) return a.source < b.source ? -1 : 1
    if (a.line !== b.line) return a.line - b.line
    return a.column - b.column
  })

  const byCategory = {}
  for (const category of CATEGORY_ORDER) byCategory[category] = 0
  for (const finding of merged) byCategory[finding.category] += 1

  return {
    findings: merged,
    truncated: truncated,
    chars: chars,
    sources: sources.length,
    byCategory: byCategory,
  }
}

/** Human-readable one-liner for tool output and denial reasons. */
export function describeFinding(finding) {
  return finding.label + ' · 第 ' + finding.line + ' 行 · ' + finding.match
}
