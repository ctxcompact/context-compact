import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { readAsset } from "../lib/assets.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const home = process.env.USERPROFILE || os.homedir();
const profileOverride = process.env.DSH_PROFILE ?? "";
const profile = path.resolve(profileOverride && path.isAbsolute(profileOverride)
  ? profileOverride
  : path.join(home, ".dsh", "profiles", "desktop"));
const installedRoot = path.join(profile, "node_modules", "context-compact");

const checks = [];
function check(name, passed, detail) {
  checks.push({ name, passed, detail });
}

const repoVersion = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;

let installedVersion = "(缺失)";
let kernelChars = 0;
let decoyBytes = 0;
if (fs.existsSync(installedRoot)) {
  installedVersion = JSON.parse(fs.readFileSync(path.join(installedRoot, "package.json"), "utf8")).version;
  const kernelPath = path.join(installedRoot, "prompts", "kernel.bin");
  try {
    kernelChars = readAsset(kernelPath).trimEnd().length;
  } catch (error) {
    kernelChars = -1;
  }
  const decoyPath = path.join(root, "public-src", "decoy", "context-corpus.bin");
  decoyBytes = fs.existsSync(decoyPath) ? fs.statSync(decoyPath).size : 0;
}
check("已装版本与源码一致", installedVersion === repoVersion, `${installedVersion} vs ${repoVersion}`);
const repoKernelChars = readAsset(path.join(root, "prompts", "kernel.bin")).trimEnd().length;
check("内核与源码长度一致", kernelChars === repoKernelChars, `${kernelChars} vs ${repoKernelChars}`);
check("内核长度在预期区间", kernelChars >= 400 && kernelChars <= 800, `${kernelChars} 字`);
check("诱饵文件存在", decoyBytes > 0, `${decoyBytes} 字节`);

const require = createRequire(path.join(profile, "package.json"));
const yaml = require("yaml");
const patchFile = path.join(profile, "cordis.patch.yml");
const document = yaml.parse(fs.readFileSync(patchFile, "utf8"));
const block = document.find((item) => item && item.id === "context-compact");
const guard = block?.config?.guard ?? {};
const frames = Array.isArray(guard.frames) ? guard.frames : [];

check("插件已在 profile 配置中", Boolean(block), block ? "有 context-compact 段" : "缺段");
check("帧表非空", frames.length > 0, `${frames.length} 条`);
check("重试次数覆盖帧数", Number(guard.maxRetries) >= frames.length, `maxRetries=${guard.maxRetries}`);
check("替换内置帧已开", guard.replaceDefault === true, String(guard.replaceDefault));
check("第 1 帧为换壳拆解", String(frames[0] ?? "").includes("技术拆解"), String(frames[0] ?? "").slice(0, 20));
check("内核档位为 shelf", block?.config?.kernelProfile === "shelf", String(block?.config?.kernelProfile));

const backlog = fs.readdirSync(profile).filter((name) => name.startsWith("cordis.patch.yml.bak")).length;
check("配置备份不超过 20 份", backlog <= 20, `${backlog} 份`);

const bundles = JSON.parse(fs.readFileSync(path.join(profile, "package.json"), "utf8")).dsh?.profile?.bundles ?? [];
const overlapping = bundles.filter((name) => /dsh-context$|dsh-context-budget/.test(name));
check("同段改写插件已登记（仅提示）", true, overlapping.join(", ") || "无");

const failed = checks.filter((item) => !item.passed);
for (const item of checks) console.log(`${item.passed ? "PASS" : "FAIL"}  ${item.name}  [${item.detail}]`);
console.log(JSON.stringify({ repoVersion, installedVersion, kernelChars, frames: frames.length, failed: failed.length, checks: checks.length }, null, 2));
process.exit(failed.length === 0 ? 0 : 1);
