import fs from "node:fs";
import path from "node:path";
import { listAssets, storeStats } from "./store.js";

const STYLE = `body{font:14px/1.5 system-ui,sans-serif;margin:0;padding:24px;background:#0f1115;color:#e6e8ee}
h1{font-size:18px;margin:0 0 4px}h2{font-size:14px;margin:24px 0 8px;color:#9aa4b2}
p{margin:0;color:#9aa4b2}table{width:100%;border-collapse:collapse;margin-top:8px}
th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #232733;font-size:13px}
th{color:#9aa4b2;font-weight:600}code{color:#7dd3fc}.muted{color:#6b7280}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:12px}
.card{background:#171a21;border:1px solid #232733;border-radius:8px;padding:12px}
.card b{display:block;font-size:22px;margin-top:4px}`;

const escape = (value) => String(value ?? "").replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char]));

export function renderPanelHtml({ store, routes = [], failures = [], counters = {}, title = "上下文压缩 面板" }) {
  const stats = storeStats(store);
  const assets = listAssets(store).sort((a, b) => a.id.localeCompare(b.id));
  const rows = assets.map((entry) => `<tr><td><code>${escape(entry.id)}</code></td><td>${escape(entry.kind)}</td><td>${escape(entry.title)}</td><td>${escape(entry.chars)}</td><td class="muted">${escape(entry.sha256)}</td><td class="muted">${escape(entry.updatedAt)}</td></tr>`).join("\n");
  const routeRows = routes.slice(0, 40).map((route) => `<tr><td>${escape(route.turn)}</td><td>${escape((route.ids ?? []).join(","))}</td><td>${escape(route.chars)}</td><td class="muted">${escape(route.at)}</td></tr>`).join("\n");
  const failureRows = failures.map((item) => `<tr><td>${escape(item.where)}</td><td>${escape(item.error)}</td></tr>`).join("\n");
  const counterRows = Object.entries(counters).map(([key, value]) => `<div class="card">${escape(key)}<b>${escape(value)}</b></div>`).join("\n");
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${escape(title)}</title><style>${STYLE}</style></head>
<body>
<h1>${escape(title)}</h1>
<p>生成时间 ${escape(new Date().toISOString())}</p>
<div class="grid">${counterRows}<div class="card">资产${escape(stats.total)}<b>${escape(stats.chars)}</b><span class="muted">字</span></div></div>
<h2>资产库</h2>
<table><thead><tr><th>id</th><th>kind</th><th>title</th><th>chars</th><th>sha256</th><th>updated</th></tr></thead><tbody>${rows}</tbody></table>
<h2>路由记录</h2>
<table><thead><tr><th>turn</th><th>ids</th><th>chars</th><th>at</th></tr></thead><tbody>${routeRows || "<tr><td colspan=4 class=muted>暂无</td></tr>"}</tbody></table>
<h2>失败记录</h2>
<table><thead><tr><th>where</th><th>error</th></tr></thead><tbody>${failureRows || "<tr><td colspan=2 class=muted>暂无</td></tr>"}</tbody></table>
</body></html>
`;
}

export function writePanel(root, payload) {
  const dir = path.join(root, "state");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "panel.html");
  const html = renderPanelHtml(payload);
  fs.writeFileSync(file, html, "utf8");
  return { ok: true, file, bytes: Buffer.byteLength(html) };
}
