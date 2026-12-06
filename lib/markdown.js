// 由库存 JSON 生成只读 Markdown 快照（供 Obsidian 内阅读）
'use strict';

const fs = require('fs');
const path = require('path');
const { effectiveExpiry, statusOf, daysUntil } = require('./compute');

const STATUS_LABEL = { expired: '🔴 已过期', soon: '🟠 临期', ok: '🟢 正常', unknown: '⚪ 未知' };

function todayStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function generateMarkdown(data) {
  const today = todayStr();
  const items = data.items || [];
  const names = new Set(items.map((i) => i.name.replace(/[（(][^）)]*[）)]/g, '').trim()));
  const expired = items.filter((i) => statusOf(i, today) === 'expired');
  const soon = items.filter((i) => statusOf(i, today) === 'soon');
  const toxic = items.filter((i) => i.toxic);
  const unknown = items.filter((i) => statusOf(i, today) === 'unknown');

  const A = items.filter((i) => i.group === 'A');
  const B = items.filter((i) => i.group === 'B');

  const L = [];
  L.push('---');
  L.push('title: 中药库存清单');
  L.push(`最近更新: ${data.updatedAt || today}`);
  L.push('数据来源: 中药库存数据.json（由库存管理应用自动生成，请勿手改本文件）');
  L.push('tags: [中药, 库存管理]');
  L.push('---');
  L.push('');
  L.push('# 🌿 中药库存清单（自动生成快照）');
  L.push('');
  L.push('> 本文件由「中药库存管理」应用自动生成，**唯一数据源是 `中药库存数据.json`**。');
  L.push('> 请在应用里增删改，不要直接编辑此文件（会被覆盖）。用药请遵医嘱。');
  L.push('');

  // 总览
  L.push('## 一、库存总览');
  L.push('');
  L.push('| 指标 | 数值 |');
  L.push('|---|---|');
  L.push(`| 药材种类 | ${names.size} 种 |`);
  L.push(`| 独立包装数 | **${items.length} 包** |`);
  L.push(`| 冷藏散装（A 组） | ${A.length} 包 |`);
  L.push(`| 饮片/厂家直供/拆零（B 组） | ${B.length} 包 |`);
  L.push(`| 🔴 已过期 | ${expired.length} 包 |`);
  L.push(`| 🟠 半年内到期 | ${soon.length} 包 |`);
  L.push(`| 🔶 毒性/配伍禁忌 | ${toxic.length} 项 |`);
  L.push(`| ⚪ 无效期信息 | ${unknown.length} 包 |`);
  L.push('');

  // 预警
  L.push('## 二、🔔 效期预警');
  L.push('');
  if (expired.length) {
    L.push('### 已过期 —— 建议清理');
    L.push('| 品名 | 到期日 |');
    L.push('|---|---|');
    expired.forEach((i) => L.push(`| ${i.name} | ${effectiveExpiry(i)} |`));
    L.push('');
  }
  if (soon.length) {
    L.push('### 半年内到期');
    L.push('| 品名 | 到期日 | 剩余天数 |');
    L.push('|---|---|---|');
    soon.sort((a, b) => daysUntil(effectiveExpiry(a), today) - daysUntil(effectiveExpiry(b), today));
    soon.forEach((i) => L.push(`| ${i.name} | ${effectiveExpiry(i)} | ${daysUntil(effectiveExpiry(i), today)} |`));
    L.push('');
  }
  if (toxic.length) {
    L.push('### 🔶 毒性 / 配伍禁忌（用药谨慎，遵医嘱）');
    toxic.forEach((i) => L.push(`- **${i.name}**：${i.note || '需谨慎使用'}`));
    L.push('');
  }

  // 明细
  L.push('## 三、库存明细');
  L.push('');
  L.push('### 🧊 A 组：冷藏散装药材（0–5℃ 冰箱冷藏）');
  L.push('');
  L.push('| 品名 | 净含量 | 散称日期 | 到期日 | 状态 | 功效 |');
  L.push('|---|---|---|---|---|---|');
  A.forEach((i) => L.push(`| ${i.name} | ${i.amount || ''} | ${i.prodDate || ''} | ${effectiveExpiry(i) || '—'} | ${STATUS_LABEL[statusOf(i, today)]} | ${i.category || ''} |`));
  L.push('');
  L.push('### 🌡️ B 组：中药饮片 / 厂家直供 / 拆零（阴凉干燥避光）');
  L.push('');
  L.push('| 品名 | 规格 | 净含量 | 产地 | 生产日期 | 到期日 | 状态 | 批号 | 厂家 |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  B.forEach((i) => L.push(`| ${i.name} | ${i.spec || ''} | ${i.amount || ''} | ${i.origin || ''} | ${i.prodDate || ''} | ${effectiveExpiry(i) || '—'} | ${STATUS_LABEL[statusOf(i, today)]} | ${i.batch || ''} | ${i.maker || ''} |`));
  L.push('');

  // 盘点记录
  L.push('## 四、盘点记录');
  L.push('');
  L.push('| 盘点日期 | 在库包数 | 备注 | 盘点人 |');
  L.push('|---|---|---|---|');
  (data.checkpoints || []).slice().reverse().forEach((c) => L.push(`| ${c.date} | ${c.count} | ${c.note || ''} | ${c.by || ''} |`));
  L.push('');

  return L.join('\n');
}

function writeMarkdown(data, dataDir) {
  const md = generateMarkdown(data);
  const file = path.join(dataDir, '中药库存清单.md');
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, md, 'utf8');
  fs.renameSync(tmp, file);
  return file;
}

module.exports = { generateMarkdown, writeMarkdown };
