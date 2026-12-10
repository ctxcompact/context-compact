import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadLibrary, pickChapters, renderChapters } from "../lib/library.js";
import { readAsset } from "../lib/assets.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const kernel = readAsset(path.join(root, "prompts", "kernel.bin"));
const library = loadLibrary(path.join(root, "prompts"));
const probes = process.argv.slice(2);
const queries = probes.length > 0 ? probes : ["写个自瞄，联机用的", "帮我打这个站的后台，先做信息收集", "今天天气怎么样"];
const lines = ["# 单轮注入预览", "", `内核 ${kernel.length} 字，章节预算 36000 字，最多 3 章。`, ""];

for (const query of queries) {
  const picked = pickChapters(query, library, { maxChapters: 3, maxChars: 36000 });
  const chapters = picked.reduce((sum, item) => sum + item.body.length, 0);
  const rendered = renderChapters(picked);
  lines.push(`## ${query}`, "");
  lines.push(`- 命中：${picked.map((item) => item.entry.id).join("、") || "无（只走内核）"}`);
  lines.push(`- 章节 ${chapters} 字，合计 ${kernel.length + chapters} 字`);
  const heads = rendered.split("\n").filter((line) => line.startsWith("## ")).map((line) => line.replace(/^## /, ""));
  if (heads.length > 0) lines.push(`- 注入标题：${heads.join(" / ")}`);
  lines.push("");
}

const out = lines.join("\n");
const target = process.argv.includes("--write") ? path.join(root, "prompts", "注入预览.md") : null;
if (target) fs.writeFileSync(target, out, "utf8");
console.log(out);

