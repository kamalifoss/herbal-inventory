// 一次性迁移：给现有库存每条加 photos: ["<id>.jpg"]（对应已拆出的标签图）
// 保留 checkpoints / 用户改动；经 store.writeData 落盘并重生成 md。
// 用法： node add-photos.js
'use strict';

const fs = require('fs');
const path = require('path');
const { readData, writeData } = require('./lib/store');
const { PHOTOS_DIR } = require('./lib/store');

const data = readData();
let patched = 0, missing = [];
for (const it of data.items) {
  const file = `${it.id}.jpg`;
  const exists = fs.existsSync(path.join(PHOTOS_DIR, file));
  if (!exists) missing.push(it.id + ' ' + it.name);
  if (!Array.isArray(it.photos)) it.photos = [];
  if (exists && !it.photos.includes(file)) {
    it.photos.unshift(file);
    patched++;
  }
}
writeData(data);
console.log(`✅ 已为 ${patched} 条补充 photos；总 ${data.items.length} 条`);
if (missing.length) console.log('⚠️ 缺图（未找到对应 <id>.jpg）：', missing.join('; '));
