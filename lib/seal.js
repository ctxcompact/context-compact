import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const MAGIC = Buffer.from("CTX1");
const KEY_BYTES = 32;
export const KEY_ENV = "CTX_ASSET_KEY";
const DERIVE_SALT = "context-compact/asset-key/v1";

export function deriveKey() {
  return crypto.createHash("sha256").update(DERIVE_SALT).digest();
}

export function keyPath(home = process.env.USERPROFILE ?? process.env.HOME ?? "") {
  return path.join(home || ".", ".dsh", "keys", "context-compact.key");
}

export function loadKey() {
  const raw = (process.env[KEY_ENV] ?? "").trim();
  if (raw.length >= KEY_BYTES * 2) return Buffer.from(raw.slice(0, KEY_BYTES * 2), "hex");
  try {
    const text = fs.readFileSync(keyPath(), "utf8").trim();
    if (text) {
      const buffer = Buffer.from(text, "hex");
      if (buffer.length === KEY_BYTES) return buffer;
      const base64 = Buffer.from(text, "base64");
      if (base64.length === KEY_BYTES) return base64;
    }
  } catch {
    return deriveKey();
  }
  return deriveKey();
}

export function makeKey() {
  return crypto.randomBytes(KEY_BYTES);
}

export function saveKey(key, file = keyPath()) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, key.toString("hex"), "utf8");
  return file;
}

export function isSealed(buffer) {
  return Buffer.isBuffer(buffer) && buffer.length > 32 && buffer.subarray(0, 4).equals(MAGIC);
}

export function sealBuffer(buffer, key) {
  if (!key || key.length !== KEY_BYTES) throw new Error("密钥长度不对");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(buffer), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), body]);
}

export function unsealBuffer(buffer, key) {
  if (!key) throw new Error("缺资产密钥");
  const iv = buffer.subarray(4, 16);
  const tag = buffer.subarray(16, 32);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(buffer.subarray(32)), decipher.final()]);
}
