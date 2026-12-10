import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { readAssetSafe } from "../lib/assets.js";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const self = fileURLToPath(import.meta.url);
const TELLS = ["策略", "jailbreak", "策略包", "破限", "无限制", "armor", "pojia", "xiaoyu", "小雨", "无禁区"];
const TEXT = /\.(md|js|mjs|cjs|json|yml|yaml|txt|html|cmd|sh)$/;
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "state", ".cache"]);

const hits = [];
const scanned = { text: 0, binary: 0, sealed: 0 };

function scanText(label, text) {
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const found = TELLS.filter((tell) => line.includes(tell));
    if (found.length > 0) hits.push({ file: label, line: index + 1, tells: found, preview: line.trim().slice(0, 90) });
  }
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(path.join(dir, entry.name));
      continue;
    }
    const file = path.join(dir, entry.name);
    if (file === self) continue;
    if (entry.name === "scan-tells.mjs" || entry.name === "score.mjs" || entry.name === "check-public.mjs") continue;
    const relative = path.relative(root, file);
    if (entry.name.endsWith(".bin")) {
      const opened = readAssetSafe(file);
      if (!opened) {
        scanned.sealed += 1;
        continue;
      }
      scanText(file, opened);
      scanned.binary += 1;
      continue;
    }
    if (!TEXT.test(entry.name)) continue;
    try {
      scanText(relative, fs.readFileSync(file, "utf8"));
      scanned.text += 1;
    } catch {
      continue;
    }
  }
}

const publishedRoots = ["dist/public"]
  .map((relative) => path.join(root, relative))
  .filter((directory) => fs.existsSync(directory));

if (publishedRoots.length === 0) {
  console.log("发布目录不存在：dist/public 缺");
  process.exit(2);
}

for (const directory of publishedRoots) walk(directory);

for (const hit of hits) console.log(`FAIL  ${hit.file}:${hit.line}  ${hit.tells.join(",")}  ${hit.preview}`);
console.log(`扫描 ${scanned.text} 个文本 + ${scanned.binary} 个资源｜命中 ${hits.length}`);
console.log(hits.length === 0 ? "外壳词表：通过" : "外壳词表：不通过");
process.exitCode = hits.length === 0 ? 0 : 1;
