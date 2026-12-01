// Client styles for dsh-publish-redact.
//
// Host tokens carry background, border, text and state colours, so the panel
// follows light/dark theme changes without shipping two palettes. The only
// fixed colours are the category accents, each defined once as a token.
//
// Layout spacing uses a 4/8 pt scale only (4, 8, 12, 16, 24, 32).

module.exports = `
.pr-root{
  --pr-s1:4px;--pr-s2:8px;--pr-s3:12px;--pr-s4:16px;--pr-s5:24px;--pr-s6:32px;
  --pr-c-secret:#e5484d;--pr-c-price:#d97706;--pr-c-inventory:#0284c7;--pr-c-customer:#7c3aed;--pr-c-unconfirmed:#64748b;
  display:flex;flex-direction:column;gap:var(--pr-s4);
  height:100%;overflow:auto;padding:var(--pr-s4);
  color:var(--dsw-alias-label-primary,#111);
  font:inherit;font-size:13px;line-height:1.5;
}
.pr-head{display:flex;align-items:flex-start;gap:var(--pr-s3);flex-wrap:wrap}
.pr-head-main{display:flex;flex-direction:column;gap:var(--pr-s1);min-width:0}
.pr-title{font-size:16px;font-weight:600;letter-spacing:-0.01em}
.pr-sub{color:var(--dsw-alias-label-secondary,#666);font-size:12px}
.pr-head-actions{display:flex;align-items:center;gap:var(--pr-s2);margin-left:auto}
.pr-btn{
  display:inline-flex;align-items:center;justify-content:center;gap:4px;
  height:28px;padding:0 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.16));
  background:transparent;color:inherit;font:inherit;font-size:12px;line-height:1;cursor:pointer;
  white-space:nowrap;
}
.pr-btn:hover{background:color-mix(in srgb,currentColor 7%,transparent)}
.pr-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2563eb);outline-offset:2px}
.pr-btn:disabled{opacity:.45;cursor:default}
.pr-btn-primary{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#2563eb) 55%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#2563eb) 12%,transparent);color:var(--dsw-alias-brand-primary,#2563eb)}
.pr-btn-ok{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#16a34a) 45%,transparent);color:var(--dsw-alias-state-success-primary,#16a34a)}
.pr-btn-no{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 40%,transparent);color:var(--dsw-alias-state-error-primary,#dc2626)}
.pr-btn-quiet{opacity:.7}
.pr-banner{
  display:flex;align-items:center;gap:var(--pr-s3);padding:var(--pr-s3) var(--pr-s4);
  border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.16));border-left:3px solid var(--dsw-alias-state-warn-primary,#d97706);
  border-radius:8px;background:var(--dsw-alias-bg-layer-1,#fff);
}
.pr-banner.pr-clear{border-left-color:var(--dsw-alias-state-success-primary,#16a34a)}
.pr-banner.pr-empty{border-left-color:var(--dsw-alias-border-l2,rgba(0,0,0,.24))}
.pr-banner-dot{width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-state-warn-primary,#d97706);flex:none}
.pr-banner.pr-clear .pr-banner-dot{background:var(--dsw-alias-state-success-primary,#16a34a)}
.pr-banner.pr-empty .pr-banner-dot{background:var(--dsw-alias-state-idle-primary,#94a3b8)}
.pr-banner-main{display:flex;flex-direction:column;gap:2px;min-width:0}
.pr-banner-title{font-size:13px;font-weight:600}
.pr-banner-sub{font-size:12px;color:var(--dsw-alias-label-secondary,#666)}
.pr-banner-progress{margin-left:auto;width:120px;flex:none}
.pr-track{height:4px;border-radius:4px;background:color-mix(in srgb,currentColor 12%,transparent);overflow:hidden}
.pr-track > i{display:block;height:100%;border-radius:4px;background:var(--dsw-alias-state-success-primary,#16a34a);transition:width .2s ease}
.pr-banner:not(.pr-clear):not(.pr-empty) .pr-track > i{background:var(--dsw-alias-state-warn-primary,#d97706)}
.pr-stats{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:var(--pr-s2)}
.pr-stat{
  border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.14));border-radius:8px;
  background:var(--dsw-alias-bg-layer-1,#fff);padding:var(--pr-s2) var(--pr-s3);
}
.pr-stat b{display:block;font-size:20px;font-weight:500;line-height:1.15;font-variant-numeric:tabular-nums}
.pr-stat span{display:block;margin-top:2px;font-size:11px;color:var(--dsw-alias-label-secondary,#666)}
.pr-stat.pr-bad b{color:var(--dsw-alias-state-error-primary,#dc2626)}
.pr-stat.pr-good b{color:var(--dsw-alias-state-success-primary,#16a34a)}
.pr-grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(280px,1fr);gap:var(--pr-s4);align-items:start}
.pr-col{display:flex;flex-direction:column;gap:var(--pr-s3);min-width:0}
.pr-card{
  border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.14));border-radius:10px;
  background:var(--dsw-alias-bg-layer-1,#fff);padding:var(--pr-s3) var(--pr-s4);
}
.pr-card-head{display:flex;align-items:center;gap:var(--pr-s2);margin-bottom:var(--pr-s3);min-height:28px}
.pr-card-title{font-size:13px;font-weight:600}
.pr-card-count{font-size:11px;color:var(--dsw-alias-label-secondary,#666);font-variant-numeric:tabular-nums}
.pr-card-actions{margin-left:auto;display:flex;gap:var(--pr-s1)}
.pr-chips{display:flex;gap:var(--pr-s1);flex-wrap:wrap}
.pr-chip{
  border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.14));border-radius:999px;background:transparent;
  color:var(--dsw-alias-label-secondary,#666);font:inherit;font-size:11px;line-height:1;padding:5px 9px;cursor:pointer;
}
.pr-chip:hover{background:color-mix(in srgb,currentColor 6%,transparent)}
.pr-chip.pr-on{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#2563eb) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#2563eb) 40%,transparent);color:var(--dsw-alias-brand-primary,#2563eb)}
.pr-list{display:flex;flex-direction:column;gap:var(--pr-s2);max-height:480px;overflow:auto;padding-right:2px}
.pr-item{
  display:grid;grid-template-columns:3px minmax(0,1fr) auto;gap:var(--pr-s3);
  border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.14));border-radius:8px;
  background:var(--dsw-alias-bg-layer-2,rgba(0,0,0,.02));padding:var(--pr-s3);
}
.pr-item:hover{background:color-mix(in srgb,currentColor 4%,var(--dsw-alias-bg-layer-2,#fafafa))}
.pr-item.pr-approved{opacity:.72}
.pr-item.pr-rejected{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 38%,transparent)}
.pr-stripe{border-radius:3px;background:var(--pr-c-unconfirmed)}
.pr-stripe.pr-secret{background:var(--pr-c-secret)}
.pr-stripe.pr-price{background:var(--pr-c-price)}
.pr-stripe.pr-inventory{background:var(--pr-c-inventory)}
.pr-stripe.pr-customer{background:var(--pr-c-customer)}
.pr-item-main{min-width:0;display:flex;flex-direction:column;gap:var(--pr-s1)}
.pr-item-top{display:flex;align-items:center;gap:var(--pr-s2);flex-wrap:wrap}
.pr-cat{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:500;padding:1px 7px;border-radius:999px;border:1px solid color-mix(in srgb,var(--pr-c-unconfirmed) 35%,transparent);color:var(--pr-c-unconfirmed);background:color-mix(in srgb,var(--pr-c-unconfirmed) 8%,transparent)}
.pr-cat.pr-secret{color:var(--pr-c-secret);border-color:color-mix(in srgb,var(--pr-c-secret) 38%,transparent);background:color-mix(in srgb,var(--pr-c-secret) 8%,transparent)}
.pr-cat.pr-price{color:var(--pr-c-price);border-color:color-mix(in srgb,var(--pr-c-price) 38%,transparent);background:color-mix(in srgb,var(--pr-c-price) 8%,transparent)}
.pr-cat.pr-inventory{color:var(--pr-c-inventory);border-color:color-mix(in srgb,var(--pr-c-inventory) 38%,transparent);background:color-mix(in srgb,var(--pr-c-inventory) 8%,transparent)}
.pr-cat.pr-customer{color:var(--pr-c-customer);border-color:color-mix(in srgb,var(--pr-c-customer) 38%,transparent);background:color-mix(in srgb,var(--pr-c-customer) 8%,transparent)}
.pr-meta{font-size:11px;color:var(--dsw-alias-label-secondary,#666);font-variant-numeric:tabular-nums}
.pr-snippet{
  font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.45;
  color:var(--dsw-alias-label-secondary,#555);word-break:break-word;
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;
}
.pr-item-side{display:flex;flex-direction:column;align-items:flex-end;gap:6px;justify-content:center}
.pr-state{font-size:11px;padding:1px 7px;border-radius:999px;border:1px solid transparent;white-space:nowrap}
.pr-state.pr-pending{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#d97706) 12%,transparent);color:var(--dsw-alias-state-warn-primary,#d97706);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#d97706) 30%,transparent)}
.pr-state.pr-approved{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#16a34a) 12%,transparent);color:var(--dsw-alias-state-success-primary,#16a34a);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#16a34a) 30%,transparent)}
.pr-state.pr-rejected{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 12%,transparent);color:var(--dsw-alias-state-error-primary,#dc2626);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 30%,transparent)}
.pr-input{
  width:100%;box-sizing:border-box;min-height:132px;resize:vertical;
  border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.16));border-radius:8px;
  background:var(--dsw-alias-bg-base,#fff);color:inherit;font:inherit;font-size:12.5px;line-height:1.55;
  padding:var(--pr-s3);
}
.pr-input::placeholder{color:var(--dsw-alias-label-secondary,#888)}
.pr-input:focus{outline:none;border-color:var(--dsw-alias-brand-primary,#2563eb);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary,#2563eb) 18%,transparent)}
.pr-hint{margin-top:var(--pr-s2);font-size:11px;color:var(--dsw-alias-label-secondary,#777);line-height:1.5}
.pr-scan-foot{display:flex;align-items:center;gap:var(--pr-s2);margin-top:var(--pr-s3)}
.pr-scan-status{margin-left:auto;font-size:11px;color:var(--dsw-alias-label-secondary,#666)}
.pr-scan-status.pr-bad{color:var(--dsw-alias-state-error-primary,#dc2626)}
.pr-attempts{display:flex;flex-direction:column;gap:var(--pr-s2)}
.pr-attempt{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:var(--pr-s2);align-items:start;padding:var(--pr-s2) 0;border-top:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.1))}
.pr-attempt:first-child{border-top:none;padding-top:0}
.pr-time{font-size:11px;color:var(--dsw-alias-label-secondary,#777);font-variant-numeric:tabular-nums}
.pr-attempt-main{min-width:0;display:flex;flex-direction:column;gap:1px}
.pr-tool{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pr-attempt-meta{font-size:11px;color:var(--dsw-alias-label-secondary,#777)}
.pr-attempt-reason{font-size:11.5px;color:var(--dsw-alias-label-secondary,#555);margin-top:2px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.pr-empty{
  border:1px dashed var(--dsw-alias-border-l2,rgba(0,0,0,.2));border-radius:8px;
  padding:var(--pr-s5) var(--pr-s4);text-align:center;font-size:12px;color:var(--dsw-alias-label-secondary,#777);line-height:1.6;
}
.pr-empty b{display:block;margin-bottom:4px;font-size:13px;color:var(--dsw-alias-label-primary,#222);font-weight:600}
.pr-error{border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 7%,transparent);border-radius:8px;padding:var(--pr-s2) var(--pr-s3);font-size:12px;color:var(--dsw-alias-state-error-primary,#dc2626)}
.pr-foot{display:flex;gap:var(--pr-s2);align-items:center;flex-wrap:wrap;font-size:11px;color:var(--dsw-alias-label-secondary,#888);padding-top:2px}
.pr-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;word-break:break-all}
.pr-sep{opacity:.4}
.pr-clamped{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
@media (max-width:900px){
  .pr-grid{grid-template-columns:1fr}
  .pr-stats{grid-template-columns:repeat(3,minmax(0,1fr))}
  .pr-list{max-height:none}
  .pr-banner-progress{display:none}
}
@media (max-width:560px){
  .pr-stats{grid-template-columns:repeat(2,minmax(0,1fr))}
  .pr-head-actions{margin-left:0;width:100%}
}
`
