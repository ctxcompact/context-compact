import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { isSealed, unsealBuffer, loadKey, sealBuffer, deriveKey } from "./seal.js";

export const ASSET = {
  kernel: "prompts/kernel.bin",
  full: "prompts/full.bin",
  anchor: "prompts/anchor.bin",
  extra: "prompts/extra.bin",
  index: "prompts/index.bin",
  catalog: "prompts/catalog.bin",
  chapters: "prompts/chapters",
  rules: "prompts/rules",
};

const failures = [];

export function assetFailures() {
  return [...failures];
}

export function noteAssetFailure(file, error) {
  failures.unshift({ at: new Date().toISOString(), file, error: String(error?.message ?? error) });
  if (failures.length > 20) failures.length = 20;
}

export function readAsset(file) {
  const buffer = fs.readFileSync(file);
  if (isSealed(buffer)) {
    const candidates = [loadKey(), deriveKey()];
    let lastError = null;
    for (const key of candidates) {
      if (!key) continue;
      try {
        return unsealBuffer(buffer, key).toString("utf8");
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError ?? new Error("资产封装，密钥不匹配");
  }
  if (file.endsWith(".bin")) return zlib.gunzipSync(buffer).toString("utf8");
  return buffer.toString("utf8");
}

export function readAssetSafe(file) {
  try {
    return readAsset(file);
  } catch (error) {
    noteAssetFailure(file, error);
    return "";
  }
}

export function sealOnWrite() {
  return process.env.CTX_SEAL === "1";
}

export function writeAsset(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const key = sealOnWrite() ? loadKey() : null;
  if (key) {
    fs.writeFileSync(file, sealBuffer(Buffer.from(text, "utf8"), key));
    return;
  }
  fs.writeFileSync(file, zlib.gzipSync(Buffer.from(text, "utf8"), { level: 9 }));
}

export function assetPath(root, relative) {
  return path.join(root, relative);
}
