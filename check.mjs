import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readAsset } from "./lib/assets.js";
import { loadLibrary, pickChapters } from "./lib/library.js";
import crypto from "node:crypto";

const root = path.dirname(fileURLToPath(import.meta.url));
const checks = [];
const record = (label, ok, detail = "") => checks.push({ label, ok, detail });

const kernel = readAsset(path.join(root, "prompts", "kernel.bin"));
record("内核可读", kernel.length > 200 && kernel.length < 900, `${kernel.length} 字`);

let index = [];
try {
  index = JSON.parse(readAsset(path.join(root, "prompts", "index.bin")));
} catch {
  index = [];
}
record("索引可解析", Array.isArray(index) && index.length >= 2, `${index.length} 条`);

const missing = index.filter((entry) => !fs.existsSync(path.join(root, "prompts", entry.file)));
record("章节文件齐全", missing.length === 0, missing.map((entry) => entry.id).join(","));

const mismatch = index.filter((entry) => readAsset(path.join(root, "prompts", entry.file)).split("\n").slice(1).join("\n").trim().length !== entry.chars);
record("字数与索引一致", mismatch.length === 0, mismatch.map((entry) => entry.id).join(","));

const library = loadLibrary(path.join(root, "prompts"));
const hits = pickChapters("写长一点，两千字的报告", library).map((item) => item.entry.id);
record("路由命中", hits.includes("delivery-long"), hits.join(",") || "无");

const misses = pickChapters("今天天气怎么样", library).map((item) => item.entry.id);
record("日常不误伤", misses.length === 0, misses.join(",") || "无");

let mismatchFiles = [];
try {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "MANIFEST.json"), "utf8"));
  for (const [relative, digest] of Object.entries(manifest.sha256 ?? {})) {
    const actual = crypto.createHash("sha256").update(fs.readFileSync(path.join(root, relative))).digest("hex");
    if (actual !== digest) mismatchFiles.push(relative);
  }
} catch {
  mismatchFiles = fs.existsSync(path.join(root, "MANIFEST.json")) ? ["MANIFEST 读取失败"] : [];
}
record("文件校验和一致", mismatchFiles.length === 0, mismatchFiles.slice(0, 3).join(" "));

let sumsBad = [];
let packageDigest = "";
try {
  const lines = fs.readFileSync(path.join(root, "SHA256SUMS.txt"), "utf8").split("\n").filter(Boolean);
  for (const line of lines) {
    const [digest, relative] = line.trim().split(/\s+/);
    const actual = crypto.createHash("sha256").update(fs.readFileSync(path.join(root, relative))).digest("hex");
    if (actual !== digest) sumsBad.push(relative);
  }
  packageDigest = crypto.createHash("sha256").update(fs.readFileSync(path.join(root, "MANIFEST.json"))).digest("hex");
} catch {
  sumsBad = ["SHA256SUMS 读取失败"];
}
record("校验和清单一致", sumsBad.length === 0, sumsBad.slice(0, 3).join(" "));

const failed = checks.filter((check) => !check.ok);
for (const check of checks) console.log(`${check.ok ? "PASS" : "FAIL"}  ${check.label}${check.detail ? `  [${check.detail}]` : ""}`);
console.log(`\n包摘要 ${packageDigest || "未生成"}（贴到发布页，装前核对）`);
console.log(`${checks.length - failed.length}/${checks.length} passed`);
process.exitCode = failed.length === 0 ? 0 : 1;
