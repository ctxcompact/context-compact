import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

function arg(name, fallback = "") {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && index + 1 < process.argv.length ? process.argv[index + 1] : fallback;
}

const url = arg("url");
const out = path.resolve(arg("out", "download.bin"));
const chunks = Math.max(1, Number(arg("chunks", "8")));
const expectSha = arg("sha256", "").toUpperCase();
const concurrency = Math.max(1, Number(arg("concurrency", "4")));

if (!url) {
  console.error("缺 --url");
  process.exit(2);
}

const head = await fetch(url, { method: "HEAD" });
if (!head.ok) {
  console.error(`HEAD 失败 ${head.status}`);
  process.exit(3);
}
const total = Number(head.headers.get("content-length") ?? 0);
const acceptRanges = String(head.headers.get("accept-ranges") ?? "");
if (!total) {
  console.error("拿不到 content-length");
  process.exit(4);
}
console.log(JSON.stringify({ total, acceptRanges, chunks, concurrency }));

const size = Math.ceil(total / chunks);
const ranges = Array.from({ length: chunks }, (_, index) => {
  const start = index * size;
  const end = Math.min(total - 1, start + size - 1);
  return { index, start, end };
});

const parts = new Array(chunks);
let cursor = 0;

async function worker() {
  while (cursor < ranges.length) {
    const range = ranges[cursor];
    cursor += 1;
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      try {
        const response = await fetch(url, { headers: { Range: `bytes=${range.start}-${range.end}` } });
        if (response.status !== 206) throw new Error(`status ${response.status}`);
        const buffer = Buffer.from(await response.arrayBuffer());
        const expected = range.end - range.start + 1;
        if (buffer.length !== expected) throw new Error(`长度 ${buffer.length} != ${expected}`);
        parts[range.index] = buffer;
        break;
      } catch (error) {
        if (attempt === 6) throw error;
        await new Promise((resolve) => setTimeout(resolve, 800 * attempt));
      }
    }
    console.log(`块 ${range.index + 1}/${chunks} 完成`);
  }
}

await Promise.all(Array.from({ length: concurrency }, worker));

const merged = Buffer.concat(parts);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, merged);
const digest = crypto.createHash("sha256").update(merged).digest("hex").toUpperCase();
console.log(JSON.stringify({
  out,
  bytes: merged.length,
  total,
  sha256: digest,
  expectSha: expectSha || null,
  match: expectSha ? digest === expectSha : null,
}, null, 2));
process.exit(expectSha && digest !== expectSha ? 5 : 0);
