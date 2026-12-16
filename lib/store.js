import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { readAssetSafe } from "./assets.js";

const ENTRY_FIELDS = ["id", "kind", "title", "chars", "keywords", "file", "sha256", "source", "updatedAt"];

export function storePath(root) {
  return path.join(root, "state", "assets.json");
}

export function emptyStore() {
  return { version: 1, updatedAt: new Date().toISOString(), entries: [] };
}

export function loadStore(root) {
  try {
    const raw = fs.readFileSync(storePath(root), "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.entries)) return emptyStore();
    return { version: 1, updatedAt: parsed.updatedAt ?? "", entries: parsed.entries };
  } catch {
    return emptyStore();
  }
}

export function saveStore(root, store) {
  const file = storePath(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const next = { version: 1, updatedAt: new Date().toISOString(), entries: [...store.entries].sort((a, b) => a.id.localeCompare(b.id)) };
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  fs.renameSync(temp, file);
  return next;
}

export function hashText(text) {
  return crypto.createHash("sha256").update(text).digest("hex").slice(0, 16);
}

function normalizeEntry(entry) {
  const out = {};
  for (const field of ENTRY_FIELDS) if (entry[field] !== undefined) out[field] = entry[field];
  if (Array.isArray(out.keywords)) out.keywords = [...new Set(out.keywords.map(String))];
  if (typeof out.chars === "number") out.chars = Math.max(0, Math.floor(out.chars));
  return out;
}

export function listAssets(store, filter = {}) {
  const kind = filter.kind ? String(filter.kind) : "";
  const keyword = filter.keyword ? String(filter.keyword).toLowerCase() : "";
  return store.entries.filter((entry) => {
    if (kind && entry.kind !== kind) return false;
    if (!keyword) return true;
    const haystack = `${entry.id} ${entry.title ?? ""} ${(entry.keywords ?? []).join(" ")}`.toLowerCase();
    return haystack.includes(keyword);
  });
}

export function getAsset(store, id) {
  return store.entries.find((entry) => entry.id === id) ?? null;
}

export function upsertAsset(store, entry) {
  if (!entry || !entry.id) throw new Error("缺 id");
  const next = normalizeEntry({ updatedAt: new Date().toISOString(), ...entry });
  const index = store.entries.findIndex((item) => item.id === next.id);
  if (index >= 0) store.entries[index] = { ...store.entries[index], ...next };
  else store.entries.push(next);
  return next;
}

export function removeAsset(store, id) {
  const before = store.entries.length;
  store.entries = store.entries.filter((entry) => entry.id !== id);
  return before - store.entries.length;
}

export function storeStats(store) {
  const byKind = {};
  let chars = 0;
  for (const entry of store.entries) {
    byKind[entry.kind] = (byKind[entry.kind] ?? 0) + 1;
    chars += Number(entry.chars) || 0;
  }
  return { total: store.entries.length, byKind, chars, updatedAt: store.updatedAt };
}

export function searchAssets(store, text) {
  const needle = String(text ?? "").toLowerCase().trim();
  if (!needle) return [];
  return store.entries
    .map((entry) => {
      const body = entry.file ? readAssetSafe(entry.file.startsWith("prompts") ? path.join(process.cwd(), entry.file) : entry.file) : "";
      const haystack = `${entry.id} ${entry.title ?? ""} ${(entry.keywords ?? []).join(" ")} ${body}`.toLowerCase();
      const at = haystack.indexOf(needle);
      return at < 0 ? null : { entry, at };
    })
    .filter(Boolean);
}

export function importFromPrompts(root) {
  const prompts = path.join(root, "prompts");
  const index = JSON.parse(readAssetSafe(path.join(prompts, "index.bin")) || "[]");
  const store = loadStore(root);
  const before = new Set(store.entries.map((entry) => entry.id));
  let added = 0;
  let updated = 0;
  const record = (entry, text) => {
    upsertAsset(store, { ...entry, chars: entry.chars ?? [...text].length, sha256: hashText(text), updatedAt: new Date().toISOString(), source: "prompts" });
    if (before.has(entry.id)) updated += 1;
    else added += 1;
  };
  for (const item of index) {
    const text = readAssetSafe(path.join(prompts, item.file));
    if (!text) continue;
    record({ id: item.id, kind: item.kind ?? "chapter", title: item.title, keywords: item.keywords ?? [], file: path.join("prompts", item.file), chars: item.chars }, text);
  }
  for (const [id, file] of [["kernel", "kernel.bin"], ["anchor", "anchor.bin"], ["catalog", "catalog.bin"]]) {
    const text = readAssetSafe(path.join(prompts, file));
    if (!text) continue;
    record({ id, kind: id, title: id, keywords: [], file: path.join("prompts", file) }, text);
  }
  const saved = saveStore(root, store);
  return { added, updated, total: saved.entries.length };
}

export function exportStore(store) {
  return JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), entries: store.entries }, null, 2);
}

export function importStore(store, text) {
  const parsed = JSON.parse(text);
  const incoming = Array.isArray(parsed) ? parsed : parsed.entries;
  if (!Array.isArray(incoming)) throw new Error("导入内容不是数组");
  let count = 0;
  for (const entry of incoming) {
    upsertAsset(store, entry);
    count += 1;
  }
  return count;
}
