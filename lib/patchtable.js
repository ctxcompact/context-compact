import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const PATCH_FORMAT = "hostpatch/1";

export function digestOf(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export function loadTable(file) {
  const table = JSON.parse(fs.readFileSync(file, "utf8"));
  if (table.format !== PATCH_FORMAT) throw new Error(`补丁表格式不对：${table.format}`);
  if (!Array.isArray(table.entries)) throw new Error("补丁表缺 entries");
  return table;
}

export function versionMatches(prefix, version) {
  if (!prefix) return true;
  return String(version ?? "").startsWith(prefix);
}

export function selectPatch(table, context = {}) {
  const version = String(context.version ?? "");
  const target = String(context.target ?? "");
  const digest = String(context.sha256 ?? "");
  const candidates = table.entries
    .filter((entry) => versionMatches(entry.match?.versionPrefix, version))
    .sort((left, right) => String(right.match?.versionPrefix ?? "").length - String(left.match?.versionPrefix ?? "").length);
  const exact = candidates.find((entry) => entry.match?.sha256 && entry.match.sha256 === digest);
  if (exact) return { patch: exact, reason: "sha256" };
  const byTarget = candidates.find((entry) => entry.target && target.endsWith(entry.target.replace("<profile>", "")));
  if (byTarget) return { patch: byTarget, reason: "target" };
  const prefixOnly = candidates.find((entry) => entry.match?.versionPrefix);
  if (prefixOnly) return { patch: prefixOnly, reason: "version" };
  return { patch: null, reason: "no-match", tried: candidates.length };
}

export function applySelected(file, table, context = {}) {
  const target = path.resolve(file);
  if (!fs.existsSync(target)) return { ok: false, reason: "missing", file: target };
  const original = fs.readFileSync(target);
  const picked = selectPatch(table, { ...context, target, sha256: digestOf(original) });
  if (!picked.patch) return { ok: false, reason: picked.reason, tried: picked.tried, file: target };
  const patch = picked.patch;
  if (original.includes(patch.marker ?? `# >>> ${patch.id}`)) {
    return { ok: false, reason: "already-patched", patch: patch.id, file: target };
  }
  const backup = `${target}.${patch.id}.${Date.now()}.bak`;
  fs.writeFileSync(backup, original);
  const begin = patch.marker ?? `# >>> ${patch.id}`;
  const end = patch.markerEnd ?? `# <<< ${patch.id}`;
  fs.writeFileSync(target, `${original.toString("utf8").replace(/\s*$/, "")}\n\n${begin}\n${patch.block.trim()}\n${end}\n`);
  return {
    ok: true,
    patch: patch.id,
    reason: picked.reason,
    file: target,
    backup,
    beforeSha256: digestOf(original),
    afterSha256: digestOf(fs.readFileSync(target)),
  };
}

export function verifyApplied(file, patch) {
  const target = path.resolve(file);
  if (!fs.existsSync(target)) return { ok: false, reason: "missing" };
  const text = fs.readFileSync(target, "utf8");
  const begin = patch.marker ?? `# >>> ${patch.id}`;
  const end = patch.markerEnd ?? `# <<< ${patch.id}`;
  return { ok: text.includes(begin) && text.includes(end) && text.includes(patch.block.trim()), patch: patch.id };
}

export function rollbackApplied(file, backup, expectedSha256) {
  const target = path.resolve(file);
  const source = path.resolve(backup);
  if (!fs.existsSync(source)) return { ok: false, reason: "missing-backup" };
  const original = fs.readFileSync(source);
  if (expectedSha256 && digestOf(original) !== expectedSha256) return { ok: false, reason: "sha256-mismatch" };
  fs.writeFileSync(target, original);
  return { ok: digestOf(fs.readFileSync(target)) === digestOf(original), restoredSha256: digestOf(original) };
}
