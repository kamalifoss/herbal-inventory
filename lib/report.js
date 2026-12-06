// 由库存数据生成「打印用」HTML 报表（供无头 Chrome 转 PDF）
'use strict';

const { effectiveExpiry, statusOf, daysUntil } = require('./compute');

const STATUS = {
  expired: { t: '已过期', c: '#c0492f' },
  soon: { t: '临期', c: '#d98a2b' },
  ok: { t: '正常', c: '#4a7c59' },
  unknown: { t: '未知', c: '#b6ad9c' },
};

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function todayStr() {
  const d = new Date(); const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function stCell(it) {
  const s = statusOf(it, todayStr());
  return `<span style="color:${STATUS[s].c};font-weight:600">${STATUS[s].t}</span>`;
}

function buildReportHtml(data) {
  const today = todayStr();
  const items = data.items || [];
  const names = new Set(items.map((i) => i.name.replace(/[（(][^）)]*[）)]/g, '').trim()));
  const A = items.filter((i) => i.group === 'A');
  const B = items.filter((i) => i.group === 'B');
  const expired = items.filter((i) => statusOf(i, today) === 'expired');
  const soon = items.filter((i) => statusOf(i, today) === 'soon')
    .sort((a, b) => daysUntil(effectiveExpiry(a), today) - daysUntil(effectiveExpiry(b), today));
  const toxic = items.filter((i) => i.toxic);
  const unknown = items.filter((i) => statusOf(i, today) === 'unknown');

  const stat = (n, l, color) => `<div class="stat"><div class="num" style="color:${color || '#2e2a23'}">${n}</div><div class="lbl">${l}</div></div>`;

  const aRows = A.map((i) => `<tr>
    <td>${esc(i.name)}</td><td>${esc(i.amount)}</td><td>${esc(i.prodDate)}</td>
    <td>${esc(effectiveExpiry(i) || '—')}</td><td>${stCell(i)}</td><td>${esc(i.category)}</td></tr>`).join('');
  const bRows = B.map((i) => `<tr>
    <td>${esc(i.name)}</td><td>${esc(i.spec)}</td><td>${esc(i.amount)}</td><td>${esc(i.origin)}</td>
    <td>${esc(i.prodDate)}</td><td>${esc(effectiveExpiry(i) || '—')}</td><td>${stCell(i)}</td>
    <td>${esc(i.batch)}</td><td>${esc(i.maker)}</td></tr>`).join('');
  const cpRows = (data.checkpoints || []).slice().reverse()
    .map((c) => `<tr><td>${esc(c.date)}</td><td>${esc(c.count)}</td><td>${esc(c.note)}</td><td>${esc(c.by)}</td></tr>`).join('');

  const alerts = [];
  if (expired.length) alerts.push(`<h3 class="warn">🔴 已过期（建议清理）</h3><ul>${expired.map((i) => `<li>${esc(i.name)} —— 到期 ${esc(effectiveExpiry(i))}</li>`).join('')}</ul>`);
  if (soon.length) alerts.push(`<h3 class="warn">🟠 半年内到期</h3><ul>${soon.map((i) => `<li>${esc(i.name)} —— ${esc(effectiveExpiry(i))}（剩 ${daysUntil(effectiveExpiry(i), today)} 天）</li>`).join('')}</ul>`);
  if (toxic.length) alerts.push(`<h3 class="warn">🔶 毒性 / 配伍禁忌（遵医嘱）</h3><ul>${toxic.map((i) => `<li><b>${esc(i.name)}</b>：${esc(i.note || '需谨慎使用')}</li>`).join('')}</ul>`);

  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>中药库存清单</title>
<style>
  @page { size: A4; margin: 14mm 12mm; }
  * { box-sizing: border-box; }
  /* 无头 Chrome 在 macOS 上只可靠解析 "Hiragino Sans GB" 等具名 CJK 字体（-apple-system/PingFang 会渲染空白） */
  body { font-family: "Hiragino Sans GB", "Heiti SC", "Songti SC", "Microsoft YaHei", sans-serif; color: #2e2a23; font-size: 12px; margin: 0; }
  h1 { font-size: 20px; margin: 0 0 2px; color: #3a6347; }
  .sub { color: #8a8275; font-size: 11px; margin-bottom: 12px; }
  h2 { font-size: 15px; margin: 18px 0 6px; color: #3a6347; border-bottom: 2px solid #e7e0d2; padding-bottom: 3px; }
  h3 { font-size: 13px; margin: 10px 0 4px; }
  h3.warn { color: #b5471f; }
  ul { margin: 4px 0 8px; padding-left: 20px; } li { margin: 2px 0; }
  .summary { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0 4px; }
  .stat { border: 1px solid #e7e0d2; border-radius: 8px; padding: 7px 12px; text-align: center; min-width: 78px; background: #fbf8f1; }
  .stat .num { font-size: 19px; font-weight: 800; }
  .stat .lbl { font-size: 10px; color: #8a8275; margin-top: 1px; }
  table { border-collapse: collapse; width: 100%; margin-top: 4px; }
  thead { display: table-header-group; }
  th { background: #4a7c59; color: #fff; font-weight: 600; }
  th, td { border: 1px solid #d9d2c2; padding: 4px 7px; font-size: 11px; text-align: left; vertical-align: top; }
  tr { page-break-inside: avoid; }
  tbody tr:nth-child(even) { background: #faf7f0; }
  .foot { margin-top: 16px; color: #b6ad9c; font-size: 10px; }
</style></head><body>
  <h1>🌿 中药库存清单</h1>
  <div class="sub">生成时间：${today}　·　共 ${names.size} 种 / ${items.length} 包　·　数据源：中药库存数据.json</div>

  <div class="summary">
    ${stat(items.length, '总包数')}
    ${stat(names.size, '药材种类')}
    ${stat(A.length, '🧊 冷藏散装')}
    ${stat(B.length, '🌡️ 饮片')}
    ${stat(expired.length, '🔴 已过期', '#c0492f')}
    ${stat(soon.length, '🟠 半年内到期', '#d98a2b')}
    ${stat(toxic.length, '🔶 毒性/禁忌', '#3a6347')}
    ${stat(unknown.length, '⚪ 无效期信息')}
  </div>

  ${alerts.length ? `<h2>效期预警</h2>${alerts.join('')}` : ''}

  <h2>🧊 A 组：冷藏散装药材（0–5℃ 冷藏）</h2>
  <table><thead><tr><th>品名</th><th>净含量</th><th>散称日期</th><th>到期日</th><th>状态</th><th>功效</th></tr></thead>
  <tbody>${aRows}</tbody></table>

  <h2>🌡️ B 组：中药饮片 / 厂家直供 / 拆零（阴凉干燥避光）</h2>
  <table><thead><tr><th>品名</th><th>规格</th><th>净含量</th><th>产地</th><th>生产日期</th><th>到期日</th><th>状态</th><th>批号</th><th>厂家</th></tr></thead>
  <tbody>${bRows}</tbody></table>

  <h2>盘点记录</h2>
  <table><thead><tr><th>盘点日期</th><th>在库包数</th><th>备注</th><th>盘点人</th></tr></thead>
  <tbody>${cpRows}</tbody></table>

  <div class="foot">本报表由「中药库存管理」应用导出。用药请遵医嘱。</div>
</body></html>`;
}

module.exports = { buildReportHtml };
