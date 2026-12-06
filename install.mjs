import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const packRoot = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const uninstall = args.includes("--uninstall");
const force = args.includes("--force");
const purge = args.includes("--purge");
const confirmPurge = args.includes("--yes");
const purgeBackups = args.includes("--purge-backups");
const profileArg = args.indexOf("--profile");
const profile = profileArg >= 0 ? args[profileArg + 1] : path.join(process.env.USERPROFILE ?? process.env.HOME ?? ".", ".dsh", "profiles", "desktop");
const target = path.join(profile, "node_modules", "context-compact");
const patchFile = path.join(profile, "cordis.patch.yml");

function backup(file) {
  if (!fs.existsSync(file)) return "";
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = `${file}.bak-${stamp}`;
  fs.copyFileSync(file, backupPath);
  return backupPath;
}

function assertProfile() {
  if (!fs.existsSync(profile)) {
    console.error(`profile 不存在：${profile}`);
    process.exit(2);
  }
  if (!fs.existsSync(patchFile)) {
    console.error(`不是 DSH profile（缺 cordis.patch.yml）：${profile}`);
    process.exit(2);
  }
}

function indentOf(line) {
  return line.match(/^\s*/)[0].length;
}

function stripPluginBlock(text) {
  const lines = text.split("\n");
  const idIndex = lines.findIndex((line) => line.includes("id: context-compact"));
  if (idIndex < 0) return { text, removed: false };
  let insertIndex = idIndex;
  while (insertIndex > 0 && lines[insertIndex].trim() !== "- insert:") insertIndex -= 1;
  const idIndent = indentOf(lines[idIndex]);
  let end = idIndex + 1;
  while (end < lines.length) {
    const line = lines[end];
    if (line.trim() === "" || indentOf(line) > idIndent) {
      end += 1;
      continue;
    }
    break;
  }
  const kept = [...lines.slice(0, idIndex), ...lines.slice(end)];
  if (kept[insertIndex] && kept[insertIndex].trim() === "- insert:") {
    const hasChild = kept.slice(insertIndex + 1).some((line) => line.trim() !== "" && indentOf(line) > indentOf(kept[insertIndex]));
    if (!hasChild) {
      let start = insertIndex;
      while (start > 0 && kept[start - 1].trim().startsWith("#")) start -= 1;
      kept.splice(start, insertIndex - start + 1);
    }
  }
  return { text: kept.join("\n"), removed: true };
}

if (uninstall) {
  assertProfile();
  if (fs.existsSync(target)) {
    if (dry) console.log(`将删除 ${target}`);
    else {
      const removed = `${target}.removed-${new Date().toISOString().replace(/[:.]/g, "-")}`;
      fs.renameSync(target, removed);
      console.log(`已把插件目录改名为 ${path.basename(removed)}（未删除，确认后可手动删）`);
    }
  }
  const result = stripPluginBlock(fs.readFileSync(patchFile, "utf8"));
  if (result.removed) {
    if (dry) console.log("将从 cordis.patch.yml 移除本插件段");
    else {
      backup(patchFile);
      fs.writeFileSync(patchFile, result.text, "utf8");
      console.log("已从 cordis.patch.yml 移除本插件段");
    }
  }
  const leftovers = [];
  if (purge) {
    const candidates = fs.readdirSync(path.dirname(target)).filter((item) => /^context-compact\.(bak|removed)-/.test(item));
    const backupDir = path.join(profile, "..", "..", "backups", "context-compact");
    if (purgeBackups && fs.existsSync(backupDir)) candidates.push(backupDir);
    if (candidates.length === 0) {
      console.log("没有可清理的残留");
    } else if (!confirmPurge) {
      console.log("将删除以下目录（加 --yes 确认）：");
      for (const item of candidates) console.log(`  ${item.startsWith(path.sep) ? item : path.join(path.dirname(target), item)}`);
      console.log("未删除，加 --purge --yes 执行。");
    } else {
      for (const item of candidates) {
        const full = item.startsWith(path.sep) ? item : path.join(path.dirname(target), item);
        fs.rmSync(full, { recursive: true, force: true });
        leftovers.push(path.basename(full));
      }
    }
  }
  console.log(leftovers.length ? `已清理：${leftovers.join("、")}` : "未清理残留（加 --purge 清理 .bak-/.removed-，加 --purge-backups 清备份目录）");
  console.log("卸载完成，重启 DSH 生效");
  process.exit(0);
}

assertProfile();

const patchText = fs.readFileSync(patchFile, "utf8").trim();
if (patchText && !patchText.includes("- insert:")) {
  console.error(`${patchFile} 看起来不是 DSH 补丁文件（没有 - insert: 段）`);
  console.error("确认路径无误后，手动检查该文件再执行。");
  process.exit(2);
}

if (dry) {
  console.log(`将复制 ${packRoot} → ${target}`);
  console.log(`将检查 ${patchFile}`);
  console.log(`目标已存在：${fs.existsSync(target) ? "是（需 --force，旧目录改名为 .bak-<时间戳> 保留）" : "否"}`);
  console.log("卸载残留：加 --purge 清 .bak-/.removed-，再加 --purge-backups 清备份目录");
  let writable = "不可写";
  try {
    fs.accessSync(profile, fs.constants.W_OK);
    writable = "可写";
  } catch {
    writable = "不可写";
  }
  console.log(`目标目录写入：${writable}`);
  process.exit(writable === "可写" ? 0 : 2);
}

if (fs.existsSync(target) && !force) {
  console.error(`目标已存在：${target}`);
  console.error("加 --force 覆盖，或先 node install.mjs --uninstall --profile <同上>。");
  process.exit(2);
}

if (fs.existsSync(target)) {
  const kept = `${target}.bak-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  fs.renameSync(target, kept);
  console.log(`旧目录已改名保留：${path.basename(kept)}`);
}
fs.mkdirSync(target, { recursive: true });
for (const item of fs.readdirSync(packRoot, { withFileTypes: true })) {
  if (item.name === "node_modules") continue;
  fs.cpSync(path.join(packRoot, item.name), path.join(target, item.name), { recursive: true, force: true });
}
console.log(`已复制到 ${target}`);

const text = fs.readFileSync(patchFile, "utf8");
if (text.includes("id: context-compact")) {
  console.log("cordis.patch.yml 已有本插件段，未改动");
} else {
  const backupPath = backup(patchFile);
  const block = fs.readFileSync(path.join(packRoot, "cordis.patch.yml"), "utf8").trimEnd();
  fs.writeFileSync(patchFile, `${text.trimEnd()}\n\n${block}\n`, "utf8");
  console.log(`已追加配置段，备份 ${path.basename(backupPath)}`);
}

let mismatch = [];
try {
  const manifest = JSON.parse(fs.readFileSync(path.join(target, "MANIFEST.json"), "utf8"));
  for (const [relative, digest] of Object.entries(manifest.sha256 ?? {})) {
    const actual = crypto.createHash("sha256").update(fs.readFileSync(path.join(target, relative))).digest("hex");
    if (actual !== digest) mismatch.push(relative);
  }
} catch (error) {
  mismatch = [String(error?.message ?? error)];
}
console.log(mismatch.length === 0 ? "装后校验：文件与清单一致" : `装后校验：${mismatch.length} 个文件不一致（${mismatch.slice(0, 3).join(", ")}）`);

console.log("重启 DSH 后生效；/ctx 查看状态。");
