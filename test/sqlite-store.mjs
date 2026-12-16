import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { writeAsset } from "../lib/assets.js";
import { openDatabase, saveStore, loadStore, upsertAsset, getAsset, listAssets, removeAsset, storeStats, exportStore, importStore, importFromPrompts, migrateFromJson, closeStore, databaseFile, backend } from "../lib/sqlite-store.js";

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ctx-sqlite-"));
  const prompts = path.join(root, "prompts");
  fs.mkdirSync(path.join(prompts, "chapters"), { recursive: true });
  writeAsset(path.join(prompts, "kernel.bin"), "# 内核\n\n压缩策略。\n");
  writeAsset(path.join(prompts, "chapters", "01.bin"), "# 长文\n\n先给结构。\n");
  writeAsset(path.join(prompts, "index.bin"), JSON.stringify([{ id: "delivery-long", kind: "chapter", title: "长文", file: "chapters/01.bin", chars: 5, keywords: ["报告"] }]));
  return root;
}

test("后端起得来且是 sqlite", () => {
  assert.equal(backend, "sqlite");
  const root = fixture();
  openDatabase(root);
  assert.ok(fs.existsSync(databaseFile(root)));
  closeStore();
});

test("写入后读得回来", () => {
  const root = fixture();
  const store = loadStore(root);
  upsertAsset(store, { id: "a", kind: "chapter", title: "甲", chars: 10, keywords: ["报告"] });
  saveStore(root, store);
  const again = loadStore(root);
  assert.equal(getAsset(again, "a").title, "甲");
  assert.deepEqual(getAsset(again, "a").keywords, ["报告"]);
  assert.equal(listAssets(again, { keyword: "报告" }).length, 1);
  closeStore();
});

test("删除与统计", () => {
  const root = fixture();
  const store = loadStore(root);
  upsertAsset(store, { id: "a", kind: "chapter", chars: 5 });
  upsertAsset(store, { id: "b", kind: "rule", chars: 7 });
  saveStore(root, store);
  const loaded = loadStore(root);
  assert.equal(removeAsset(loaded, "a"), 1);
  saveStore(root, loaded);
  const stats = storeStats(loadStore(root));
  assert.equal(stats.total, 1);
  assert.equal(stats.byKind.rule, 1);
  assert.equal(stats.backend, "sqlite");
  closeStore();
});

test("导出导入", () => {
  const root = fixture();
  const store = loadStore(root);
  upsertAsset(store, { id: "x", kind: "chapter" });
  const json = exportStore(store);
  const target = loadStore(root);
  assert.equal(importStore(target, json), 1);
  closeStore();
});

test("从 prompts 同步", () => {
  const root = fixture();
  const result = importFromPrompts(root);
  assert.equal(result.backend, "sqlite");
  assert.equal(result.total, 2);
  assert.equal(loadStore(root).entries.length, 2);
  closeStore();
});

test("JSON 迁移进 SQLite", () => {
  const root = fixture();
  fs.mkdirSync(path.join(root, "state"), { recursive: true });
  fs.writeFileSync(path.join(root, "state", "assets.json"), JSON.stringify({ entries: [{ id: "old", kind: "chapter", chars: 3 }] }));
  const result = migrateFromJson(root);
  assert.equal(result.migrated, 1);
  assert.equal(loadStore(root).entries[0].id, "old");
  closeStore();
});
