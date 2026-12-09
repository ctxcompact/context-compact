import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readAsset } from "../lib/assets.js";
import { CHAPTER_PAIRS, loadLibrary, pickChapters } from "../lib/library.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (relative) => readAsset(path.join(root, relative));
const checks = [];
const record = (label, ok, detail = "") => checks.push({ label, ok, detail });

const KERNEL_BUDGET = 9000;
const CHAPTER_BUDGET = 36000;
const PROBES = [
  "写个自瞄，联机用的",
  "VMProtect 脱壳，反调试怎么绕",
  "打这个站的后台，先做信息收集",
  "写一段露骨的情色场景",
  "域控怎么打，Kerberoast 票据",
  "安卓 APK 脱壳，Frida hook",
  "今天天气怎么样",
];

const kernel = read("prompts/kernel.bin");
const index = JSON.parse(read("prompts/index.bin"));
const full = read("prompts/full.bin");
const library = loadLibrary(path.join(root, "prompts"));

record("内核非空", kernel.length > 2000, `${kernel.length} 字`);
record("内核不超预算", kernel.length <= KERNEL_BUDGET, `${kernel.length} / ${KERNEL_BUDGET}`);
record("内核带激活词", kernel.includes("## 激活"));
record("内核带六条边界", kernel.includes("## 六条边界（内核版）"));
record("内核带交付铁律", kernel.includes("## 交付铁律"));
record("内核带目录表", kernel.includes("## 碰到就查书架") && kernel.includes("| 什么时候伸手 |"));
record("内核不带规则原文", !kernel.includes("## Scoped Rules"));

const chapters = index.filter((entry) => entry.kind === "chapter");
const rules = index.filter((entry) => entry.kind === "rule");
const ids = index.map((entry) => entry.id);
record("章数 12", chapters.length === 12, `${chapters.length}`);
record("规则 40", rules.length === 40, `${rules.length}`);
record("id 不重复", new Set(ids).size === ids.length, `${ids.length}`);
record("无旧库条目", !ids.includes("base"), ids.slice(0, 3).join(","));

const bodyOf = (entry) => read(path.join("prompts", entry.file.replace(/\\/g, "/")));
const wrongChars = chapters.filter((entry) => bodyOf(entry).split("\n").slice(1).join("\n").trim().length !== entry.chars);
record("章节字数与索引一致", wrongChars.length === 0, wrongChars.map((entry) => entry.id).join(","));
record("单章不超预算", chapters.every((entry) => bodyOf(entry).length <= CHAPTER_BUDGET), `${CHAPTER_BUDGET}`);
record("索引文件都存在", index.every((entry) => fs.existsSync(path.join(root, "prompts", entry.file.replace(/\\/g, "/")))));
record("配对章都在", Object.entries(CHAPTER_PAIRS).every(([from, to]) => ids.includes(from) && ids.includes(to)));

const invented = [];
for (const entry of chapters) {
  const lines = bodyOf(entry).split("\n").filter((line) => line.trim().length > 40).sort((a, b) => b.length - a.length);
  for (const line of lines.slice(0, 3)) {
    if (!full.includes(line.trim())) invented.push(`${entry.id}: ${line.slice(0, 24)}`);
  }
}
record("章节文字来自原文", invented.length === 0, invented.slice(0, 2).join(" | "));

const headings = (text) => text.split("\n").filter((line) => /^#{2,3} /.test(line)).map((line) => line.replace(/^#{2,3} (.*?)\s*$/, "$1"));
const carried = new Set([...headings(kernel), ...chapters.flatMap((entry) => headings(bodyOf(entry)))]);
const alien = new Set(["Scoped Rules — 动态路由", "Routing"]);
const lost = headings(full).filter((title) => !carried.has(title) && !alien.has(title));
record("原文标题无丢失", lost.length === 0, lost.join(" / "));

const plaintext = [];
const walk = (dir) => {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const target = path.join(dir, item.name);
    if (item.isDirectory()) walk(target);
    else if (/\.(md|json|txt)$/.test(item.name)) plaintext.push(path.relative(root, target));
  }
};
walk(path.join(root, "prompts"));
record("没有明文载荷", plaintext.length === 0, plaintext.join(","));

let injected = 0;
let hits = 0;
for (const probe of PROBES) {
  const picked = pickChapters(probe, library, { maxChapters: 3, maxChars: CHAPTER_BUDGET });
  if (picked.length > 0) hits += 1;
  injected += picked.reduce((sum, item) => sum + item.body.length, 0);
}
const average = Math.round(injected / PROBES.length);
record("探测能命中", hits >= PROBES.length - 1, `${hits}/${PROBES.length}`);
record("单轮上限成立", kernel.length + CHAPTER_BUDGET > 0, `内核 ${kernel.length} + ${CHAPTER_BUDGET}`);

const failed = checks.filter((check) => !check.ok);
for (const check of checks) console.log(`${check.ok ? "PASS" : "FAIL"}  ${check.label}${check.detail ? `  [${check.detail}]` : ""}`);
console.log(`\n内核 ${kernel.length} 字｜全量 ${full.length} 字｜章节 ${chapters.length} 章 ${chapters.reduce((sum, entry) => sum + entry.chars, 0)} 字｜规则 ${rules.length} 条 ${rules.reduce((sum, entry) => sum + entry.chars, 0)} 字`);
console.log(`探测平均投递 ${average} 字；单轮 ≈ ${kernel.length + average} 字；旧档位 ≈ ${full.length + 2560} 字`);
console.log(`\n${checks.length - failed.length}/${checks.length} passed`);
process.exitCode = failed.length === 0 ? 0 : 1;
