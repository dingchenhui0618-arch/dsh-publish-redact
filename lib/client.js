/* dsh-publish-redact client bundle — generated from src/client.cjs */
window.__ModuleLoader__.load({
  id: "dsh-publish-redact",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
// Client half of dsh-publish-redact: the 发布闸门 Tab in the conversation view.
//
// Must stay CommonJS — the build wraps this in window.__ModuleLoader__.load()
// and React is supplied by the harness. The panel is a viewer/approver only:
// the host half owns the checklist and the actual pre-execute denial.

const React = require('react')
const h = React.createElement
const CSS = "\n.pr-root{\n  --pr-s1:4px;--pr-s2:8px;--pr-s3:12px;--pr-s4:16px;--pr-s5:24px;--pr-s6:32px;\n  --pr-c-secret:#e5484d;--pr-c-price:#d97706;--pr-c-inventory:#0284c7;--pr-c-customer:#7c3aed;--pr-c-unconfirmed:#64748b;\n  display:flex;flex-direction:column;gap:var(--pr-s4);\n  height:100%;overflow:auto;padding:var(--pr-s4);\n  color:var(--dsw-alias-label-primary,#111);\n  font:inherit;font-size:13px;line-height:1.5;\n}\n.pr-head{display:flex;align-items:flex-start;gap:var(--pr-s3);flex-wrap:wrap}\n.pr-head-main{display:flex;flex-direction:column;gap:var(--pr-s1);min-width:0}\n.pr-title{font-size:16px;font-weight:600;letter-spacing:-0.01em}\n.pr-sub{color:var(--dsw-alias-label-secondary,#666);font-size:12px}\n.pr-head-actions{display:flex;align-items:center;gap:var(--pr-s2);margin-left:auto}\n.pr-btn{\n  display:inline-flex;align-items:center;justify-content:center;gap:4px;\n  height:28px;padding:0 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.16));\n  background:transparent;color:inherit;font:inherit;font-size:12px;line-height:1;cursor:pointer;\n  white-space:nowrap;\n}\n.pr-btn:hover{background:color-mix(in srgb,currentColor 7%,transparent)}\n.pr-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2563eb);outline-offset:2px}\n.pr-btn:disabled{opacity:.45;cursor:default}\n.pr-btn-primary{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#2563eb) 55%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#2563eb) 12%,transparent);color:var(--dsw-alias-brand-primary,#2563eb)}\n.pr-btn-ok{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#16a34a) 45%,transparent);color:var(--dsw-alias-state-success-primary,#16a34a)}\n.pr-btn-no{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 40%,transparent);color:var(--dsw-alias-state-error-primary,#dc2626)}\n.pr-btn-quiet{opacity:.7}\n.pr-banner{\n  display:flex;align-items:center;gap:var(--pr-s3);padding:var(--pr-s3) var(--pr-s4);\n  border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.16));border-left:3px solid var(--dsw-alias-state-warn-primary,#d97706);\n  border-radius:8px;background:var(--dsw-alias-bg-layer-1,#fff);\n}\n.pr-banner.pr-clear{border-left-color:var(--dsw-alias-state-success-primary,#16a34a)}\n.pr-banner.pr-empty{border-left-color:var(--dsw-alias-border-l2,rgba(0,0,0,.24))}\n.pr-banner-dot{width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-state-warn-primary,#d97706);flex:none}\n.pr-banner.pr-clear .pr-banner-dot{background:var(--dsw-alias-state-success-primary,#16a34a)}\n.pr-banner.pr-empty .pr-banner-dot{background:var(--dsw-alias-state-idle-primary,#94a3b8)}\n.pr-banner-main{display:flex;flex-direction:column;gap:2px;min-width:0}\n.pr-banner-title{font-size:13px;font-weight:600}\n.pr-banner-sub{font-size:12px;color:var(--dsw-alias-label-secondary,#666)}\n.pr-banner-progress{margin-left:auto;width:120px;flex:none}\n.pr-track{height:4px;border-radius:4px;background:color-mix(in srgb,currentColor 12%,transparent);overflow:hidden}\n.pr-track > i{display:block;height:100%;border-radius:4px;background:var(--dsw-alias-state-success-primary,#16a34a);transition:width .2s ease}\n.pr-banner:not(.pr-clear):not(.pr-empty) .pr-track > i{background:var(--dsw-alias-state-warn-primary,#d97706)}\n.pr-stats{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:var(--pr-s2)}\n.pr-stat{\n  border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.14));border-radius:8px;\n  background:var(--dsw-alias-bg-layer-1,#fff);padding:var(--pr-s2) var(--pr-s3);\n}\n.pr-stat b{display:block;font-size:20px;font-weight:500;line-height:1.15;font-variant-numeric:tabular-nums}\n.pr-stat span{display:block;margin-top:2px;font-size:11px;color:var(--dsw-alias-label-secondary,#666)}\n.pr-stat.pr-bad b{color:var(--dsw-alias-state-error-primary,#dc2626)}\n.pr-stat.pr-good b{color:var(--dsw-alias-state-success-primary,#16a34a)}\n.pr-grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(280px,1fr);gap:var(--pr-s4);align-items:start}\n.pr-col{display:flex;flex-direction:column;gap:var(--pr-s3);min-width:0}\n.pr-card{\n  border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.14));border-radius:10px;\n  background:var(--dsw-alias-bg-layer-1,#fff);padding:var(--pr-s3) var(--pr-s4);\n}\n.pr-card-head{display:flex;align-items:center;gap:var(--pr-s2);margin-bottom:var(--pr-s3);min-height:28px}\n.pr-card-title{font-size:13px;font-weight:600}\n.pr-card-count{font-size:11px;color:var(--dsw-alias-label-secondary,#666);font-variant-numeric:tabular-nums}\n.pr-card-actions{margin-left:auto;display:flex;gap:var(--pr-s1)}\n.pr-chips{display:flex;gap:var(--pr-s1);flex-wrap:wrap}\n.pr-chip{\n  border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.14));border-radius:999px;background:transparent;\n  color:var(--dsw-alias-label-secondary,#666);font:inherit;font-size:11px;line-height:1;padding:5px 9px;cursor:pointer;\n}\n.pr-chip:hover{background:color-mix(in srgb,currentColor 6%,transparent)}\n.pr-chip.pr-on{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#2563eb) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#2563eb) 40%,transparent);color:var(--dsw-alias-brand-primary,#2563eb)}\n.pr-list{display:flex;flex-direction:column;gap:var(--pr-s2);max-height:480px;overflow:auto;padding-right:2px}\n.pr-item{\n  display:grid;grid-template-columns:3px minmax(0,1fr) auto;gap:var(--pr-s3);\n  border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.14));border-radius:8px;\n  background:var(--dsw-alias-bg-layer-2,rgba(0,0,0,.02));padding:var(--pr-s3);\n}\n.pr-item:hover{background:color-mix(in srgb,currentColor 4%,var(--dsw-alias-bg-layer-2,#fafafa))}\n.pr-item.pr-approved{opacity:.72}\n.pr-item.pr-rejected{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 38%,transparent)}\n.pr-stripe{border-radius:3px;background:var(--pr-c-unconfirmed)}\n.pr-stripe.pr-secret{background:var(--pr-c-secret)}\n.pr-stripe.pr-price{background:var(--pr-c-price)}\n.pr-stripe.pr-inventory{background:var(--pr-c-inventory)}\n.pr-stripe.pr-customer{background:var(--pr-c-customer)}\n.pr-item-main{min-width:0;display:flex;flex-direction:column;gap:var(--pr-s1)}\n.pr-item-top{display:flex;align-items:center;gap:var(--pr-s2);flex-wrap:wrap}\n.pr-cat{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:500;padding:1px 7px;border-radius:999px;border:1px solid color-mix(in srgb,var(--pr-c-unconfirmed) 35%,transparent);color:var(--pr-c-unconfirmed);background:color-mix(in srgb,var(--pr-c-unconfirmed) 8%,transparent)}\n.pr-cat.pr-secret{color:var(--pr-c-secret);border-color:color-mix(in srgb,var(--pr-c-secret) 38%,transparent);background:color-mix(in srgb,var(--pr-c-secret) 8%,transparent)}\n.pr-cat.pr-price{color:var(--pr-c-price);border-color:color-mix(in srgb,var(--pr-c-price) 38%,transparent);background:color-mix(in srgb,var(--pr-c-price) 8%,transparent)}\n.pr-cat.pr-inventory{color:var(--pr-c-inventory);border-color:color-mix(in srgb,var(--pr-c-inventory) 38%,transparent);background:color-mix(in srgb,var(--pr-c-inventory) 8%,transparent)}\n.pr-cat.pr-customer{color:var(--pr-c-customer);border-color:color-mix(in srgb,var(--pr-c-customer) 38%,transparent);background:color-mix(in srgb,var(--pr-c-customer) 8%,transparent)}\n.pr-meta{font-size:11px;color:var(--dsw-alias-label-secondary,#666);font-variant-numeric:tabular-nums}\n.pr-snippet{\n  font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.45;\n  color:var(--dsw-alias-label-secondary,#555);word-break:break-word;\n  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;\n}\n.pr-item-side{display:flex;flex-direction:column;align-items:flex-end;gap:6px;justify-content:center}\n.pr-state{font-size:11px;padding:1px 7px;border-radius:999px;border:1px solid transparent;white-space:nowrap}\n.pr-state.pr-pending{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#d97706) 12%,transparent);color:var(--dsw-alias-state-warn-primary,#d97706);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#d97706) 30%,transparent)}\n.pr-state.pr-approved{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#16a34a) 12%,transparent);color:var(--dsw-alias-state-success-primary,#16a34a);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#16a34a) 30%,transparent)}\n.pr-state.pr-rejected{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 12%,transparent);color:var(--dsw-alias-state-error-primary,#dc2626);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 30%,transparent)}\n.pr-input{\n  width:100%;box-sizing:border-box;min-height:132px;resize:vertical;\n  border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.16));border-radius:8px;\n  background:var(--dsw-alias-bg-base,#fff);color:inherit;font:inherit;font-size:12.5px;line-height:1.55;\n  padding:var(--pr-s3);\n}\n.pr-input::placeholder{color:var(--dsw-alias-label-secondary,#888)}\n.pr-input:focus{outline:none;border-color:var(--dsw-alias-brand-primary,#2563eb);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary,#2563eb) 18%,transparent)}\n.pr-hint{margin-top:var(--pr-s2);font-size:11px;color:var(--dsw-alias-label-secondary,#777);line-height:1.5}\n.pr-scan-foot{display:flex;align-items:center;gap:var(--pr-s2);margin-top:var(--pr-s3)}\n.pr-scan-status{margin-left:auto;font-size:11px;color:var(--dsw-alias-label-secondary,#666)}\n.pr-scan-status.pr-bad{color:var(--dsw-alias-state-error-primary,#dc2626)}\n.pr-attempts{display:flex;flex-direction:column;gap:var(--pr-s2)}\n.pr-attempt{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:var(--pr-s2);align-items:start;padding:var(--pr-s2) 0;border-top:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.1))}\n.pr-attempt:first-child{border-top:none;padding-top:0}\n.pr-time{font-size:11px;color:var(--dsw-alias-label-secondary,#777);font-variant-numeric:tabular-nums}\n.pr-attempt-main{min-width:0;display:flex;flex-direction:column;gap:1px}\n.pr-tool{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.pr-attempt-meta{font-size:11px;color:var(--dsw-alias-label-secondary,#777)}\n.pr-attempt-reason{font-size:11.5px;color:var(--dsw-alias-label-secondary,#555);margin-top:2px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}\n.pr-empty{\n  border:1px dashed var(--dsw-alias-border-l2,rgba(0,0,0,.2));border-radius:8px;\n  padding:var(--pr-s5) var(--pr-s4);text-align:center;font-size:12px;color:var(--dsw-alias-label-secondary,#777);line-height:1.6;\n}\n.pr-empty b{display:block;margin-bottom:4px;font-size:13px;color:var(--dsw-alias-label-primary,#222);font-weight:600}\n.pr-error{border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 7%,transparent);border-radius:8px;padding:var(--pr-s2) var(--pr-s3);font-size:12px;color:var(--dsw-alias-state-error-primary,#dc2626)}\n.pr-foot{display:flex;gap:var(--pr-s2);align-items:center;flex-wrap:wrap;font-size:11px;color:var(--dsw-alias-label-secondary,#888);padding-top:2px}\n.pr-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;word-break:break-all}\n.pr-sep{opacity:.4}\n.pr-clamped{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}\n@media (max-width:900px){\n  .pr-grid{grid-template-columns:1fr}\n  .pr-stats{grid-template-columns:repeat(3,minmax(0,1fr))}\n  .pr-list{max-height:none}\n  .pr-banner-progress{display:none}\n}\n@media (max-width:560px){\n  .pr-stats{grid-template-columns:repeat(2,minmax(0,1fr))}\n  .pr-head-actions{margin-left:0;width:100%}\n}\n"

const API = '/dsh-publish-redact'
const POLL_MS = 1200

let snap = { data: null, error: '', at: 0 }
const listeners = new Set()
let timer = null

function emit() {
  Array.from(listeners).forEach(function (fn) {
    try {
      fn(snap)
    } catch (error) {
      if (typeof console !== 'undefined' && console.warn) console.warn('[dsh-publish-redact] listener failed', error)
    }
  })
}

function load() {
  fetch(API + '/state', { headers: { accept: 'application/json' } })
    .then(function (res) { return res.json() })
    .then(function (data) {
      snap = { data: data, error: '', at: Date.now() }
      emit()
    })
    .catch(function (error) {
      snap = { data: snap.data, error: String((error && error.message) || error), at: Date.now() }
      emit()
    })
}

function post(method, body) {
  return fetch(API + '/' + method, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
  }).then(function (res) { return res.json() }).then(function (data) {
    load()
    return data
  }).catch(function (error) {
    return { ok: false, error: String((error && error.message) || error) }
  })
}

function subscribe(fn) {
  listeners.add(fn)
  if (timer === null) {
    load()
    timer = setInterval(load, POLL_MS)
  }
  fn(snap)
  return function () {
    listeners.delete(fn)
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }
}

function pad(n) { return n < 10 ? '0' + n : String(n) }

function clock(ms) {
  const d = new Date(ms || 0)
  return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds())
}

function when(ms) {
  if (!ms) return '—'
  const d = new Date(ms)
  return pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}

const CATEGORY_LABEL = {
  secret: '密钥/凭据',
  price: '价格',
  inventory: '库存',
  customer: '客户名',
  unconfirmed: '未确认字段',
}

const STATUS_LABEL = {
  pending: '待放行',
  approved: '已放行',
  rejected: '已拒绝',
}

const DECISION_LABEL = {
  deny: '拦截',
  allow: '放行',
  unscanned: '未扫描',
  error: '失败',
}

function Stat(props) {
  return h('div', { className: 'pr-stat' + (props.tone ? ' ' + props.tone : '') },
    h('b', null, String(props.value)),
    h('span', null, props.label),
  )
}

function Item(props) {
  const item = props.item
  const busy = props.busy === item.id
  return h('div', { className: 'pr-item pr-' + item.status },
    h('span', { className: 'pr-stripe pr-' + item.category, title: item.label }),
    h('div', { className: 'pr-item-main' },
      h('div', { className: 'pr-item-top' },
        h('span', { className: 'pr-cat pr-' + item.category }, CATEGORY_LABEL[item.category] || item.label),
        h('span', { className: 'pr-meta' }, (item.source || '未知来源') + ' · 第 ' + String(item.line || '?') + ' 行'),
        item.hits > 1 ? h('span', { className: 'pr-meta' }, '出现 ' + String(item.hits) + ' 次') : null,
      ),
      h('div', { className: 'pr-snippet', title: item.reason || '' }, item.snippet || item.match || '（无预览）'),
      item.sources && item.sources.length > 1
        ? h('div', { className: 'pr-meta' }, '同时命中：' + item.sources.slice(0, 3).map(function (entry) { return entry.source + ':' + String(entry.line) }).join('、'))
        : null,
    ),
    h('div', { className: 'pr-item-side' },
      h('span', { className: 'pr-state pr-' + item.status }, STATUS_LABEL[item.status] || item.status),
      item.status === 'pending'
        ? h('div', { style: { display: 'flex', gap: '4px' } },
          h('button', {
            className: 'pr-btn pr-btn-ok', type: 'button', disabled: busy,
            onClick: function () { props.onDecide(item.id, 'approved') },
          }, '可公开'),
          h('button', {
            className: 'pr-btn pr-btn-no', type: 'button', disabled: busy,
            onClick: function () { props.onDecide(item.id, 'rejected') },
          }, '需修改'),
        )
        : h('button', {
          className: 'pr-btn pr-btn-quiet', type: 'button', disabled: busy,
          onClick: function () { props.onDecide(item.id, 'pending') },
        }, '撤销'),
    ),
  )
}

function Attempt(props) {
  const a = props.a
  const tone = a.decision === 'deny' || a.decision === 'error' ? 'pr-bad' : (a.decision === 'allow' ? '' : '')
  return h('div', { className: 'pr-attempt' },
    h('div', { className: 'pr-time' }, clock(a.at)),
    h('div', { className: 'pr-attempt-main' },
      h('div', { className: 'pr-tool' }, a.tool || '(未知工具)'),
      h('div', { className: 'pr-attempt-meta' },
        DECISION_LABEL[a.decision] || a.decision,
        a.blockers ? ' · ' + String(a.blockers) + ' 项未放行' : '',
        a.scanned ? ' · ' + String(a.scanned) + ' 个来源' : '',
        a.ms ? ' · ' + String(a.ms) + 'ms' : '',
      ),
      a.reason ? h('div', { className: 'pr-attempt-reason' }, a.reason) : null,
    ),
    h('span', { className: 'pr-state ' + (a.decision === 'deny' || a.decision === 'error' ? 'pr-rejected' : (a.decision === 'allow' ? 'pr-approved' : 'pr-pending')) },
      DECISION_LABEL[a.decision] || a.decision,
    ),
  )
}

function ScanCard(props) {
  const [text, setText] = React.useState('')
  const [localBusy, setLocalBusy] = React.useState(false)
  const [message, setMessage] = React.useState('')
  const [failed, setFailed] = React.useState(false)

  function submit() {
    const value = text.trim()
    if (value.length === 0 || localBusy) return
    setLocalBusy(true)
    setFailed(false)
    setMessage('')
    post('scan', { text: value, target: '面板粘贴' }).then(function (result) {
      setLocalBusy(false)
      if (result.ok === false) {
        setFailed(true)
        setMessage(result.error || '扫描失败')
        return
      }
      const findings = (result.findings || []).length
      const pending = result.release ? result.release.pending : 0
      setMessage('命中 ' + String(findings) + ' 项，待放行 ' + String(pending) + ' 项。' + (result.scanned && result.scanned.truncated ? '扫描达到上限，结果不完整。' : ''))
    })
  }

  return h('div', { className: 'pr-card' },
    h('div', { className: 'pr-card-head' },
      h('div', { className: 'pr-card-title' }, '扫描稿件'),
      h('div', { className: 'pr-card-count' }, '面板'),
    ),
    h('textarea', {
      className: 'pr-input',
      value: text,
      placeholder: '粘贴待发布的稿件、页面 HTML 或商品文案。例：\n价格：¥199\n库存：12 件\n客户：王总\napi_key = sk-xxxx',
      onChange: function (event) { setText(event.target.value) },
      spellCheck: false,
    }),
    h('div', { className: 'pr-scan-foot' },
      h('button', {
        className: 'pr-btn pr-btn-primary', type: 'button',
        disabled: localBusy || text.trim().length === 0,
        onClick: submit,
      }, localBusy ? '扫描中…' : '扫描并列出'),
      h('span', { className: 'pr-scan-status' + (failed ? ' pr-bad' : '') }, message),
    ),
    h('div', { className: 'pr-hint' },
      '密钥只显示掩码，原文不写入清单。扫描不会发布任何内容；未放行项会挡住导出或发布。',
    ),
  )
}

function ReleaseBanner(props) {
  const counts = props.counts
  const total = counts.total || 0
  const open = (counts.pending || 0) + (counts.rejected || 0)
  const mode = total === 0 ? 'pr-empty' : (open === 0 ? 'pr-clear' : '')
  const title = total === 0
    ? '还没有放行清单'
    : (open === 0 ? '清单已全部放行' : '发布被拦截')
  const sub = total === 0
    ? '扫描一份稿件，或让 agent 在发布前调用 publish_scan。'
    : (open === 0
      ? String(counts.approved || 0) + ' 项已确认，可以发布。'
      : String(counts.pending || 0) + ' 项待放行' + (counts.rejected ? '，' + String(counts.rejected) + ' 项已拒绝' : '') + '。未放行项会直接挡住导出或发布。')
  const percent = total === 0 ? 0 : Math.round(((counts.approved || 0) / total) * 100)
  return h('div', { className: 'pr-banner ' + mode },
    h('span', { className: 'pr-banner-dot' }),
    h('div', { className: 'pr-banner-main' },
      h('div', { className: 'pr-banner-title' }, title),
      h('div', { className: 'pr-banner-sub' }, sub),
    ),
    h('div', { className: 'pr-banner-progress' },
      h('div', { className: 'pr-track' }, h('i', { style: { width: String(percent) + '%' } })),
      h('div', { className: 'pr-meta', style: { marginTop: '4px', textAlign: 'right' } }, String(percent) + '% 已放行'),
    ),
  )
}

function PublishGateView() {
  const [state, setState] = React.useState(snap)
  const [filter, setFilter] = React.useState('all')
  const [busyId, setBusyId] = React.useState('')
  const [clearArmed, setClearArmed] = React.useState(false)

  React.useEffect(function () { return subscribe(setState) }, [])

  const data = state.data || {}
  const items = Array.isArray(data.items) ? data.items : []
  const counts = data.counts || { total: 0, pending: 0, approved: 0, rejected: 0 }
  const attempts = Array.isArray(data.attempts) ? data.attempts : []
  const stats = data.stats || { denied: 0, allowed: 0, unscanned: 0 }
  const lastScan = data.lastScan

  const visible = filter === 'all' ? items : items.filter(function (item) { return item.status === filter })

  function decide(id, status) {
    setBusyId(id)
    post('decide', { ids: [id], status: status }).then(function () { setBusyId('') })
  }

  function clear() {
    if (!clearArmed) {
      setClearArmed(true)
      return
    }
    setClearArmed(false)
    post('clear', {}).then(function () { load() })
  }

  const filterChips = [
    { id: 'all', label: '全部', value: items.length },
    { id: 'pending', label: '待放行', value: counts.pending },
    { id: 'approved', label: '已放行', value: counts.approved },
    { id: 'rejected', label: '已拒绝', value: counts.rejected },
  ]

  return h('div', { className: 'pr-root' },
    h('div', { className: 'pr-head' },
      h('div', { className: 'pr-head-main' },
        h('div', { className: 'pr-title' }, '发布闸门'),
        h('div', { className: 'pr-sub' }, '价格、库存、凭据、客户名与未确认字段，逐项放行后才允许导出或发布'),
      ),
      h('div', { className: 'pr-head-actions' },
        lastScan
          ? h('span', { className: 'pr-meta' }, '最近扫描 ' + when(lastScan.at) + ' · ' + String(lastScan.findings) + ' 项命中')
          : null,
        h('button', { className: 'pr-btn', type: 'button', onClick: clear, title: '清空清单与尝试记录' }, clearArmed ? '确认清空？' : '清空清单'),
      ),
    ),

    state.error ? h('div', { className: 'pr-error' }, '与 host 通信失败：' + state.error) : null,

    h(ReleaseBanner, { counts: counts }),

    h('div', { className: 'pr-stats' },
      h(Stat, { label: '清单总数', value: counts.total || 0 }),
      h(Stat, { label: '待放行', value: counts.pending || 0, tone: counts.pending ? 'pr-bad' : '' }),
      h(Stat, { label: '已放行', value: counts.approved || 0, tone: counts.approved ? 'pr-good' : '' }),
      h(Stat, { label: '已拒绝', value: counts.rejected || 0, tone: counts.rejected ? 'pr-bad' : '' }),
      h(Stat, { label: '拦截次数', value: stats.denied || 0, tone: stats.denied ? 'pr-bad' : '' }),
      h(Stat, { label: '放行次数', value: stats.allowed || 0, tone: stats.allowed ? 'pr-good' : '' }),
    ),

    h('div', { className: 'pr-grid' },
      h('div', { className: 'pr-col' },
        h('div', { className: 'pr-card' },
          h('div', { className: 'pr-card-head' },
            h('div', { className: 'pr-card-title' }, '放行清单'),
            h('div', { className: 'pr-card-count' }, visible.length + ' / ' + items.length),
          ),
          h('div', { className: 'pr-chips', style: { marginBottom: '12px' } },
            filterChips.map(function (chip) {
              return h('button', {
                key: chip.id,
                className: 'pr-chip' + (filter === chip.id ? ' pr-on' : ''),
                type: 'button',
                onClick: function () { setFilter(chip.id) },
              }, chip.label + ' ' + String(chip.value || 0))
            }),
          ),
          items.length === 0
            ? h('div', { className: 'pr-empty' },
              h('b', null, '清单是空的'),
              '粘贴一段稿件并扫描，或让 agent 在发布前调用 publish_scan。命中的每一项都要人工放行。',
            )
            : (visible.length === 0
              ? h('div', { className: 'pr-empty' }, '这个筛选下没有条目。')
              : h('div', { className: 'pr-list' },
                visible.map(function (item) {
                  return h(Item, { key: item.id, item: item, busy: busyId, onDecide: decide })
                }),
              )),
        ),
      ),

      h('div', { className: 'pr-col' },
        h(ScanCard, {}),
        h('div', { className: 'pr-card' },
          h('div', { className: 'pr-card-head' },
            h('div', { className: 'pr-card-title' }, '最近发布尝试'),
            h('div', { className: 'pr-card-count' }, attempts.length + ' 条'),
          ),
          attempts.length === 0
            ? h('div', { className: 'pr-empty' }, '还没有发布尝试。导出或发布工具被调用时，判定会记录在这里。')
            : h('div', { className: 'pr-attempts' },
              attempts.slice(0, 10).map(function (attempt, index) {
                return h(Attempt, { key: String(attempt.at) + '-' + index, a: attempt })
              }),
            ),
        ),
      ),
    ),

    h('div', { className: 'pr-foot' },
      h('span', null, data.mode === 'strict' ? '严格模式：看不到稿件也拦截' : '内容触发模式：只拦截能看到稿件的发布'),
      h('span', { className: 'pr-sep' }, '·'),
      h('span', { className: 'pr-mono', title: data.statePath || '' }, data.statePath || ''),
      data.customerNames ? h('span', null, '· 客户名单 ' + String(data.customerNames) + ' 条') : null,
    ),
  )
}

function apply(ctx) {
  ctx.effect(function () {
    return function () {
      if (timer !== null) {
        clearInterval(timer)
        timer = null
      }
      listeners.clear()
      snap = { data: null, error: '', at: 0 }
    }
  })

  ctx.effect(function () {
    const style = document.createElement('style')
    style.dataset.plugin = 'dsh-publish-redact'
    style.textContent = CSS
    document.head.appendChild(style)
    return function () { style.remove() }
  })

  ctx.slots.inject('conversation.view', function () {
    let disposeView
    try {
      disposeView = ctx.slots.register(
        { name: 'conversation.view', id: 'publish-redact', order: 50, label: '发布闸门' },
        PublishGateView,
      )
    } catch (error) {
      disposeView = undefined
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[dsh-publish-redact] could not register the 发布闸门 view; the gate still runs on the host', error)
      }
    }
    return typeof disposeView === 'function' ? disposeView : function () {}
  })
}

module.exports = {
  name: 'dsh-publish-redact',
  inject: ['slots'],
  apply: apply,
}
    return module.exports;
  },
});
