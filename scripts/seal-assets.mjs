import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { loadKey, makeKey, saveKey, isSealed, sealBuffer, unsealBuffer, keyPath, deriveKey } from "../lib/seal.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const prompts = path.join(root, "prompts");
const action = process.argv[2] ?? "status";

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(file));
    else if (entry.name.endsWith(".bin")) out.push(file);
  }
  return out;
}

function ensureKey() {
  const existing = loadKey();
  if (existing) return existing;
  const key = makeKey();
  const file = saveKey(key);
  console.log(`已生成密钥：${file}`);
  return key;
}

if (action === "keygen") {
  const existing = loadKey();
  if (existing) console.log(`密钥已存在：${keyPath()}`);
  else ensureKey();
  process.exit(0);
}

if (action === "seal") {
  const key = process.argv[3] === "derived" ? deriveKey() : ensureKey();
  let sealed = 0;
  let already = 0;
  for (const file of walk(prompts)) {
    const buffer = fs.readFileSync(file);
    if (isSealed(buffer)) {
      already += 1;
      continue;
    }
    fs.writeFileSync(file, sealBuffer(zlib.gunzipSync(buffer), key));
    sealed += 1;
  }
  console.log(`封装 ${sealed} 个，已封装 ${already} 个`);
  process.exit(0);
}

if (action === "unseal") {
  const candidates = [loadKey(), deriveKey()];
  let opened = 0;
  for (const file of walk(prompts)) {
    const buffer = fs.readFileSync(file);
    if (!isSealed(buffer)) continue;
    for (const key of candidates) {
      if (!key) continue;
      try {
        fs.writeFileSync(file, zlib.gzipSync(unsealBuffer(buffer, key), { level: 9 }));
        opened += 1;
        break;
      } catch {
        continue;
      }
    }
  }
  console.log(`解封装 ${opened} 个`);
  process.exit(0);
}

const files = walk(prompts);
const sealedCount = files.filter((file) => isSealed(fs.readFileSync(file))).length;
console.log(`资源 ${files.length} 个，封装 ${sealedCount} 个，密钥 ${loadKey() ? "在位" : "缺失"}`);
