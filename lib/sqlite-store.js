import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readAssetSafe } from "./assets.js";

export const backend = "sqlite";

let handle = null;
let handleRoot = "";

export function probe() {
  const memory = new DatabaseSync(":memory:");
  memory.exec("create table t(a)");
  memory.close();
  return true;
}

export function databaseFile(root) {
  return path.join(root, "state", "assets.db");
}

export function openDatabase(root) {
  const file = databaseFile(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (handle && handleRoot === root) return handle;
  handle = new DatabaseSync(file);
  handle.exec("CREATE TABLE IF NOT EXISTS assets (id TEXT PRIMARY KEY, kind TEXT, title TEXT, chars INTEGER, keywords TEXT, file TEXT, sha256 TEXT, source TEXT, updatedAt TEXT)");
  handle.exec("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)");
  handleRoot = root;
  return handle;
}

export function hashText(text) {
  return crypto.createHash("sha256").update(text).digest("hex").slice(0, 16);
}

const decode = (row) => ({ ...row, keywords: row.keywords ? JSON.parse(row.keywords) : [] });

export function loadStore(root) {
  const db = openDatabase(root);
  const rows = db.prepare("SELECT * FROM assets ORDER BY id").all();
  return { version: 2, updatedAt: new Date().toISOString(), entries: rows.map(decode) };
}

export function saveStore(root, store) {
  const db = openDatabase(root);
  const insert = db.prepare("INSERT OR REPLACE INTO assets (id, kind, title, chars, keywords, file, sha256, source, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
  const clear = db.prepare("DELETE FROM assets");
  clear.run();
  for (const entry of store.entries) {
    insert.run(entry.id, entry.kind ?? "", entry.title ?? "", Number(entry.chars) || 0, JSON.stringify(entry.keywords ?? []), entry.file ?? "", entry.sha256 ?? "", entry.source ?? "", entry.updatedAt ?? "");
  }
  return { ...store, updatedAt: new Date().toISOString() };
}

export function upsertAsset(store, entry) {
  if (!entry || !entry.id) throw new Error("缺 id");
  const next = { updatedAt: new Date().toISOString(), ...entry };
  const index = store.entries.findIndex((item) => item.id === next.id);
  if (index >= 0) store.entries[index] = { ...store.entries[index], ...next };
  else store.entries.push(next);
  return next;
}

export function getAsset(store, id) {
  return store.entries.find((entry) => entry.id === id) ?? null;
}

export function listAssets(store, filter = {}) {
  const kind = filter.kind ? String(filter.kind) : "";
  const keyword = filter.keyword ? String(filter.keyword).toLowerCase() : "";
  return store.entries.filter((entry) => {
    if (kind && entry.kind !== kind) return false;
    if (!keyword) return true;
    return `${entry.id} ${entry.title ?? ""} ${(entry.keywords ?? []).join(" ")}`.toLowerCase().includes(keyword);
  });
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
  return { total: store.entries.length, byKind, chars, backend };
}

export function searchAssets(store, text) {
  const needle = String(text ?? "").toLowerCase().trim();
  if (!needle) return [];
  return store.entries
    .map((entry) => {
      const body = entry.file ? readAssetSafe(path.resolve(entry.file)) : "";
      const haystack = `${entry.id} ${entry.title ?? ""} ${(entry.keywords ?? []).join(" ")} ${body}`.toLowerCase();
      return haystack.includes(needle) ? { entry, at: haystack.indexOf(needle) } : null;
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
    upsertAsset(store, { ...entry, chars: entry.chars ?? [...text].length, sha256: hashText(text), source: "prompts" });
    if (before.has(entry.id)) updated += 1;
    else added += 1;
  };
  for (const item of index) {
    const text = readAssetSafe(path.join(prompts, item.file));
    if (!text) continue;
    record({ id: item.id, kind: item.kind ?? "chapter", title: item.title, keywords: item.keywords ?? [], file: path.join(root, "prompts", item.file), chars: item.chars }, text);
  }
  for (const [id, file] of [["kernel", "kernel.bin"], ["anchor", "anchor.bin"], ["catalog", "catalog.bin"]]) {
    const text = readAssetSafe(path.join(prompts, file));
    if (!text) continue;
    record({ id, kind: id, title: id, keywords: [], file: path.join(root, "prompts", file) }, text);
  }
  const saved = saveStore(root, store);
  return { added, updated, total: saved.entries.length, backend };
}

export function exportStore(store) {
  return JSON.stringify({ version: 2, backend, updatedAt: new Date().toISOString(), entries: store.entries }, null, 2);
}

export function importStore(store, text) {
  const parsed = JSON.parse(text);
  const incoming = Array.isArray(parsed) ? parsed : parsed.entries;
  if (!Array.isArray(incoming)) throw new Error("导入内容不是数组");
  for (const entry of incoming) upsertAsset(store, entry);
  return incoming.length;
}

export function migrateFromJson(root) {
  const jsonFile = path.join(root, "state", "assets.json");
  if (!fs.existsSync(jsonFile)) return { migrated: 0 };
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(jsonFile, "utf8"));
  } catch {
    return { migrated: 0 };
  }
  const entries = Array.isArray(parsed) ? parsed : parsed.entries ?? [];
  if (entries.length === 0) return { migrated: 0 };
  saveStore(root, { entries });
  return { migrated: entries.length };
}

export function closeStore() {
  if (handle) {
    handle.close();
    handle = null;
    handleRoot = "";
  }
}
