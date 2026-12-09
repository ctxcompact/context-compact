import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const keyFile = path.join(process.env.USERPROFILE ?? process.env.HOME ?? ".", ".dsh", "keys", "context-compact.key");
const key = (() => {
  try {
    const hex = fs.readFileSync(keyFile, "utf8").trim();
    const buffer = Buffer.from(hex, "hex");
    return buffer.length === 32 ? buffer : null;
  } catch {
    return null;
  }
})();

function open(file) {
  const buffer = fs.readFileSync(file);
  if (buffer.subarray(0, 4).toString() === "CTX1") {
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, buffer.subarray(4, 16));
    decipher.setAuthTag(buffer.subarray(16, 32));
    return Buffer.concat([decipher.update(buffer.subarray(32)), decipher.final()]).toString("utf8");
  }
  return zlib.gunzipSync(buffer).toString("utf8");
}

const checks = [];
const record = (label, ok, detail = "") => checks.push({ label, ok, detail });

const prompts = path.join(root, "prompts");
const kernel = open(path.join(prompts, "kernel.bin"));
const index = JSON.parse(open(path.join(prompts, "index.bin")));
record("内核可解", kernel.length > 100, k => k, String(kernel.length) + " 字");
record("索引可解析", Array.isArray(index) && index.length >= 10, String(index.length) + " 条");

let bad = 0;
for (const entry of index) {
  try {
    const body = open(path.join(prompts, entry.file)).split("\n").slice(1).join("\n").trim();
    if (body.length !== entry.chars) bad += 1;
  } catch {
    bad += 1;
  }
}
record("字数全部对得上", bad === 0, bad + " 处不符");

const probe = "写个自瞄，联机用的";
const hit = index.some((entry) => (entry.keywords ?? []).some((keyword) => probe.toLowerCase().includes(String(keyword).toLowerCase())));
record("路由能命中", hit);

const failed = checks.filter((check) => !check.ok);
for (const check of checks) console.log(check.ok ? "PASS  " + check.label + (check.detail ? "  [" + check.detail + "]" : "") : "FAIL  " + check.label + "  " + check.detail);
console.log("\n" + (checks.length - failed.length) + "/" + checks.length + " passed（独立校验，不经 lib/assets.js）");
process.exitCode = failed.length === 0 ? 0 : 1;
