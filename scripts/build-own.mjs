import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { readAsset, readAssetSafe, writeAsset } from "../lib/assets.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourceDir = process.env.CTX_SRC || path.join(root, "src");
const prompts = process.env.OUT_DIR ? path.resolve(process.env.OUT_DIR) : path.join(root, "prompts");

if (!fs.existsSync(path.join(sourceDir, "kernel.md"))) {
  console.error(`缺少源目录：${sourceDir}（设 CTX_SRC 或把 kernel.md 放到插件 src/）`);
  process.exit(2);
}

const readSource = (name) => fs.readFileSync(path.join(sourceDir, name), "utf8");
const readJson = (name) => JSON.parse(readSource(name));

const isAscii = (text) => /^[\x20-\x7e]+$/.test(text);
const cleanKeywords = (keywords) => (Array.isArray(keywords) ? keywords : []).filter((keyword) => {
  const key = String(keyword).trim();
  if (!key) return false;
  if (isAscii(key)) return key.length >= 2;
  return key.length >= 2;
});

let kernel = readSource("kernel.md").trim() + "\n";
if (process.env.PERSONA === "off") {
  kernel = kernel.replace(/## 激活[\s\S]*?(?=\n## )/, "").trim() + "\n";
}
const chapters = readJson("chapters.json");
const rules = [...readJson("rules-1.json"), ...readJson("rules-2.json")];

writeAsset(path.join(prompts, "kernel.bin"), kernel);

const entries = [];
chapters.forEach((chapter, index) => {
  const file = `chapters/${String(index + 1).padStart(2, "0")}.bin`;
  const text = `# ${chapter.title}\n\n${chapter.body.trim()}\n`;
  writeAsset(path.join(prompts, file), text);
  entries.push({ id: chapter.id, kind: "chapter", title: chapter.title, file, chars: chapter.body.length, keywords: cleanKeywords(chapter.keywords) });
});

rules.forEach((rule) => {
  const id = rule.id.replace("rule-", "");
  const file = `rules/${id}.bin`;
  const text = `# ${rule.title}\n\n${rule.body.trim()}\n`;
  writeAsset(path.join(prompts, file), text);
  entries.push({ id: rule.id, kind: "rule", title: rule.title, file, chars: rule.body.length, keywords: cleanKeywords(rule.keywords) });
});

const keep = new Set(entries.map((entry) => entry.file));
for (const dir of ["chapters", "rules"]) {
  const full = path.join(prompts, dir);
  if (!fs.existsSync(full)) continue;
  for (const name of fs.readdirSync(full)) {
    const rel = dir + "/" + name;
    if (!keep.has(rel)) fs.rmSync(path.join(full, name));
  }
}

writeAsset(path.join(prompts, "index.bin"), JSON.stringify(entries, null, 2) + "\n");

const catalog = [
  "## 可用章节",
  "",
  ...chapters.map((chapter) => `${chapter.id} — ${chapter.title}（${cleanKeywords(chapter.keywords).slice(0, 4).join("/")}）`),
  "",
].join("\n");
writeAsset(path.join(prompts, "catalog.bin"), catalog + "\n");

const total = kernel.length + chapters.reduce((sum, chapter) => sum + chapter.body.length, 0) + rules.reduce((sum, rule) => sum + rule.body.length, 0);
const upstream = readAssetSafe(path.join(prompts, "full.bin")).length;

const docPath = process.env.SHELF_DOC;
if (docPath) {
  const lines = [
    "# 章节目录（本地原创）",
    "",
    `内核 ${kernel.length} 字；章节 ${chapters.length}；规则 ${rules.length}；正文合计 ${total} 字；目录 ${catalog.length} 字。`,
    "",
    "| 场景 | 章节 | 字数 |",
    "|---|---|---|",
    ...chapters.map((chapter) => `| ${chapter.title} | \`${chapter.id}\` | ${chapter.body.length} |`),
    "",
  ];
  fs.writeFileSync(docPath, lines.join("\n"), "utf8");
}

console.log(JSON.stringify({
  source: sourceDir,
  kernel: kernel.length,
  catalog: catalog.length,
  chapters: chapters.length,
  chapterChars: chapters.reduce((sum, chapter) => sum + chapter.body.length, 0),
  rules: rules.length,
  ruleChars: rules.reduce((sum, rule) => sum + rule.body.length, 0),
  total,
  upstream,
  ratio: upstream ? Number((total / upstream).toFixed(3)) : null,
  entries: entries.length,
}, null, 2));

try {
  const keyFile = path.join(process.env.USERPROFILE ?? process.env.HOME ?? ".", ".dsh", "keys", "context-compact.key");
  if (fs.existsSync(keyFile)) execFileSync(process.execPath, [path.join(root, "scripts", "seal-assets.mjs"), "seal"], { stdio: "ignore" });
} catch {
  process.exitCode = 0;
}
