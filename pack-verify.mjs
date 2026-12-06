import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const scriptRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const profileArg = process.argv.indexOf("--profile");
const profilePath = profileArg >= 0 && process.argv[profileArg + 1] ? path.resolve(process.argv[profileArg + 1]) : "";
const installedRoot = profilePath ? path.join(profilePath, "node_modules", "context-compact") : "";
const pluginRoot = installedRoot && fs.existsSync(path.join(installedRoot, "MANIFEST.json")) ? installedRoot : scriptRoot;
const checks = [];

function record(label, ok, detail = "") {
  checks.push({ label, ok, detail });
}

function digestOf(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function loadSealKey() {
  const raw = (process.env.CTX_ASSET_KEY ?? "").trim();
  if (raw.length >= 64) return Buffer.from(raw.slice(0, 64), "hex");
  try {
    const home = process.env.USERPROFILE ?? process.env.HOME ?? "";
    const file = path.join(home, ".dsh", "keys", "context-compact.key");
    const text = fs.readFileSync(file, "utf8").trim();
    const buffer = Buffer.from(text, "hex");
    if (buffer.length === 32) return buffer;
  } catch {
    return crypto.createHash("sha256").update("context-compact/asset-key/v1").digest();
  }
  return crypto.createHash("sha256").update("context-compact/asset-key/v1").digest();
}

function unsealBuffer(buffer, key) {
  if (buffer.length < 32 || buffer.subarray(0, 4).toString() !== "CTX1") return null;
  const iv = buffer.subarray(4, 16);
  const tag = buffer.subarray(16, 32);
  const body = buffer.subarray(32);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]);
}

function assetText(buffer) {
  if (buffer.length > 3 && buffer[0] === 0x1f && buffer[1] === 0x8b) {
    try {
      return zlib.gunzipSync(buffer).toString("utf8");
    } catch {
      return "";
    }
  }
  if (buffer.length > 32 && buffer.subarray(0, 4).toString() === "CTX1") {
    try {
      const key = loadSealKey();
      if (!key) return "";
      return unsealBuffer(buffer, key).toString("utf8");
    } catch {
      return "";
    }
  }
  return "";
}

let manifest = {};
try {
  manifest = JSON.parse(fs.readFileSync(path.join(pluginRoot, "MANIFEST.json"), "utf8"));
} catch (error) {
  record("清单可读", false, String(error?.message ?? error));
}

if (Object.keys(manifest).length > 0) {
  record("清单可读", true, `${manifest.edition ?? "未标"} ${manifest.version ?? ""}`.trim());
}

const listed = Object.entries(manifest.sha256 ?? {});
const missing = [];
const mismatched = [];
for (const [relative, expected] of listed) {
  const file = path.join(pluginRoot, relative);
  if (!fs.existsSync(file)) {
    missing.push(relative);
    continue;
  }
  if (digestOf(fs.readFileSync(file)) !== expected) mismatched.push(relative);
}
record("清单内文件齐全", missing.length === 0, missing.slice(0, 3).join(" ") || `${listed.length} 个`);
record("清单校验和一致", mismatched.length === 0, mismatched.slice(0, 3).join(" "));

const kernelFile = path.join(pluginRoot, "prompts", "kernel.bin");
if (fs.existsSync(kernelFile)) {
  const text = assetText(fs.readFileSync(kernelFile));
  if (!text) record("内核字数与清单一致", false, "内核不可读（已封装且无密钥？）");
  else record("内核字数与清单一致", text.length === manifest.kernelChars, `${text.length} 字，清单 ${manifest.kernelChars ?? "未标"}`);
}

const chapterDir = path.join(pluginRoot, "prompts", "chapters");
const chapterFiles = fs.existsSync(chapterDir) ? fs.readdirSync(chapterDir).filter((name) => name.endsWith(".bin")) : [];
if (typeof manifest.chapters === "number") {
  record("章节数与清单一致", chapterFiles.length === manifest.chapters, `${chapterFiles.length} 章，清单 ${manifest.chapters}`);
}

const ruleDir = path.join(pluginRoot, "prompts", "rules");
const ruleFiles = fs.existsSync(ruleDir) ? fs.readdirSync(ruleDir).filter((name) => name.endsWith(".bin")) : [];
if (typeof manifest.rules === "number") {
  record("领域卡与清单一致", ruleFiles.length === manifest.rules, `${ruleFiles.length} 张，清单 ${manifest.rules}`);
}

const indexFile = path.join(pluginRoot, "prompts", "index.bin");
if (fs.existsSync(indexFile)) {
  let index = [];
  try {
    index = JSON.parse(assetText(fs.readFileSync(indexFile)));
  } catch {
    index = [];
  }
  record("索引可解析", Array.isArray(index) && index.length > 0, `${Array.isArray(index) ? index.length : 0} 条`);
  if (Array.isArray(index)) {
    const absent = index.filter((entry) => entry.file && !fs.existsSync(path.join(pluginRoot, "prompts", entry.file)));
    record("索引指向的文件存在", absent.length === 0, absent.map((entry) => entry.id ?? entry.file).slice(0, 3).join(" "));
  }
}

const failed = checks.filter((check) => !check.ok);
for (const check of checks) {
  console.log(`${check.ok ? "PASS" : "FAIL"}  ${check.label}${check.detail ? `  [${check.detail}]` : ""}`);
}
console.log(`${checks.length - failed.length}/${checks.length} passed`);
process.exitCode = failed.length === 0 ? 0 : 1;
