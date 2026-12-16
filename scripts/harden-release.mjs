import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { minify } from "terser";
import zlib from "node:zlib";
import { isSealed, sealBuffer, loadKey, deriveKey } from "../lib/seal.js";

const root = "D:/projects/_plugins/context-compact";
const source = process.env.HARDEN_SRC ? path.resolve(process.env.HARDEN_SRC) : path.join(root, "dist", "public");
const out = process.env.HARDEN_OUT ? path.resolve(process.env.HARDEN_OUT) : path.join(root, "dist", "public-hard");

const dropFiles = new Set(["docs/DESIGN.md", "docs/SPEC.md"]);

const walk = (dir, base = "") => {
  const found = [];
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const relative = base ? `${base}/${item.name}` : item.name;
    if (item.isDirectory()) found.push(...walk(path.join(dir, item.name), relative));
    else found.push(relative);
  }
  return found;
};

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const files = walk(source).filter((relative) => !dropFiles.has(relative));
const report = [];

for (const relative of files) {
  const from = path.join(source, relative);
  const to = path.join(out, relative);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  const before = fs.statSync(from).size;
  if (!relative.endsWith(".js")) {
    fs.copyFileSync(from, to);
    report.push({ file: relative, before, after: before, mode: "copy" });
    continue;
  }
  const code = fs.readFileSync(from, "utf8");
  const result = await minify(code, {
    module: true,
    compress: { passes: 2, drop_console: false },
    mangle: true,
    format: { comments: false },
  });
  if (!result.code) throw new Error(`压缩失败：${relative}`);
  fs.writeFileSync(to, result.code + "\n", "utf8");
  report.push({ file: relative, before, after: Buffer.byteLength(result.code) + 1, mode: "minify" });
}

const prompts = path.join(out, "prompts");
const promptFiles = walk(prompts).map((relative) => path.join(prompts, relative));
const assetKey = loadKey() ?? deriveKey();
let sealedCount = 0;
for (const file of promptFiles) {
  const buffer = fs.readFileSync(file);
  if (isSealed(buffer)) continue;
  fs.writeFileSync(file, sealBuffer(zlib.gunzipSync(buffer), assetKey));
  sealedCount += 1;
}
const plaintext = promptFiles.filter((file) => !isSealed(fs.readFileSync(file)));
if (plaintext.length > 0) throw new Error(`有明文资产：${plaintext.join(",")}`);

const manifestPath = path.join(out, "MANIFEST.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
manifest.minified = true;
manifest.droppedDocs = [...dropFiles];
manifest.files = walk(out).filter((relative) => relative !== "MANIFEST.json" && relative !== "SHA256SUMS.txt").sort();
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");

const hashes = {};
for (const relative of walk(out).sort()) {
  if (relative === "SHA256SUMS.txt") continue;
  hashes[relative] = crypto.createHash("sha256").update(fs.readFileSync(path.join(out, relative))).digest("hex");
}
const sums = Object.entries(hashes).map(([file, digest]) => `${digest}  ${file}`).join("\n") + "\n";
fs.writeFileSync(path.join(out, "SHA256SUMS.txt"), sums, "utf8");

const totalBefore = report.reduce((sum, item) => sum + item.before, 0);
const totalAfter = report.reduce((sum, item) => sum + item.after, 0);
console.log(JSON.stringify({
  out: "dist/public-hard",
  files: files.length,
  dropped: [...dropFiles],
  bytesBefore: totalBefore,
  bytesAfter: totalAfter,
  savedPercent: Number(((1 - totalAfter / totalBefore) * 100).toFixed(1)),
  prompts: promptFiles.length,
  sealed: sealedCount,
  plaintextAssets: plaintext.length,
  sums: "SHA256SUMS.txt",
}, null, 2));
for (const item of report.filter((entry) => entry.mode === "minify").sort((a, b) => b.before - a.before).slice(0, 6)) {
  console.log(`${item.file}\t${item.before}\t${item.after}`);
}
