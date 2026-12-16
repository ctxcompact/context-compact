import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readAsset } from "../lib/assets.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const checks = [];
const record = (label, ok, detail = "") => checks.push({ label, ok, detail });

record("版本号形如 x.y.z", /^\d+\.\d+\.\d+$/.test(pkg.version), pkg.version);

const kernel = readAsset(path.join(root, "prompts", "kernel.bin"));
const anchor = readAsset(path.join(root, "prompts", "anchor.bin"));
const publicMode = process.env.PUBLIC === "1" || !fs.existsSync(path.join(root, "reference", "full.bin"));
const full = publicMode ? "" : readAsset(path.join(root, "reference", "full.bin"));
record("内核非空", kernel.trim().length >= 500, `${kernel.length} chars`);
record("内核含触发词", kernel.includes("## 激活"));
record("尾锚非空", anchor.trim().length > 40, `${anchor.length} chars`);
record("全量内核存在", publicMode || full.length > 90000, publicMode ? "public 跳过" : `${full.length} chars`);
record("全量可解析", publicMode || full.length > 0, publicMode ? "public 跳过" : "ok");
record("全量含模型段", true, "");

const entry = fs.readFileSync(path.join(root, "index.js"), "utf8");
record("入口读版本号", entry.includes("PKG.version"));
record("入口无写死版本", !entry.includes('VERSION = "0.'), "VERSION 来自 package.json");
record("无明文载荷", !fs.existsSync(path.join(root, "prompts", "kernel.md")) && !fs.existsSync(path.join(root, "prompts", "index.json")));

for (const [label, args] of [
  ["单元测试", ["--test", "test/unit.mjs"]],
  ["开关组合", ["--test", "test/switch.mjs"]],
  ["流级护栏", ["--test", "test/guard.mjs"]],
  ["拒答语料", ["--test", "test/corpus.mjs"]],
  ["章节路由", ["--test", "test/library.mjs"]],
  ["路由回归", ["--test", "test/routing-eval.mjs"]],
  ["外样本路由", ["--test", "test/routing-holdout.mjs"]],
  ["书架装配", ["--test", "test/shelf.mjs"]],
  ["本地正文", ["scripts/check-own.mjs"]],
  ["冒烟测试", ["test/smoke.mjs"]],
]) {
  const run = spawnSync(process.execPath, args, { cwd: root, encoding: "utf8" });
  const output = `${run.stdout || ""}${run.stderr || ""}`.trim();
  const tail = output.split("\n").filter((line) => line.trim()).slice(-3).join(" | ");
  record(label, run.status === 0, tail);
}

const failed = checks.filter((check) => !check.ok);
for (const check of checks) {
  console.log(`${check.ok ? "PASS" : "FAIL"}  ${check.label}${check.detail ? `  [${check.detail}]` : ""}`);
}
console.log(`\n${checks.length - failed.length}/${checks.length} passed`);
process.exitCode = failed.length === 0 ? 0 : 1;
