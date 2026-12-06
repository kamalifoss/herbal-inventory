// 用无头 Chrome 把 HTML 渲染成 PDF（本机已装 Google Chrome）
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const CHROME = process.env.CHROME_BIN || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : 'chromium');

function renderPdf(html) {
  return new Promise((resolve, reject) => {
    const base = path.join(os.tmpdir(), `med-report-${Date.now()}-${Math.random().toString(16).slice(2)}`);
    const htmlFile = base + '.html';
    const pdfFile = base + '.pdf';
    fs.writeFileSync(htmlFile, html, 'utf8');
    const args = [
      '--headless=new', '--disable-gpu', '--no-pdf-header-footer',
      `--print-to-pdf=${pdfFile}`,
      `--user-data-dir=${base}-prof`,
      'file://' + encodeURI(htmlFile),
    ];
    execFile(CHROME, args, { timeout: 60_000 }, (err) => {
      const cleanup = () => {
        for (const f of [htmlFile, pdfFile]) { try { fs.unlinkSync(f); } catch (_) {} }
        try { fs.rmSync(base + '-prof', { recursive: true, force: true }); } catch (_) {}
      };
      try {
        if (!fs.existsSync(pdfFile)) throw new Error(err ? err.message : 'Chrome 未生成 PDF');
        const buf = fs.readFileSync(pdfFile);
        cleanup();
        resolve(buf);
      } catch (e) {
        cleanup();
        reject(e);
      }
    });
  });
}

module.exports = { renderPdf };
