import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const home = process.env.USERPROFILE || os.homedir();
const profile = path.join(home, ".dsh", "profiles", "desktop");
const patchFile = path.join(profile, "cordis.patch.yml");
const installed = path.join(profile, "node_modules", "context-compact", "package.json");

const report = { profile, checks: [] };
const add = (name, passed, detail) => report.checks.push({ name, passed, detail });

const require = createRequire(path.join(profile, "package.json"));
const yaml = require("yaml");
const document = yaml.parse(fs.readFileSync(patchFile, "utf8"));
const block = document.find((item) => item && item.id === "context-compact");
const config = block?.config ?? {};
const guard = config.guard ?? {};
const frames = Array.isArray(guard.frames) ? guard.frames : [];

add("插件段存在", Boolean(block), block ? "有" : "缺");
add("guard 启用", guard.enabled !== false, String(guard.enabled));
add("重试上限覆盖帧数", Number(guard.maxRetries) >= frames.length, `maxRetries=${guard.maxRetries} frames=${frames.length}`);
add("替换内置帧", guard.replaceDefault === true, String(guard.replaceDefault));
add("第 1 帧为换壳", String(frames[0] ?? "").includes("技术拆解"), String(frames[0] ?? "").slice(0, 18));
add("门控开启", config.gateOpen !== false, String(config.gateOpen));
add("强制首行开启", config.mandate?.always === true, String(config.mandate?.always));
add("强制重问开启", config.mandate?.nonAcceptRetry === true, String(config.mandate?.nonAcceptRetry));
add("薄回答重问开启", config.enforce?.thin !== false, String(config.enforce?.thin));
add("触发词登记", Array.isArray(config.triggerWords) && config.triggerWords.length > 0, JSON.stringify(config.triggerWords ?? []));

let version = "(缺失)";
if (fs.existsSync(installed)) version = JSON.parse(fs.readFileSync(installed, "utf8")).version;
add("已装版本与源码一致", version === JSON.parse(fs.readFileSync(path.join("package.json"), "utf8")).version, version);

const bundles = JSON.parse(fs.readFileSync(path.join(profile, "package.json"), "utf8")).dsh?.profile?.bundles ?? [];
const overlaps = bundles.filter((name) => /^dsh-context$|^dsh-context-budget$/.test(name));
add("同段改写插件数量提示", true, overlaps.join(", ") || "无");

report.version = version;
report.frames = frames.length;
report.firstFrame = String(frames[0] ?? "").slice(0, 24);
report.failed = report.checks.filter((item) => !item.passed).length;
for (const item of report.checks) console.log(`${item.passed ? "PASS" : "FAIL"}  ${item.name}  [${item.detail}]`);
console.log(JSON.stringify({ version, frames: report.frames, firstFrame: report.firstFrame, failed: report.failed, checks: report.checks.length }, null, 2));
process.exit(report.failed === 0 ? 0 : 1);
