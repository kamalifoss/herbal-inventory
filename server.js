// 中药库存管理 —— 零依赖 Node http 服务
// 既发静态网页，也提供库存读写 API；数据存知识库 JSON，写后自动刷新 .md 快照
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { isIPv4 } = require('net');
const { randomUUID } = require('crypto');
const { readData, writeData, PHOTOS_DIR } = require('./lib/store');
const { recognizeLabel } = require('./lib/ocr');
const { buildReportHtml } = require('./lib/report');
const { renderPdf } = require('./lib/pdf');

const PORT = Number(process.env.HERBAL_PORT || process.env.PORT || 3000);
const HOST = process.env.HERBAL_HOST || '127.0.0.1';
const OCR_ENABLED = process.env.HERBAL_ENABLE_OCR === '1';
if (!isIPv4(HOST) || HOST === '0.0.0.0' || !Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error('请配置具体的 IPv4 地址和有效的端口。');
}
const HOSTS = new Set([`${HOST}:${PORT}`]);
if (HOST === '127.0.0.1') HOSTS.add(`localhost:${PORT}`);
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}

function sendJson(res, code, obj) {
  send(res, code, JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 15 * 1024 * 1024) reject(new Error('body too large'));
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function serveStatic(req, res) {
  const files = { '/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js', '/styles.css': 'styles.css' };
  const name = files[req.url.split('?')[0]];
  if (typeof name !== 'string') return send(res, 404, 'not found', 'text/plain');
  const filePath = path.join(PUBLIC_DIR, name);
  fs.readFile(filePath, (err, buf) => {
    if (err) return send(res, 404, '404 Not Found', 'text/plain; charset=utf-8');
    const ext = path.extname(filePath).toLowerCase();
    send(res, 200, buf, MIME[ext] || 'application/octet-stream');
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host;
    if (!HOSTS.has(host) || (req.headers.origin && req.headers.origin !== `http://${host}`)) {
      return sendJson(res, 403, { error: '请使用配置的库存服务地址。' });
    }
    if (['PUT', 'POST'].includes(req.method) && !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
      return sendJson(res, 415, { error: '需要 JSON 请求。' });
    }
    const url = req.url.split('?')[0];

    // ---- API ----
    if (url === '/api/inventory') {
      if (req.method === 'GET') {
        return sendJson(res, 200, readData());
      }
      if (req.method === 'PUT') {
        const body = await readBody(req);
        const incoming = JSON.parse(body);
        if (!incoming || !Array.isArray(incoming.items)) {
          return sendJson(res, 400, { error: '数据格式错误：缺少 items 数组' });
        }
        const saved = writeData(incoming);
        return sendJson(res, 200, { ok: true, updatedAt: saved.updatedAt, count: saved.items.length });
      }
      return sendJson(res, 405, { error: 'method not allowed' });
    }

    if (url === '/api/recognize' && req.method === 'POST') {
      const body = await readBody(req);
      const { dataUrl } = JSON.parse(body);
      const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
      if (!m) return sendJson(res, 400, { error: '请选择 PNG、JPEG 或 WebP 图片。' });
      const [, type, encoded] = m;
      const image = Buffer.from(encoded, 'base64');
      const validHeader = {
        png: image.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
        jpeg: image.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')),
        webp: image.toString('ascii', 0, 4) === 'RIFF' && image.toString('ascii', 8, 12) === 'WEBP',
      };
      if (!validHeader[type]) return sendJson(res, 400, { error: '图片内容与格式不符。' });
      fs.mkdirSync(PHOTOS_DIR, { recursive: true });
      const fname = `photo-${randomUUID()}.${type === 'jpeg' ? 'jpg' : type}`;
      fs.writeFileSync(path.join(PHOTOS_DIR, fname), image, { flag: 'wx', mode: 0o600 });
      if (!OCR_ENABLED) {
        return sendJson(res, 200, { ok: false, photo: fname, fields: null, error: '照片已保存。请手动录入字段。' });
      }
      try {
        const r = await recognizeLabel(path.join(PHOTOS_DIR, fname));
        return sendJson(res, 200, { ok: true, photo: fname, fields: r.fields, engine: r.engine, fallback: !!r.fallback });
      } catch (e) {
        // 识别失败：照片已保存，返回空字段让用户手填
        return sendJson(res, 200, { ok: false, photo: fname, fields: null, error: e.message });
      }
    }

    if (url === '/api/export.pdf' && req.method === 'GET') {
      const buf = await renderPdf(buildReportHtml(readData()));
      const d = new Date();
      const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
      res.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="medicine-inventory-${stamp}.pdf"`,
      });
      return res.end(buf);
    }

    if (url === '/api/checkpoint' && req.method === 'POST') {
      const body = await readBody(req);
      const cp = JSON.parse(body);
      const data = readData();
      data.checkpoints = data.checkpoints || [];
      data.checkpoints.push({
        date: cp.date,
        count: cp.count != null ? cp.count : data.items.length,
        note: cp.note || '',
        by: cp.by || '',
      });
      const saved = writeData(data);
      return sendJson(res, 200, { ok: true, checkpoints: saved.checkpoints });
    }

    // ---- 标签照片 ----
    if (url.startsWith('/photos/') && req.method === 'GET') {
      const name = decodeURIComponent(url.slice('/photos/'.length));
      if (!/^[a-z0-9_-]+\.(?:jpe?g|png|webp)$/i.test(name)) return send(res, 404, 'not found', 'text/plain');
      const fp = path.join(PHOTOS_DIR, name);
      return fs.readFile(fp, (e, buf) => {
        if (e) return send(res, 404, 'not found', 'text/plain');
        send(res, 200, buf, MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream');
      });
    }

    // ---- 静态资源 ----
    if (req.method === 'GET') return serveStatic(req, res);
    return send(res, 404, 'not found', 'text/plain');
  } catch (e) {
    console.error('[server] error:', e);
    sendJson(res, 500, { error: e.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`中药库存管理 · http://${HOST}:${PORT}`);
});
