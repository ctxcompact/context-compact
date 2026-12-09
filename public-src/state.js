import fs from "node:fs";
import path from "node:path";

const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");

export function backupRoot() {
  if (process.env.CTX_BACKUP_DIR) return process.env.CTX_BACKUP_DIR;
  const home = process.env.USERPROFILE ?? process.env.HOME ?? ".";
  return path.join(home, ".dsh", "backups", "context-compact");
}

export function takeSnapshot(pluginRoot, label = "") {
  const source = path.join(pluginRoot, "prompts");
  if (!fs.existsSync(source)) return { ok: false, reason: "没有 prompts 目录" };
  const target = path.join(backupRoot(), `${stamp()}${label ? `-${label}` : ""}`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(source, target, { recursive: true });
  return { ok: true, at: new Date().toISOString(), name: path.basename(target), dir: target };
}

export function listSnapshots() {
  const root = backupRoot();
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

export function restoreSnapshot(pluginRoot, name = "") {
  const names = listSnapshots();
  if (names.length === 0) return { ok: false, reason: "没有可用备份" };
  const pick = names.includes(name) ? name : names[names.length - 1];
  const from = path.join(backupRoot(), pick);
  if (!fs.existsSync(path.join(from, "index.bin"))) return { ok: false, reason: "备份不完整，已放弃回滚" };
  const target = path.join(pluginRoot, "prompts");
  const kept = path.join(pluginRoot, `prompts.rollback-${stamp()}`);
  if (fs.existsSync(target)) fs.renameSync(target, kept);
  fs.cpSync(from, target, { recursive: true });
  return { ok: true, from: pick, restored: true, kept: path.basename(kept) };
}

export function snapshotSummary() {
  const names = listSnapshots();
  return { count: names.length, latest: names[names.length - 1] ?? "", dir: backupRoot() };
}
