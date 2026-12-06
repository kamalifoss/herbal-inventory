// Synthetic inventory for demonstrations. Seed an empty data directory only.
'use strict';

const fs = require('fs');
const { DATA_FILE, writeData } = require('./lib/store');

if (fs.existsSync(DATA_FILE)) {
  console.error('库存已存在。请使用空的数据目录载入示例。');
  process.exitCode = 1;
} else {
  const items = [
    {
      id: 'demo-001',
      name: '陈皮（演示）',
      group: 'B',
      category: '',
      amount: '50 g',
      prodDate: '2030-01-05',
      shelfMonths: null,
      expiryOverride: '2032-01-05',
      batch: 'DEMO-CP',
      maker: '虚构示例药材铺',
      storage: '阴凉干燥',
      note: '虚构的库存示例，仅用于展示界面',
      photos: [],
    },
    {
      id: 'demo-002',
      name: '枸杞子（演示）',
      group: 'A',
      category: '',
      amount: '100 g',
      prodDate: '2030-01-08',
      shelfMonths: 12,
      storage: '冷藏',
      note: '虚构的库存示例，仅用于展示界面',
      photos: [],
    },
  ];
  writeData({ version: 1, items, checkpoints: [] });
  console.log(`已载入 ${items.length} 条虚构库存。`);
}
