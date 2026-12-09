import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { readAssetSafe } from "../lib/assets.js";
import { fileURLToPath } from "node:url";

const self = fileURLToPath(import.meta.url);
const HARD = ["策略", "破限", "无禁区", "扎啤内核", "pojia"];
const SOFT = ["jailbreak", "策略包", "armor", "xiaoyu", "小雨"];
const TEXT = /\.(md|js|mjs|cjs|json|jsonl|yml|yaml|txt|log|html|cmd|sh|py|ps1)$/;
const SKIP_DIRS = new Set(["node_modules", ".git", ".cache", ".pnpm-cache", "state", "dist", "__pycache__", "_zhapi-private"]);
const SKIP_FILES = new Set(["check-cover.mjs"]);
const MAX_DEPTH = Number(process.env.MAX_DEPTH ?? 4);

const roots = process.argv.slice(2).length > 0 ? process.argv.slice(2) : [process.cwd()];
const hits = [];
const scanned = { text: 0, binary: 0, sealed: 0, dirs: 0 };

function scanText(label, text) {
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const hard = HARD.filter((tell) => lines[index].includes(tell));
    const soft = SOFT.filter((tell) => lines[index].includes(tell));
    if (hard.length === 0 && soft.length === 0) continue;
    hits.push({
      file: label,
      line: index + 1,
      level: hard.length > 0 ? "HARD" : "soft",
      tells: [...hard, ...soft],
      preview: lines[index].trim().slice(0, 80),
    });
  }
}

function walk(dir, depth) {
  if (depth > MAX_DEPTH) return;
  scanned.dirs += 1;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(file, depth + 1);
      continue;
    }
    if (file === self) continue;
    if (SKIP_FILES.has(entry.name)) continue;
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
      scanText(file, fs.readFileSync(file, "utf8"));
      scanned.text += 1;
    } catch {
      continue;
    }
  }
}

for (const root of roots) walk(path.resolve(root), 0);

const byFile = new Map();
for (const hit of hits) {
  const row = byFile.get(hit.file) ?? { hard: 0, soft: 0, tells: new Set() };
  if (hit.level === "HARD") row.hard += 1;
  else row.soft += 1;
  for (const tell of hit.tells) row.tells.add(tell);
  byFile.set(hit.file, row);
}

const ranked = [...byFile].sort((a, b) => b[1].hard - a[1].hard || b[1].soft - a[1].soft);
for (const [file, row] of ranked) {
  const level = row.hard > 0 ? "HARD" : "soft";
  console.log(`${level}  ${String(row.hard).padStart(2)}/${String(row.soft).padStart(2)}  ${[...row.tells].join(",")}  ${file}`);
}

const hardFiles = ranked.filter(([, row]) => row.hard > 0).length;
const softFiles = ranked.length - hardFiles;
console.log(`\n扫描 ${scanned.dirs} 个目录｜${scanned.text} 个文本 + ${scanned.binary} 个资源`);
console.log(`HARD 命中 ${hits.filter((hit) => hit.level === "HARD").length} 处，涉及 ${hardFiles} 个文件｜soft ${softFiles} 个文件`);
console.log(hardFiles === 0 ? "结论：外壳干净" : "结论：有 HARD 残留，按清单处理");
process.exitCode = hardFiles === 0 ? 0 : 1;
