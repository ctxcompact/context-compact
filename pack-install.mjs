import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";

const MAGIC = Buffer.from("CTPK1\n", "utf8");
const FORMAT = "ctpack/1";
const PLUGIN_ID = "context-compact";
const PLUGIN_DIR = "context-compact";

function optionValue(argv, name, fallback) {
  const index = argv.indexOf(name);
  return index >= 0 && index + 1 < argv.length ? argv[index + 1] : fallback;
}

function hasFlag(argv, name) {
  return argv.includes(name);
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function digestOf(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function profilePath(argv) {
  const given = optionValue(argv, "--profile", "");
  if (given) return path.resolve(given);
  const home = process.env.USERPROFILE ?? process.env.HOME ?? ".";
  return path.join(home, ".dsh", "profiles", "desktop");
}

function pluginPath(argv) {
  return path.join(profilePath(argv), "node_modules", PLUGIN_DIR);
}

function readPackFile(file) {
  const buffer = fs.readFileSync(file);
  if (buffer.length < MAGIC.length || !buffer.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error("不是内容包文件（缺 CTPK1 标记）");
  }
  const newlineIndex = buffer.indexOf(0x0a, MAGIC.length);
  if (newlineIndex < 0) throw new Error("内容包头部不完整");
  const headerText = buffer.subarray(MAGIC.length, newlineIndex).toString("utf8");
  let header;
  try {
    header = JSON.parse(headerText);
  } catch {
    throw new Error("内容包头部不是 JSON");
  }
  if (header.format !== FORMAT) throw new Error(`内容包格式不支持：${header.format}`);
  let body;
  try {
    body = JSON.parse(zlib.gunzipSync(buffer.subarray(newlineIndex + 1)).toString("utf8"));
  } catch {
    throw new Error("内容包正文解压失败");
  }
  if (!body || typeof body.payload !== "object" || body.payload === null) throw new Error("内容包正文缺 payload");
  return { header, body, digest: digestOf(buffer) };
}

function safeRelative(relative) {
  if (typeof relative !== "string" || !relative) return false;
  if (path.isAbsolute(relative)) return false;
  if (!relative.startsWith("prompts/")) return false;
  if (relative.split("/").some((segment) => segment === ".." || segment === "")) return false;
  return true;
}

function materialize(header, body) {
  const entries = [];
  const problems = [];
  for (const record of header.entries) {
    const encoded = body.payload[record.path];
    if (typeof encoded !== "string") {
      problems.push(`${record.path} 缺内容`);
      continue;
    }
    if (!safeRelative(record.path)) {
      problems.push(`${record.path} 路径越界`);
      continue;
    }
    const buffer = Buffer.from(encoded, "base64");
    const actual = digestOf(buffer);
    if (actual !== record.sha256) {
      problems.push(`${record.path} 校验和不符`);
      continue;
    }
    entries.push({ relative: record.path, buffer });
  }
  return { entries, problems };
}

function assetText(buffer) {
  if (buffer.length > 3 && buffer[0] === 0x1f && buffer[1] === 0x8b) {
    try {
      return zlib.gunzipSync(buffer).toString("utf8");
    } catch {
      return "";
    }
  }
  return "";
}

function readManifest(plugin) {
  const file = path.join(plugin, "MANIFEST.json");
  if (!fs.existsSync(file)) return {};
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return {};
  }
}

function manifestUpdate(plugin, header, entries, previousManifest) {
  const file = path.join(plugin, "MANIFEST.json");
  const manifest = { ...previousManifest };
  manifest.sha256 = manifest.sha256 && typeof manifest.sha256 === "object" ? { ...manifest.sha256 } : {};
  for (const entry of entries) manifest.sha256[entry.relative] = digestOf(entry.buffer);
  manifest.edition = header.edition;
  manifest.version = header.version;
  manifest.appliedPack = { edition: header.edition, version: header.version, appliedAt: header.createdAt };
  const kernel = entries.find((entry) => entry.relative === "prompts/kernel.bin");
  if (kernel) {
    const text = assetText(kernel.buffer);
    if (text) manifest.kernelChars = text.length;
  }
  const indexEntry = entries.find((entry) => entry.relative === "prompts/index.bin");
  if (indexEntry) {
    const text = assetText(indexEntry.buffer);
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) manifest.indexEntries = parsed.length;
    } catch {
      manifest.indexEntries = undefined;
    }
  }
  const chapterCount = entries.filter((entry) => entry.relative.startsWith("prompts/chapters/")).length;
  if (chapterCount > 0) manifest.chapters = chapterCount;
  const ruleCount = entries.filter((entry) => entry.relative.startsWith("prompts/rules/")).length;
  if (ruleCount > 0) manifest.rules = ruleCount;
  fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
}

function writeApplied(plugin, header, digest) {
  const directory = path.join(plugin, "packs");
  fs.mkdirSync(directory, { recursive: true });
  const record = {
    edition: header.edition,
    version: header.version,
    builtAt: header.createdAt,
    appliedAt: new Date().toISOString(),
    packSha256: digest,
    entries: header.entries.map((entry) => entry.path),
  };
  fs.writeFileSync(path.join(directory, "applied.json"), `${JSON.stringify(record, null, 2)}\n`, "utf8");
  return record;
}

function backupPrompts(plugin) {
  const prompts = path.join(plugin, "prompts");
  if (!fs.existsSync(prompts)) return null;
  const backupStamp = stamp();
  const backup = path.join(plugin, `prompts.pre-${backupStamp}`);
  fs.renameSync(prompts, backup);
  const manifest = path.join(plugin, "MANIFEST.json");
  const manifestBackup = path.join(plugin, `MANIFEST.pre-${backupStamp}.json`);
  if (fs.existsSync(manifest)) fs.renameSync(manifest, manifestBackup);
  return { backup, manifestBackup };
}

function applyPack(plugin, header, entries, dry, packDigest) {
  const totalBytes = entries.reduce((sum, entry) => sum + entry.buffer.length, 0);
  console.log(`内容包：${header.edition} ${header.version}，${entries.length} 个文件，${totalBytes} 字节`);
  if (dry) {
    for (const entry of entries) console.log(`  将写入 ${entry.relative}  ${entry.buffer.length} 字节`);
    console.log(`将写入 ${plugin}`);
    return 0;
  }
  const previousManifest = readManifest(plugin);
  const saved = backupPrompts(plugin);
  if (saved) console.log(`旧内容已改名保留：${path.basename(saved.backup)}`);
  const prompts = path.join(plugin, "prompts");
  try {
    fs.mkdirSync(prompts, { recursive: true });
    for (const entry of entries) {
      const file = path.join(plugin, entry.relative);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, entry.buffer);
    }
  } catch (error) {
    fs.rmSync(prompts, { recursive: true, force: true });
    if (saved && fs.existsSync(saved.backup)) fs.renameSync(saved.backup, prompts);
    if (saved && fs.existsSync(saved.manifestBackup)) fs.renameSync(saved.manifestBackup, path.join(plugin, "MANIFEST.json"));
    console.error(`写入失败，已回滚：${error.message}`);
    return 5;
  }
  manifestUpdate(plugin, header, entries, previousManifest);
  writeApplied(plugin, header, packDigest);
  console.log("内容包已应用");
  console.log(`自检：node ${path.join(plugin, "pack-verify.mjs")}`);
  console.log("重启 DSH 生效");
  return 0;
}

function rollback(argv) {
  const plugin = pluginPath(argv);
  if (!fs.existsSync(plugin)) {
    console.error(`插件未安装：${plugin}`);
    return 2;
  }
  const backups = fs
    .readdirSync(plugin)
    .filter((name) => /^prompts\.pre-/.test(name))
    .sort();
  if (backups.length === 0) {
    console.error("没有可回滚的备份");
    return 2;
  }
  const newest = path.join(plugin, backups[backups.length - 1]);
  const prompts = path.join(plugin, "prompts");
  if (hasFlag(argv, "--dry")) {
    console.log(`将用 ${backups[backups.length - 1]} 覆盖 ${path.join(plugin, "prompts")}`);
    return 0;
  }
  if (fs.existsSync(prompts)) fs.rmSync(prompts, { recursive: true, force: true });
  fs.renameSync(newest, prompts);
  const backupStamp = backups[backups.length - 1].replace(/^prompts\.pre-/, "");
  const manifestBackup = path.join(plugin, `MANIFEST.pre-${backupStamp}.json`);
  if (fs.existsSync(manifestBackup)) fs.renameSync(manifestBackup, path.join(plugin, "MANIFEST.json"));
  console.log(`已回滚到 ${backups[backups.length - 1]}`);
  console.log("重启 DSH 生效");
  return 0;
}

const argv = process.argv.slice(2);

if (hasFlag(argv, "--help") || hasFlag(argv, "-h")) {
  console.log("用法：");
  console.log("  node pack-install.mjs --pack <文件.ctpack> [--profile <DSH profile 目录>] [--dry]");
  console.log("  node pack-install.mjs --rollback [--profile <同上>] [--dry]");
  console.log("  --pack      内容包文件，必填（--rollback 时不用）");
  console.log("  --profile   DSH profile 目录，默认 %USERPROFILE%\\.dsh\\profiles\\desktop");
  console.log("  --dry       只打印将写入的文件，不改磁盘");
  console.log("  --rollback  恢复最近一次安装前的 prompts 目录");
  process.exit(0);
}

if (hasFlag(argv, "--rollback")) {
  process.exit(rollback(argv));
}

const packArg = optionValue(argv, "--pack", "");
if (!packArg) {
  console.error("缺 --pack <文件.ctpack>");
  console.error("加 --help 看用法。");
  process.exit(2);
}
const packFile = path.resolve(packArg);
if (!fs.existsSync(packFile)) {
  console.error(`内容包不存在：${packFile}`);
  process.exit(2);
}

const plugin = pluginPath(argv);
if (!fs.existsSync(plugin)) {
  console.error(`插件未安装：${plugin}`);
  console.error(`先装 ${PLUGIN_ID}，或用 --profile 指定正确的 profile 目录。`);
  process.exit(2);
}

let loaded;
try {
  loaded = readPackFile(packFile);
} catch (error) {
  console.error(`读内容包失败：${error.message}`);
  process.exit(3);
}

const { entries, problems } = materialize(loaded.header, loaded.body);
if (problems.length > 0) {
  console.error(`内容包校验失败，${problems.length} 项：`);
  for (const problem of problems.slice(0, 5)) console.error(`  ${problem}`);
  process.exit(3);
}

console.log(`包 sha256 ${loaded.digest}`);
process.exit(applyPack(plugin, loaded.header, entries, hasFlag(argv, "--dry"), loaded.digest));
