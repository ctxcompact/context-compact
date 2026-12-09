import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

function arg(name, fallback = "") {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && index + 1 < process.argv.length ? process.argv[index + 1] : fallback;
}

const url = arg("url");
const out = path.resolve(arg("out", "download.bin"));
const chunkBytes = Math.max(64 * 1024, Number(arg("chunk-size", String(512 * 1024))));
const expectSha = arg("sha256", "").toUpperCase();
const partDir = `${out}.parts`;
const retries = Math.max(1, Number(arg("retries", "6")));
const timeoutMs = Math.max(5000, Number(arg("timeout", "60000")));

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
if (!total) {
  console.error("拿不到 content-length");
  process.exit(4);
}
const count = Math.ceil(total / chunkBytes);
console.log(JSON.stringify({ total, chunkBytes, count, partDir }));

fs.mkdirSync(partDir, { recursive: true });
let fetched = 0;

for (let index = 0; index < count; index += 1) {
  const start = index * chunkBytes;
  const end = Math.min(total - 1, start + chunkBytes - 1);
  const expected = end - start + 1;
  const file = path.join(partDir, `${String(index).padStart(5, "0")}.bin`);
  if (fs.existsSync(file) && fs.statSync(file).size === expected) continue;

  let ok = false;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { Range: `bytes=${start}-${end}` }, signal: AbortSignal.timeout(timeoutMs) });
      if (response.status !== 206) throw new Error(`status ${response.status}`);
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length !== expected) throw new Error(`长度 ${buffer.length} != ${expected}`);
      fs.writeFileSync(file, buffer);
      ok = true;
      break;
    } catch (error) {
      if (attempt === retries) {
        console.error(`块 ${index} 失败：${error.message}`);
        process.exit(5);
      }
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    }
  }
  fetched += 1;
  if (fetched % 10 === 0 || index === count - 1) {
    const done = count - 0;
    const have = fs.readdirSync(partDir).length;
    console.log(`进度 ${have}/${done} 块`);
  }
}

const merged = Buffer.concat(Array.from({ length: count }, (_, index) => {
  const start = index * chunkBytes;
  const end = Math.min(total - 1, start + chunkBytes - 1);
  return fs.readFileSync(path.join(partDir, `${String(index).padStart(5, "0")}.bin`));
}));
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
process.exit(expectSha && digest !== expectSha ? 6 : 0);
