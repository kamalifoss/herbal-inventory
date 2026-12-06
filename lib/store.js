// 数据读写：原子写 + 自动备份 + 写后重生成 Markdown 快照
'use strict';

const fs = require('fs');
const path = require('path');
const { writeMarkdown } = require('./markdown');

const DATA_DIR = path.resolve(process.env.HERBAL_DATA_DIR || path.join(__dirname, '..', 'data'));
const DATA_FILE = path.join(DATA_DIR, '中药库存数据.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const PHOTOS_DIR = path.join(DATA_DIR, 'photos');

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  fs.mkdirSync(PHOTOS_DIR, { recursive: true });
}

function emptyData() {
  return { version: 1, updatedAt: null, items: [], checkpoints: [] };
}

function readData() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    if (e.code === 'ENOENT') return emptyData();
    throw e;
  }
}

function timestamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

// 写前把旧文件备份；原子写新文件；写后重生成 md 快照
function writeData(data) {
  ensureDirs();
  data.updatedAt = new Date().toISOString();

  // 备份旧版本（若存在）
  if (fs.existsSync(DATA_FILE)) {
    try {
      fs.copyFileSync(DATA_FILE, path.join(BACKUP_DIR, `中药库存数据-${timestamp()}.json`));
      pruneBackups(30);
    } catch (e) {
      console.warn('[store] 备份失败（忽略继续）:', e.message);
    }
  }

  // 原子写：临时文件 + rename
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, DATA_FILE);

  // 重生成 Markdown 快照
  try {
    writeMarkdown(data, DATA_DIR);
  } catch (e) {
    console.warn('[store] 生成 Markdown 快照失败（忽略继续）:', e.message);
  }

  return data;
}

// 仅保留最近 keep 份备份
function pruneBackups(keep) {
  let files = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.json'));
  files.sort();
  while (files.length > keep) {
    const old = files.shift();
    try { fs.unlinkSync(path.join(BACKUP_DIR, old)); } catch (_) {}
  }
}

module.exports = { readData, writeData, emptyData, DATA_FILE, DATA_DIR, PHOTOS_DIR };
