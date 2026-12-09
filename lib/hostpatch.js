import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const HOST_BLOCK_BEGIN = "# >>> context-compact";
export const HOST_BLOCK_END = "# <<< context-compact";

function digest(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

export function patchId() {
  return `${HOST_BLOCK_BEGIN} ${stamp()}`;
}

export function patchHostFile(file, block) {
  const target = path.resolve(file);
  if (!fs.existsSync(target)) return { ok: false, reason: "missing", file: target };
  const original = fs.readFileSync(target);
  const text = original.toString("utf8");
  if (text.includes(HOST_BLOCK_BEGIN)) return { ok: false, reason: "already-patched", file: target };
  const backup = `${target}.context-compact.${stamp()}.bak`;
  fs.writeFileSync(backup, original);
  const body = [HOST_BLOCK_BEGIN, block.trim(), HOST_BLOCK_END, ""].join("\n");
  fs.writeFileSync(target, `${text.replace(/\s*$/, "")}\n\n${body}`);
  const after = fs.readFileSync(target);
  return {
    ok: true,
    file: target,
    backup,
    beforeSha256: digest(original),
    afterSha256: digest(after),
    backupSha256: digest(fs.readFileSync(backup)),
  };
}

export function rollbackHostFile(file, backup) {
  const target = path.resolve(file);
  const source = path.resolve(backup);
  if (!fs.existsSync(source)) return { ok: false, reason: "missing-backup", file: target };
  const original = fs.readFileSync(source);
  fs.writeFileSync(target, original);
  const after = fs.readFileSync(target);
  return {
    ok: digest(original) === digest(after),
    file: target,
    backup: source,
    restoredSha256: digest(after),
  };
}

export function hostPatchState(file) {
  const target = path.resolve(file);
  if (!fs.existsSync(target)) return { file: target, patched: false, missing: true };
  const text = fs.readFileSync(target, "utf8");
  return { file: target, patched: text.includes(HOST_BLOCK_BEGIN), bytes: text.length };
}

export function profilePatchFile(homeDir = process.env.DSH_HOME || path.join(process.env.USERPROFILE || "", ".dsh"), profile = "desktop") {
  return path.join(homeDir, "profiles", profile, "cordis.patch.yml");
}

export function pluginBlock(entry) {
  const lines = ["- id: " + entry.id, "  name: " + JSON.stringify(entry.name)];
  for (const [key, value] of Object.entries(entry.config || {})) {
    lines.push(`  config:`);
    lines.push(`    ${key}: ${JSON.stringify(value)}`);
    break;
  }
  return lines.join("\n");
}
