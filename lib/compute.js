// 共享计算逻辑：到期日推算与状态判定（服务端 markdown 生成复用；前端有一份等价副本）
'use strict';

// 在 y-m-d 上加 months 个月，返回 y-m-d
function addMonths(dateStr, months) {
  if (!dateStr || months == null) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return null;
  const base = new Date(Date.UTC(y, m - 1, d));
  base.setUTCMonth(base.getUTCMonth() + Number(months));
  const yy = base.getUTCFullYear();
  const mm = String(base.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(base.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

// 有效到期日：显式 expiryOverride 优先，否则 生产/散称日期 + 保质期月数
function effectiveExpiry(item) {
  if (item.expiryOverride) return item.expiryOverride;
  if (item.prodDate && item.shelfMonths != null) {
    return addMonths(item.prodDate, item.shelfMonths);
  }
  return null;
}

// 距今天数（正=未来，负=已过）
function daysUntil(dateStr, today) {
  if (!dateStr) return null;
  const t = today ? new Date(today + 'T00:00:00Z') : new Date();
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1, d));
  return Math.round((target - t) / 86400000);
}

// 状态：unknown / expired / soon(<=180天) / ok
function statusOf(item, today) {
  const exp = effectiveExpiry(item);
  if (!exp) return 'unknown';
  const dd = daysUntil(exp, today);
  if (dd < 0) return 'expired';
  if (dd <= 180) return 'soon';
  return 'ok';
}

module.exports = { addMonths, effectiveExpiry, daysUntil, statusOf };
