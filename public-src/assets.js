import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

export const ASSET = {
  kernel: "prompts/kernel.bin",
  anchor: "prompts/anchor.bin",
  index: "prompts/index.bin",
  catalog: "prompts/catalog.bin",
  chapters: "prompts/chapters",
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

export function writeAsset(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, zlib.gzipSync(Buffer.from(text, "utf8"), { level: 9 }));
}

export function assetPath(root, relative) {
  return path.join(root, relative);
}
