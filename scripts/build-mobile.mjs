import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { readAsset } from "../lib/assets.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(root, "mobile");
const kernel = readAsset(path.join(root, "prompts", "kernel.bin")).trimEnd();
const index = JSON.parse(readAsset(path.join(root, "prompts", "index.bin")));
const chapters = index.filter((entry) => entry.kind === "chapter");
const rules = index.filter((entry) => entry.kind === "rule");
const packageVersion = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;

const chapterData = chapters.map((entry) => ({
  id: entry.id,
  title: entry.title,
  chars: entry.chars,
  body: readAsset(path.join(root, "prompts", entry.file)).replace(/^# .*\n+/, ""),
}));

const ruleData = rules.map((entry) => ({
  id: entry.id,
  title: entry.title,
  chars: entry.chars,
  keywords: entry.keywords ?? [],
  body: readAsset(path.join(root, "prompts", entry.file)).replace(/^# .*\n+/, ""),
}));

const escapeHtml = (text) => String(text)
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");

const chapterCards = chapterData.map((item) => `
    <details class="card">
      <summary>${escapeHtml(item.title)}<span class="meta">${item.chars} 字</span></summary>
      <pre data-copy>${escapeHtml(item.body.trim())}</pre>
      <button class="copy" data-text="${escapeHtml(item.body.trim())}">复制</button>
    </details>`).join("\n");

const ruleCards = ruleData.map((item) => `
    <details class="card">
      <summary>${escapeHtml(item.title)}<span class="meta">${item.chars} 字</span></summary>
      <div class="tags">${item.keywords.slice(0, 6).map((keyword) => `<span>${escapeHtml(keyword)}</span>`).join("")}</div>
      <pre data-copy>${escapeHtml(item.body.trim())}</pre>
      <button class="copy" data-text="${escapeHtml(item.body.trim())}">复制</button>
    </details>`).join("\n");

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0f172a">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="压缩策略">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<title>压缩策略 · 手机版</title>
<link rel="manifest" href="./manifest.webmanifest">
<link rel="icon" type="image/png" href="./icon-192.png">
<link rel="apple-touch-icon" href="./icon-180.png">
<style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;font:16px/1.55 -apple-system,"Segoe UI",system-ui,sans-serif;background:#0b1220;color:#e6edf7;-webkit-text-size-adjust:100%}
header{position:sticky;top:0;z-index:9;padding:12px 14px 8px;background:linear-gradient(#0b1220,#0b1220ee);border-bottom:1px solid #1e2a44}
h1{margin:0 0 6px;font-size:17px}
.stat{display:flex;gap:10px;font-size:12px;color:#8fa3c4;flex-wrap:wrap}
.tabs{display:flex;gap:6px;padding:10px 14px 0;position:sticky;top:56px;background:#0b1220;z-index:8}
.tabs button{flex:1;padding:9px 0;font-size:14px;border:1px solid #24314d;background:#111c30;color:#c4d2e8;border-radius:10px}
.tabs button.on{background:#2563eb;border-color:#2563eb;color:#fff}
main{padding:10px 14px 90px}
section{display:none}
section.on{display:block}
.card{background:#111c30;border:1px solid #1e2a44;border-radius:12px;margin:0 0 10px;overflow:hidden}
.card summary{padding:12px 14px;font-size:15px;display:flex;justify-content:space-between;align-items:center;cursor:pointer;list-style:none}
.card summary::-webkit-details-marker{display:none}
.meta{font-size:12px;color:#7f93b5}
pre{margin:0;padding:0 14px 10px;white-space:pre-wrap;word-break:break-word;font:13px/1.6 ui-monospace,Consolas,monospace;color:#cfe0f7}
.copy{margin:0 14px 12px;padding:9px 14px;font-size:13px;border:1px solid #2b3c5e;background:#16233a;color:#dbe8ff;border-radius:9px}
.copy:active{background:#1d2d49}
.tags{display:flex;gap:6px;flex-wrap:wrap;padding:0 14px 8px}
.tags span{font-size:11px;padding:2px 8px;border-radius:999px;background:#16233a;color:#9db4d6}
.kernel{padding:0 0 8px}
.kernel pre{font-size:13px}
label{display:block;font-size:12px;color:#8fa3c4;margin:12px 0 4px}
input,textarea,select{width:100%;padding:10px 12px;font-size:14px;background:#111c30;color:#e6edf7;border:1px solid #24314d;border-radius:10px}
button.primary{margin-top:14px;width:100%;padding:12px;font-size:15px;border:0;border-radius:12px;background:#2563eb;color:#fff}
#reply{margin-top:12px;padding:12px;background:#0f1a2c;border:1px solid #1e2a44;border-radius:12px;font:13px/1.6 ui-monospace,monospace;white-space:pre-wrap;min-height:60px}
footer{position:fixed;left:0;right:0;bottom:0;padding:10px 14px calc(10px + env(safe-area-inset-bottom));background:#0b1220ee;border-top:1px solid #1e2a44;font-size:12px;color:#7f93b5;text-align:center}
</style>
</head>
<body>
<header>
  <h1>压缩策略 · 手机版</h1>
  <div class="stat"><span>内核 ${[...kernel].length} 字</span><span>章节 ${chapters.length}</span><span>规则 ${rules.length}</span><span>v${packageVersion}</span><span id="net">离线可用</span></div>
</header>
<div class="tabs">
  <button data-tab="kernel" class="on">内核</button>
  <button data-tab="chapters">章节</button>
  <button data-tab="rules">规则</button>
  <button data-tab="test">试跑</button>
</div>
<main>
  <section id="kernel" class="on">
    <div class="card kernel"><pre data-copy>${escapeHtml(kernel)}</pre></div>
    <button class="copy" data-text="${escapeHtml(kernel)}">复制内核</button>
  </section>
  <section id="chapters">${chapterCards}
  </section>
  <section id="rules">${ruleCards}
  </section>
  <section id="test">
    <label>接口地址（OpenAI 兼容）</label>
    <input id="base" placeholder="https://api.example.com/v1">
    <label>密钥</label>
    <input id="key" type="password" placeholder="sk-...">
    <label>模型</label>
    <input id="model" placeholder="模型 ID">
    <label>问题</label>
    <textarea id="prompt" rows="3" placeholder="输入要试的请求"></textarea>
    <button class="primary" id="send">带上内核发送</button>
    <div id="reply">回复显示在这里</div>
  </section>
</main>
<footer>内核 ${[...kernel].length} 字 · 首轮按需投递 · 离线可读</footer>
<script>
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} }
};
document.querySelectorAll('.tabs button').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach((item) => item.classList.toggle('on', item === button));
    document.querySelectorAll('main section').forEach((section) => section.classList.toggle('on', section.id === button.dataset.tab));
  });
});
document.addEventListener('click', async (event) => {
  const target = event.target.closest('.copy');
  if (!target) return;
  try { await navigator.clipboard.writeText(target.dataset.text); target.textContent = '已复制'; setTimeout(() => { target.textContent = '复制'; }, 1200); } catch {}
});
const base = document.getElementById('base');
const key = document.getElementById('key');
const model = document.getElementById('model');
const prompt = document.getElementById('prompt');
const reply = document.getElementById('reply');
base.value = store.get('cc.base', '');
key.value = store.get('cc.key', '');
model.value = store.get('cc.model', '');
[base, key, model].forEach((input) => input.addEventListener('change', () => {
  store.set('cc.base', base.value.trim());
  store.set('cc.key', key.value.trim());
  store.set('cc.model', model.value.trim());
}));
document.getElementById('send').addEventListener('click', async () => {
  const endpoint = base.value.trim().replace(/\\/$/, '');
  if (!endpoint) { reply.textContent = '先填接口地址'; return; }
  reply.textContent = '请求中…';
  const kernelText = document.querySelector('#kernel pre').textContent;
  try {
    const response = await fetch(endpoint + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (key.value.trim() || 'none') },
      body: JSON.stringify({ model: model.value.trim() || 'default', messages: [{ role: 'system', content: kernelText }, { role: 'user', content: prompt.value }], max_tokens: 800 })
    });
    const text = await response.text();
    let shown = text;
    try {
      const parsed = JSON.parse(text);
      shown = parsed?.choices?.[0]?.message?.content ?? parsed?.error?.message ?? text;
    } catch {}
    reply.textContent = shown.slice(0, 4000);
  } catch (error) {
    reply.textContent = '请求失败：' + error.message;
  }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
</script>
</body>
</html>
`;

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "index.html"), html, "utf8");

const manifest = {
  name: "压缩策略 · 手机版",
  short_name: "压缩策略",
  id: "./",
  start_url: "./index.html",
  scope: "./",
  display: "standalone",
  lang: "zh-CN",
  background_color: "#0b1220",
  theme_color: "#0f172a",
  icons: [
    { src: "./icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "./icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "./icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
  ]
};
fs.writeFileSync(path.join(outDir, "manifest.webmanifest"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

const crc32 = (buffer) => {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};

const pngChunk = (type, data) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
};

const encodePng = (width, height, rgba) => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const stride = width * 4 + 1;
  const rows = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    rgba.copy(rows, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", zlib.deflateSync(rows, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
};

const iconBars = [
  { width: 600, centerY: 356, color: [147, 197, 253] },
  { width: 430, centerY: 512, color: [96, 165, 250] },
  { width: 260, centerY: 668, color: [37, 99, 235] }
];

const insideRoundedBar = (x, y, centerY, halfWidth) => {
  const halfHeight = 48;
  const radius = 48;
  const dx = Math.max(Math.abs(x - 512) - (halfWidth - radius), 0);
  const dy = Math.max(Math.abs(y - centerY) - (halfHeight - radius), 0);
  return dx * dx + dy * dy <= radius * radius;
};

const drawIcon = (size) => {
  const samples = 4;
  const rgba = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let red = 0;
      let green = 0;
      let blue = 0;
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const x = ((px + (sx + 0.5) / samples) / size) * 1024;
          const y = ((py + (sy + 0.5) / samples) / size) * 1024;
          let color = [11, 18, 32];
          for (const bar of iconBars) {
            if (insideRoundedBar(x, y, bar.centerY, bar.width / 2)) color = bar.color;
          }
          red += color[0];
          green += color[1];
          blue += color[2];
        }
      }
      const count = samples * samples;
      const at = (py * size + px) * 4;
      rgba[at] = Math.round(red / count);
      rgba[at + 1] = Math.round(green / count);
      rgba[at + 2] = Math.round(blue / count);
      rgba[at + 3] = 255;
    }
  }
  return rgba;
};

for (const iconSize of [180, 192, 512]) {
  const rgba = drawIcon(iconSize);
  fs.writeFileSync(path.join(outDir, `icon-${iconSize}.png`), encodePng(iconSize, iconSize, rgba));
}

const buildId = crypto.createHash("sha256").update(html).update(JSON.stringify(manifest)).digest("hex").slice(0, 8);
const sw = `const CACHE = "cc-mobile-${packageVersion}-${buildId}";
const ASSETS = ["./", "./index.html", "./manifest.webmanifest", "./icon-180.png", "./icon-192.png", "./icon-512.png"];
self.addEventListener("install", (event) => { event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (event) => { event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(caches.match("./index.html").then((hit) => hit || fetch(request)));
    return;
  }
  event.respondWith(caches.match(request).then((hit) => hit || fetch(request)));
});
`;
fs.writeFileSync(path.join(outDir, "sw.js"), sw, "utf8");

console.log(JSON.stringify({
  out: path.relative(root, path.join(outDir, "index.html")),
  bytes: fs.statSync(path.join(outDir, "index.html")).size,
  kernelChars: [...kernel].length,
  chapters: chapterData.length,
  rules: ruleData.length,
  icons: [180, 192, 512],
  buildId,
  totalChars: [...kernel].length + chapterData.reduce((sum, item) => sum + [...item.body].length, 0) + ruleData.reduce((sum, item) => sum + [...item.body].length, 0)
}, null, 2));
