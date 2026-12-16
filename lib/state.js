import fs from "node:fs";
import path from "node:path";

const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");

export function backupRoot(pluginRoot) {
  return path.join(pluginRoot, "state", "backups");
}

export function takeSnapshot(pluginRoot, label = "") {
  const source = path.join(pluginRoot, "prompts");
  if (!fs.existsSync(source)) return { ok: false, reason: "没有 prompts 目录" };
  const target = path.join(backupRoot(pluginRoot), `${stamp()}${label ? `-${label}` : ""}`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(source, target, { recursive: true });
  return { ok: true, at: new Date().toISOString(), name: path.basename(target), dir: target };
}

export function listSnapshots(pluginRoot) {
  const root = backupRoot(pluginRoot);
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

export function restoreSnapshot(pluginRoot, name = "") {
  const names = listSnapshots(pluginRoot);
  if (names.length === 0) return { ok: false, reason: "没有可用备份" };
  const pick = names.includes(name) ? name : names[names.length - 1];
  const from = path.join(backupRoot(pluginRoot), pick);
  const to = path.join(pluginRoot, "prompts");
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true });
  return { ok: true, from: pick, restored: true };
}

export function snapshotSummary(pluginRoot) {
  const names = listSnapshots(pluginRoot);
  return { count: names.length, latest: names[names.length - 1] ?? "" };
}
