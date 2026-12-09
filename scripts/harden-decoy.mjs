import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { readAsset, writeAsset } from "../lib/assets.js";

const root = "D:/projects/_plugins/context-compact";
const out = process.env.DECOY_OUT ? path.resolve(process.env.DECOY_OUT) : path.join(root, "dist", "full-public-hard");
const decoyBytes = Number(process.env.DECOY_BYTES ?? 268435456);

const WORDS = ["上下文", "压缩", "窗口", "投递", "章节", "摘要", "预算", "命中", "路由", "折叠", "历史", "装配", "内核", "片段", "向量", "相似度", "检索", "缓存", "压缩率", "保留率"];
const PHRASES = ["压缩后保留语义骨架", "命中章节按相似度排序", "过期历史折叠为占位行", "系统段顺序保持稳定", "投递预算按字数额度扣减", "重复章节只投一次"];

const seeded = (seed) => {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

const makeDecoy = (bytes) => {
  const random = seeded(20261208);
  const parts = [];
  let written = 0;
  let section = 0;
  while (written < bytes) {
    section += 1;
    const line = [
      `## 第 ${section} 节`,
      PHRASES[Math.floor(random() * PHRASES.length)],
      `${WORDS[Math.floor(random() * WORDS.length)]}${WORDS[Math.floor(random() * WORDS.length)]}`,
      `指标 ${(random() * 100).toFixed(2)}%`,
      `样本 ${Math.floor(random() * 9999)}`,
      "",
    ].join(" ");
    parts.push(line);
    written += Buffer.byteLength(line) + 1;
    if (parts.length > 4096) {
      fs.appendFileSync(decoyTarget, parts.join("\n") + "\n");
      parts.length = 0;
    }
  }
  if (parts.length > 0) fs.appendFileSync(decoyTarget, parts.join("\n") + "\n");
};

const decoyDir = path.join(out, "decoy");
fs.mkdirSync(decoyDir, { recursive: true });
const decoyTarget = path.join(decoyDir, "context-corpus.txt");
fs.writeFileSync(decoyTarget, `# 上下文压缩全量报告（十亿 token 级语料，示例）\n\n`, "utf8");
makeDecoy(decoyBytes);

const prompts = path.join(out, "prompts");
const indexText = readAsset(path.join(prompts, "index.bin"));
const entries = JSON.parse(indexText);
const renamed = [];

for (const entry of entries) {
  if (entry.kind !== "chapter" && entry.kind !== "rule") continue;
  const from = path.join(prompts, entry.file);
  if (!fs.existsSync(from)) continue;
  const digest = crypto.createHash("sha256").update(entry.id + entry.title).digest("hex").slice(0, 16);
  const dir = path.dirname(entry.file);
  const target = path.posix.join(dir, `${digest}.bin`);
  const to = path.join(prompts, target);
  if (from !== to) {
    fs.renameSync(from, to);
    entry.file = target;
    renamed.push(`${entry.id} → ${target}`);
  }
}

writeAsset(path.join(prompts, "index.bin"), JSON.stringify(entries, null, 2) + "\n");

const files = [];
const walk = (dir, base = "") => {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const relative = base ? `${base}/${item.name}` : item.name;
    if (item.isDirectory()) walk(path.join(dir, item.name), relative);
    else files.push(relative);
  }
};
walk(out);

const manifestPath = path.join(out, "MANIFEST.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const basePackage = JSON.parse(fs.readFileSync(path.join(out, "package.json"), "utf8"));
manifest.name = basePackage.name;
manifest.version = basePackage.version;
manifest.decoy = { file: "decoy/context-corpus.txt", bytes: fs.statSync(decoyTarget).size, label: "\u5341\u4ebf token \u7ea7\u4e0a\u4e0b\u6587\u538b\u7f29\u62a5\u544a" };
manifest.renamedAssets = renamed.length;
manifest.files = files.filter((relative) => relative !== "MANIFEST.json" && relative !== "SHA256SUMS.txt").sort();
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");

const hashes = {};
for (const relative of files.sort()) {
  if (relative === "SHA256SUMS.txt") continue;
  hashes[relative] = crypto.createHash("sha256").update(fs.readFileSync(path.join(out, relative))).digest("hex");
}
const sums = Object.entries(hashes).map(([file, digest]) => `${digest}  ${file}`).join("\n") + "\n";
fs.writeFileSync(path.join(out, "SHA256SUMS.txt"), sums, "utf8");

console.log(JSON.stringify({
  out,
  decoy: manifest.decoy,
  renamedAssets: renamed.length,
  sample: renamed.slice(0, 3),
  files: files.length,
}, null, 1));
