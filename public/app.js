'use strict';

// ===== 状态 =====
let DATA = { items: [], checkpoints: [] };
let dirty = false;
const filters = { status: 'all', group: 'all', category: 'all', q: '', sort: 'expiry' };

const STATUS_TEXT = { expired: '已过期', soon: '临期', ok: '正常', unknown: '未知效期' };

// ===== 计算逻辑（与 lib/compute.js 等价）=====
function addMonths(dateStr, months) {
  if (!dateStr || months == null || months === '') return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return null;
  const base = new Date(Date.UTC(y, m - 1, d));
  base.setUTCMonth(base.getUTCMonth() + Number(months));
  const p = (n) => String(n).padStart(2, '0');
  return `${base.getUTCFullYear()}-${p(base.getUTCMonth() + 1)}-${p(base.getUTCDate())}`;
}
function effectiveExpiry(it) {
  if (it.expiryOverride) return it.expiryOverride;
  if (it.prodDate && it.shelfMonths != null && it.shelfMonths !== '') return addMonths(it.prodDate, it.shelfMonths);
  return null;
}
function todayStr() {
  const d = new Date(); const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function daysUntil(dateStr) {
  if (!dateStr) return null;
  const t = new Date(todayStr() + 'T00:00:00Z');
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.round((new Date(Date.UTC(y, m - 1, d)) - t) / 86400000);
}
function statusOf(it) {
  const exp = effectiveExpiry(it);
  if (!exp) return 'unknown';
  const dd = daysUntil(exp);
  if (dd < 0) return 'expired';
  if (dd <= 180) return 'soon';
  return 'ok';
}
function baseName(n) { return n.replace(/[（(][^）)]*[）)]/g, '').trim(); }

// ===== 拉取 & 保存 =====
async function load() {
  const r = await fetch('/api/inventory');
  DATA = await r.json();
  if (!DATA.items) DATA.items = [];
  if (!DATA.checkpoints) DATA.checkpoints = [];
  renderAll();
  setSync(`已加载 · ${DATA.items.length} 包`);
}
async function save(msg) {
  setSync('保存中…');
  try {
    const r = await fetch('/api/inventory', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(DATA),
    });
    if (!r.ok) throw new Error((await r.json()).error || r.status);
    const res = await r.json();
    setSync(`已保存库存 · ${res.count} 包`);
    if (msg) toast(msg);
  } catch (e) {
    setSync('⚠️ 保存失败：' + e.message);
    toast('保存失败：' + e.message);
  }
}
function setSync(t) { document.getElementById('sync-status').textContent = t; }
function toast(t) {
  const el = document.getElementById('toast');
  el.textContent = t; el.hidden = false;
  clearTimeout(el._t); el._t = setTimeout(() => (el.hidden = true), 2200);
}

// ===== 渲染 =====
function renderAll() {
  renderDashboard();
  renderFilters();
  renderList();
  renderCheckpoints();
}

function renderDashboard() {
  const items = DATA.items;
  const names = new Set(items.map((i) => baseName(i.name)));
  const expired = items.filter((i) => statusOf(i) === 'expired').length;
  const soon = items.filter((i) => statusOf(i) === 'soon').length;
  const tox = items.filter((i) => i.toxic).length;
  const cards = [
    { num: items.length, lbl: '总包数', cls: '' },
    { num: names.size, lbl: '药材种类', cls: '' },
    { num: expired, lbl: '🔴 已过期', cls: 'alert' },
    { num: soon, lbl: '🟠 半年内到期', cls: 'warn' },
    { num: tox, lbl: '🔶 毒性/禁忌', cls: 'tox' },
  ];
  document.getElementById('dashboard').innerHTML = cards.map((c) =>
    `<div class="stat ${c.cls}"><div class="num">${c.num}</div><div class="lbl">${c.lbl}</div></div>`).join('');
}

function chip(text, key, val, active) {
  return `<button class="chip ${active ? 'active' : ''}" data-key="${key}" data-val="${val}">${text}</button>`;
}
function renderFilters() {
  const sEl = document.getElementById('filter-status');
  const statuses = [['all', '全部状态'], ['expired', '🔴 过期'], ['soon', '🟠 临期'], ['ok', '🟢 正常'], ['unknown', '⚪ 未知'], ['toxic', '🔶 毒性']];
  sEl.innerHTML = statuses.map(([v, t]) => chip(t, 'status', v, filters.status === v)).join('');

  const gEl = document.getElementById('filter-group');
  gEl.innerHTML = [['all', '全部分组'], ['A', '🧊 A·冷藏散装'], ['B', '🌡️ B·饮片']]
    .map(([v, t]) => chip(t, 'group', v, filters.group === v)).join('');

  const cats = Array.from(new Set(DATA.items.map((i) => i.category).filter(Boolean))).sort();
  const cEl = document.getElementById('filter-category');
  cEl.innerHTML = chip('全部功效', 'category', 'all', filters.category === 'all') +
    cats.map((c) => chip(c, 'category', c, filters.category === c)).join('');

  document.querySelectorAll('.chip').forEach((btn) => {
    btn.onclick = () => {
      filters[btn.dataset.key] = btn.dataset.val;
      renderFilters(); renderList();
    };
  });

  // datalist for 分类输入
  document.getElementById('category-list').innerHTML = cats.map((c) => `<option value="${c}">`).join('');
}

function visibleItems() {
  let arr = DATA.items.slice();
  if (filters.q) {
    const q = filters.q.toLowerCase();
    arr = arr.filter((i) => i.name.toLowerCase().includes(q) || (i.maker || '').toLowerCase().includes(q) || (i.category || '').includes(q));
  }
  if (filters.group !== 'all') arr = arr.filter((i) => i.group === filters.group);
  if (filters.category !== 'all') arr = arr.filter((i) => i.category === filters.category);
  if (filters.status !== 'all') {
    arr = filters.status === 'toxic' ? arr.filter((i) => i.toxic) : arr.filter((i) => statusOf(i) === filters.status);
  }
  const rank = { expired: 0, soon: 1, ok: 2, unknown: 3 };
  if (filters.sort === 'name') arr.sort((a, b) => a.name.localeCompare(b.name, 'zh'));
  else if (filters.sort === 'group') arr.sort((a, b) => (a.group + a.name).localeCompare(b.group + b.name, 'zh'));
  else arr.sort((a, b) => {
    const da = daysUntil(effectiveExpiry(a)), db = daysUntil(effectiveExpiry(b));
    if (da == null && db == null) return 0;
    if (da == null) return 1; if (db == null) return -1;
    return da - db;
  });
  return arr;
}

function renderList() {
  const arr = visibleItems();
  document.getElementById('count-label').textContent = `共 ${arr.length} 项`;
  const el = document.getElementById('list');
  if (!arr.length) { el.innerHTML = '<div class="empty">没有匹配的药材</div>'; return; }
  el.innerHTML = arr.map((it) => {
    const st = statusOf(it);
    const exp = effectiveExpiry(it);
    const dd = daysUntil(exp);
    let expBadge;
    if (st === 'expired') expBadge = `<span class="badge exp">已过期 ${exp}</span>`;
    else if (st === 'soon') expBadge = `<span class="badge soonb">${dd}天后到期 ${exp}</span>`;
    else if (st === 'ok') expBadge = `<span class="badge g">到期 ${exp}</span>`;
    else expBadge = `<span class="badge">效期未知</span>`;
    const meta = [it.origin, it.prodDate ? `${it.dateType}${it.prodDate}` : '', it.batch ? `批号${it.batch}` : '', it.maker]
      .filter(Boolean).join(' · ');
    const thumb = (it.photos && it.photos.length)
      ? `<img class="med-thumb" src="/photos/${encodeURIComponent(it.photos[0])}" loading="lazy" alt="">`
      : '<div class="med-thumb empty">无图</div>';
    return `<div class="med ${st}" data-id="${it.id}">
      <div class="med-body">
        <div class="med-top"><span class="med-name">${it.name}</span><span class="med-amount">${it.amount || ''}</span></div>
        ${meta ? `<div class="med-meta">${meta}</div>` : ''}
        <div class="med-badges">
          <span class="badge ${it.group === 'A' ? 'g' : ''}">${it.group === 'A' ? '🧊 冷藏' : '🌡️ 饮片'}</span>
          ${it.category ? `<span class="badge">${it.category}</span>` : ''}
          ${it.toxic ? '<span class="badge tox">🔶 毒性/禁忌</span>' : ''}
          ${expBadge}
        </div>
      </div>
      ${thumb}
    </div>`;
  }).join('');
  el.querySelectorAll('.med').forEach((c) => (c.onclick = () => openModal(c.dataset.id)));
}

function renderCheckpoints() {
  const cps = (DATA.checkpoints || []).slice().reverse();
  document.getElementById('checkpoints').innerHTML =
    '<h3>📋 盘点记录</h3>' +
    (cps.length ? cps.map((c) => `<div class="cp-item">${c.date} · 在库 ${c.count} 包 · ${c.note || ''} ${c.by ? '· ' + c.by : ''}</div>`).join('')
      : '<div class="cp-item">暂无盘点记录</div>');
}

// ===== 弹窗 =====
let modalPhotos = [];   // 当前弹窗的照片文件名列表（编辑时取自 item，拍照后 append）

function renderPhotoStrip() {
  const el = document.getElementById('photo-strip');
  if (!modalPhotos.length) { el.innerHTML = '<div class="no-photo">暂无照片，可拍照或选图</div>'; return; }
  el.innerHTML = modalPhotos.map((f, i) =>
    `<div class="thumb"><img src="/photos/${encodeURIComponent(f)}" loading="lazy" data-f="${encodeURIComponent(f)}"><button type="button" class="thumb-del" data-i="${i}" title="移除">✕</button></div>`
  ).join('');
  el.querySelectorAll('.thumb img').forEach((img) => (img.onclick = () => openLightbox(decodeURIComponent(img.dataset.f))));
  el.querySelectorAll('.thumb-del').forEach((b) => (b.onclick = () => { modalPhotos.splice(+b.dataset.i, 1); renderPhotoStrip(); }));
}

function openLightbox(f) {
  document.getElementById('lightbox-img').src = '/photos/' + encodeURIComponent(f);
  document.getElementById('lightbox').hidden = false;
}
document.getElementById('lightbox').onclick = () => (document.getElementById('lightbox').hidden = true);

function setOcr(msg, busy) {
  const el = document.getElementById('ocr-status');
  el.textContent = msg || '';
  el.classList.toggle('busy', !!busy);
}

// 前端压缩到 ≤1600px / JPEG0.8，减小上传体积、加速识别
function fileToDataUrl(file, maxPx = 1600, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      let { width: w, height: h } = img;
      const scale = Math.min(1, maxPx / Math.max(w, h));
      w = Math.round(w * scale); h = Math.round(h * scale);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('图片读取失败')); };
    img.src = url;
  });
}

function prefill(f) {
  const g = (k) => document.getElementById('f-' + k);
  const setIf = (k, v) => { if (v !== undefined && v !== null && v !== '') g(k).value = v; };
  setIf('name', f.name);
  if (f.group === 'A' || f.group === 'B') g('group').value = f.group;
  setIf('category', f.category);
  setIf('amount', f.amount);
  setIf('spec', f.spec);
  setIf('origin', f.origin);
  if (f.dateType === '散称' || f.dateType === '生产') g('datetype').value = f.dateType;
  if (f.prodDate && /^\d{4}-\d{2}-\d{2}$/.test(f.prodDate)) g('proddate').value = f.prodDate;
  if (f.shelfMonths !== undefined && f.shelfMonths !== null && f.shelfMonths !== '') g('shelf').value = f.shelfMonths;
  if (f.expiryOverride && /^\d{4}-\d{2}-\d{2}$/.test(f.expiryOverride)) g('expiry').value = f.expiryOverride;
  setIf('batch', f.batch);
  setIf('maker', f.maker);
  setIf('storage', f.storage);
  g('toxic').checked = !!f.toxic;
  setIf('note', f.note);
}

async function onPhotoChosen(file) {
  if (!file) return;
  setOcr('正在处理照片…', true);
  try {
    const dataUrl = await fileToDataUrl(file);
    const r = await fetch('/api/recognize', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl }),
    });
    const res = await r.json();
    if (res.photo) { modalPhotos.push(res.photo); renderPhotoStrip(); }
    if (res.fields) {
      prefill(res.fields);
      const who = res.engine;
      const fb = res.fallback ? '（已切换至 Codex）' : '';
      setOcr(`✅ 已由 ${who} 识别${fb}，请核对后保存`, false);
    } else setOcr(res.error || '未获得识别结果，请手动录入。', false);
  } catch (e) {
    setOcr('⚠️ 出错：' + e.message, false);
  }
}

document.getElementById('btn-camera').onclick = () => document.getElementById('photo-input').click();
document.getElementById('photo-input').addEventListener('change', (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  onPhotoChosen(f);
});

function openModal(id) {
  const it = id ? DATA.items.find((x) => x.id === id) : null;
  document.getElementById('modal-title').textContent = it ? '编辑 · ' + it.name : '新购入库';
  modalPhotos = it && Array.isArray(it.photos) ? it.photos.slice() : [];
  renderPhotoStrip();
  setOcr('', false);
  const g = (k) => document.getElementById('f-' + k);
  g('id').value = it ? it.id : '';
  g('name').value = it ? it.name : '';
  g('group').value = it ? it.group : 'A';
  g('category').value = it ? it.category || '' : '';
  g('amount').value = it ? it.amount || '' : '';
  g('spec').value = it ? it.spec || '' : '';
  g('origin').value = it ? it.origin || '' : '';
  g('datetype').value = it ? it.dateType || '散称' : '散称';
  g('proddate').value = it ? it.prodDate || '' : '';
  g('shelf').value = it && it.shelfMonths != null ? it.shelfMonths : '';
  g('expiry').value = it ? it.expiryOverride || '' : '';
  g('batch').value = it ? it.batch || '' : '';
  g('maker').value = it ? it.maker || '' : '';
  g('storage').value = it ? it.storage || '' : '0-5℃冷藏';
  g('toxic').checked = it ? !!it.toxic : false;
  g('note').value = it ? it.note || '' : '';
  document.getElementById('btn-delete').hidden = !it;
  applyGroupDefaults(!it);
  document.getElementById('modal-mask').hidden = false;
}
function closeModal() { document.getElementById('modal-mask').hidden = true; }

// 切组时给出默认储存方式 / 日期类型（仅新建或字段为空时）
function applyGroupDefaults(isNew) {
  const grp = document.getElementById('f-group').value;
  const storage = document.getElementById('f-storage');
  const dt = document.getElementById('f-datetype');
  if (isNew) {
    storage.value = grp === 'A' ? '0-5℃冷藏' : '阴凉干燥避光';
    dt.value = grp === 'A' ? '散称' : '生产';
    if (grp === 'A' && !document.getElementById('f-shelf').value) document.getElementById('f-shelf').value = 12;
  }
}

function readForm() {
  const g = (k) => document.getElementById('f-' + k);
  const shelf = g('shelf').value;
  return {
    id: g('id').value || ('m-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
    name: g('name').value.trim(),
    group: g('group').value,
    category: g('category').value.trim(),
    amount: g('amount').value.trim(),
    spec: g('spec').value.trim(),
    origin: g('origin').value.trim(),
    dateType: g('datetype').value,
    prodDate: g('proddate').value,
    shelfMonths: shelf === '' ? null : Number(shelf),
    expiryOverride: g('expiry').value || null,
    batch: g('batch').value.trim(),
    maker: g('maker').value.trim(),
    storage: g('storage').value.trim(),
    toxic: g('toxic').checked,
    note: g('note').value.trim(),
    photos: modalPhotos.slice(),
    page: (g('id').value && (DATA.items.find((x) => x.id === g('id').value) || {}).page) || '',
  };
}

// ===== 事件 =====
document.getElementById('search').addEventListener('input', (e) => { filters.q = e.target.value; renderList(); });
document.getElementById('sort').addEventListener('change', (e) => { filters.sort = e.target.value; renderList(); });
document.getElementById('fab').onclick = () => openModal(null);
document.getElementById('modal-close').onclick = closeModal;
document.getElementById('btn-cancel').onclick = closeModal;
document.getElementById('modal-mask').addEventListener('click', (e) => { if (e.target.id === 'modal-mask') closeModal(); });
document.getElementById('f-group').addEventListener('change', () => applyGroupDefaults(!document.getElementById('f-id').value));

document.getElementById('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const obj = readForm();
  if (!obj.name) return toast('请填写药名');
  const idx = DATA.items.findIndex((x) => x.id === obj.id);
  if (idx >= 0) DATA.items[idx] = obj; else DATA.items.push(obj);
  closeModal(); renderAll();
  await save(idx >= 0 ? '已更新' : '已入库');
});

document.getElementById('btn-delete').onclick = async () => {
  const id = document.getElementById('f-id').value;
  const it = DATA.items.find((x) => x.id === id);
  if (!it) return;
  if (!confirm(`确认把「${it.name}」从库存中清理掉？`)) return;
  DATA.items = DATA.items.filter((x) => x.id !== id);
  closeModal(); renderAll();
  await save('已清理');
};

document.getElementById('btn-checkpoint').onclick = async () => {
  const note = prompt(`完成本次盘点？\n当前在库 ${DATA.items.length} 包。可填备注（选填）：`, '');
  if (note === null) return;
  DATA.checkpoints = DATA.checkpoints || [];
  DATA.checkpoints.push({ date: todayStr(), count: DATA.items.length, note: note || '常规盘点', by: '' });
  renderCheckpoints();
  await save('已记录本次盘点');
};

document.getElementById('btn-pdf').onclick = () => {
  toast('正在生成 PDF…（约 2–4 秒）');
  const a = document.createElement('a');
  a.href = '/api/export.pdf';
  a.click();
};

document.getElementById('btn-export').onclick = () => {
  const blob = new Blob([JSON.stringify(DATA, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `中药库存数据-${todayStr()}.json`;
  a.click();
  toast('已导出 JSON');
};

load();
