# 中药库存管理 (Herbal Inventory)

## English

A local inventory app for herbal packages. Record quantities, label photos, expiry dates and stock counts, then export a Markdown snapshot or PDF.

**Screenshot placeholder** · A fictional inventory with expiry filters.

Requires Node.js 22 or newer. Run the optional seed command once in an empty data directory, then start the app:

```sh
npm run seed
npm start
```

Open `http://127.0.0.1:3000`. The two seed records are fictional and contain no photos. The app creates its JSON, backups, photo directory and Markdown snapshot as you save changes. `node add-photos.js` can associate existing `<item-id>.jpg` images in the photo directory with inventory records.

| Environment variable | Purpose |
| --- | --- |
| `HERBAL_DATA_DIR` | Storage root. Defaults to project `data/`. |
| `HERBAL_HOST`, `HERBAL_PORT` | Listening IPv4 address and port. Defaults to `127.0.0.1:3000`. `PORT` also works for existing setups. |
| `HERBAL_ENABLE_OCR` | Set to `1` to use an installed and configured AI CLI to read label images. Defaults to manual entry. |
| `CLAUDE_BIN`, `CODEX_BIN` | Executable names or paths. Optional OCR tries Claude first and uses Codex as a fallback. |
| `CHROME_BIN` | Chrome or Chromium path for PDF export. |

The app has no account sign-in. If you bind to a network address, use it on a trusted network. Review OCR fields against the original label before saving.

AI agents helped implement inventory entry, expiry filters, Markdown/PDF exports and the optional label OCR workflow.

## 中文

记录中药药包的数量、标签照片、效期和盘点；支持筛选、生成 Markdown 清单及导出 PDF。

**截图占位** · 带效期筛选的虚构中药库存。

安装 Node.js 22 或更新版本。在空数据目录可先运行 `npm run seed` 建两条虚构示例。运行 `npm start` 后访问 `http://127.0.0.1:3000`。通过 `HERBAL_DATA_DIR` 可将库存 JSON、备份、照片和 Markdown 清单放到自选目录。

默认手动录入。设置 `HERBAL_ENABLE_OCR=1` 可让已配置的 Claude CLI 或 Codex CLI 识别标签文字，识别结果可在保存前核对。PDF 导出使用本机 Chrome 或 Chromium。监听地址、自定义可执行文件路径见上表。

AI 智能体协助搭建了库存录入、效期筛选、Markdown/PDF 导出和可选的标签识别。
