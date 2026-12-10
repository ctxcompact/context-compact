import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

function arg(name, fallback = "") {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && index + 1 < process.argv.length ? process.argv[index + 1] : fallback;
}

const urls = arg("urls").split(",").map((item) => item.trim()).filter(Boolean);
const out = path.resolve(arg("out", "download.bin"));
const chunkBytes = Math.max(1024 * 1024, Number(arg("chunk-size", String(8 * 1024 * 1024))));
const concurrency = Math.max(1, Number(arg("concurrency", "48")));
const expectSha = arg("sha256", "").toUpperCase();
const partDir = `${out}.parts`;
const timeoutMs = Math.max(15000, Number(arg("timeout", "120000")));
const retriesPerChunk = Math.max(1, Number(arg("retries", "3")));

if (urls.length === 0) {
  console.error("缺 --urls");
  process.exit(2);
}

let total = 0;
let headSource = "";
for (const url of urls) {
  try {
    const head = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(20000) });
    if (head.ok) {
      const length = Number(head.headers.get("content-length") ?? 0);
      if (length > 0) {
        total = length;
        headSource = url;
        break;
      }
    }
  } catch {
    continue;
  }
}
if (!total) {
  console.error("所有源都拿不到 content-length");
  process.exit(3);
}

const count = Math.ceil(total / chunkBytes);
console.log(JSON.stringify({ headSource, total, chunkBytes, count, concurrency, retriesPerChunk }));

fs.mkdirSync(partDir, { recursive: true });
const pending = [];
for (let index = 0; index < count; index += 1) {
  const start = index * chunkBytes;
  const end = Math.min(total - 1, start + chunkBytes - 1);
  const expected = end - start + 1;
  const file = path.join(partDir, `${String(index).padStart(5, "0")}.bin`);
  if (fs.existsSync(file) && fs.statSync(file).size === expected) continue;
  pending.push({ index, start, end, expected, file });
}
console.log(JSON.stringify({ pending: pending.length, done: count - pending.length }));

let cursor = 0;
let fetched = 0;
let failures = 0;

async function worker(workerId) {
  while (cursor < pending.length) {
    const task = pending[cursor];
    cursor += 1;
    let ok = false;
    for (let attempt = 0; attempt < retriesPerChunk; attempt += 1) {
      const source = urls[(workerId + attempt) % urls.length];
      try {
        const response = await fetch(source, {
          headers: { Range: `bytes=${task.start}-${task.end}` },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (response.status !== 206 && response.status !== 200) throw new Error(`status ${response.status}`);
        const buffer = Buffer.from(await response.arrayBuffer());
        if (buffer.length !== task.expected) throw new Error(`长度 ${buffer.length} != ${task.expected}`);
        fs.writeFileSync(task.file, buffer);
        ok = true;
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
      }
    }
    if (ok) fetched += 1;
    else failures += 1;
    if ((fetched + failures) % 10 === 0) console.log(`进度 完成=${fetched} 失败=${failures} 剩余=${pending.length - fetched - failures}`);
  }
}

await Promise.all(Array.from({ length: Math.min(concurrency, pending.length || 1) }, (_, index) => worker(index)));

if (failures > 0) {
  console.error(`有 ${failures} 块失败，重跑本命令会续传`);
  process.exit(4);
}

const merged = Buffer.concat(Array.from({ length: count }, (_, index) => fs.readFileSync(path.join(partDir, `${String(index).padStart(5, "0")}.bin`))));
fs.writeFileSync(out, merged);
const digest = crypto.createHash("sha256").update(merged).digest("hex").toUpperCase();
console.log(JSON.stringify({ out, bytes: merged.length, total, sha256: digest, expectSha: expectSha || null, match: expectSha ? digest === expectSha : null }, null, 2));
process.exit(expectSha && digest !== expectSha ? 5 : 0);
