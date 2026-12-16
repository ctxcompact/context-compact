import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

function arg(name, fallback = "") {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && index + 1 < process.argv.length ? process.argv[index + 1] : fallback;
}

const url = arg("url");
const out = path.resolve(arg("out", "download.bin"));
const total = Number(arg("total", "0"));
const chunkBytes = Math.max(1024 * 1024, Number(arg("chunk-size", String(8 * 1024 * 1024))));
const concurrency = Math.max(1, Number(arg("concurrency", "12")));
const timeoutSeconds = Math.max(30, Number(arg("timeout", "180")));
const partDir = `${out}.parts`;

if (!url || !total) {
  console.error("缺 --url 或 --total");
  process.exit(2);
}

fs.mkdirSync(partDir, { recursive: true });
const count = Math.ceil(total / chunkBytes);
const pending = [];
for (let index = 0; index < count; index += 1) {
  const start = index * chunkBytes;
  const end = Math.min(total - 1, start + chunkBytes - 1);
  const expected = end - start + 1;
  const file = path.join(partDir, `${String(index).padStart(5, "0")}.bin`);
  if (fs.existsSync(file) && fs.statSync(file).size === expected) continue;
  pending.push({ index, start, end, expected, file });
}
console.log(JSON.stringify({ total, count, pending: pending.length, concurrency }));

function fetchChunk(task) {
  return new Promise((resolve) => {
    const child = spawn("curl.exe", [
      "-sS", "-L", "--retry", "3", "--retry-delay", "2",
      "--connect-timeout", "20", "--max-time", String(timeoutSeconds),
      "-r", `${task.start}-${task.end}`, "-o", task.file, url,
    ], { stdio: "ignore" });
    child.on("exit", () => {
      const size = fs.existsSync(task.file) ? fs.statSync(task.file).size : 0;
      resolve(size === task.expected);
    });
    child.on("error", () => resolve(false));
  });
}

let cursor = 0;
let ok = 0;
let fail = 0;

async function worker() {
  while (cursor < pending.length) {
    const task = pending[cursor];
    cursor += 1;
    const success = await fetchChunk(task);
    if (success) ok += 1;
    else fail += 1;
    if ((ok + fail) % 10 === 0) console.log(`进度 完成=${ok} 失败=${fail} 总待=${pending.length}`);
  }
}

await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, worker));
console.log(JSON.stringify({ ok, fail, expect: count, partDir }, null, 2));
process.exit(fail === 0 ? 0 : 4);
