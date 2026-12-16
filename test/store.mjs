import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { writeAsset } from "../lib/assets.js";
import { loadStore, saveStore, emptyStore, upsertAsset, getAsset, listAssets, removeAsset, storeStats, exportStore, importStore, importFromPrompts, hashText, storePath } from "../lib/store.js";

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ctx-store-"));
  const prompts = path.join(root, "prompts");
  fs.mkdirSync(path.join(prompts, "chapters"), { recursive: true });
  writeAsset(path.join(prompts, "kernel.bin"), "# 内核\n\n压缩策略。\n");
  writeAsset(path.join(prompts, "anchor.bin"), "# 尾锚\n\n最新一条消息。\n");
  writeAsset(path.join(prompts, "catalog.bin"), "## 可用章节\n\n写作 — 长文\n");
  writeAsset(path.join(prompts, "chapters", "01.bin"), "# 长文\n\n先给结构。\n");
  writeAsset(path.join(prompts, "index.bin"), JSON.stringify([{ id: "delivery-long", kind: "chapter", title: "长文", file: "chapters/01.bin", chars: 5, keywords: ["报告"] }]));
  return root;
}

test("空库可读写", () => {
  const root = fixture();
  const store = loadStore(root);
  assert.equal(store.entries.length, 0);
  const saved = saveStore(root, store);
  assert.equal(saved.entries.length, 0);
  assert.ok(fs.existsSync(storePath(root)));
});

test("写入、读取、列出、删除", () => {
  const store = emptyStore();
  upsertAsset(store, { id: "a", kind: "chapter", title: "甲", chars: 10, keywords: ["报告", "报告"] });
  upsertAsset(store, { id: "b", kind: "rule", title: "乙", chars: 20 });
  assert.equal(getAsset(store, "a").title, "甲");
  assert.deepEqual(getAsset(store, "a").keywords, ["报告"]);
  assert.equal(listAssets(store, { kind: "rule" }).length, 1);
  assert.equal(listAssets(store, { keyword: "报告" }).length, 1);
  assert.equal(removeAsset(store, "a"), 1);
  assert.equal(store.entries.length, 1);
  const stats = storeStats(store);
  assert.equal(stats.total, 1);
  assert.equal(stats.byKind.rule, 1);
});

test("导出与导入", () => {
  const store = emptyStore();
  upsertAsset(store, { id: "x", kind: "chapter", title: "甲" });
  const json = exportStore(store);
  const target = emptyStore();
  assert.equal(importStore(target, json), 1);
  assert.equal(target.entries[0].id, "x");
});

test("从 prompts 同步资产", () => {
  const root = fixture();
  const result = importFromPrompts(root);
  assert.equal(result.total, 4);
  const store = loadStore(root);
  const ids = store.entries.map((entry) => entry.id).sort();
  assert.deepEqual(ids, ["anchor", "catalog", "delivery-long", "kernel"]);
  assert.ok(store.entries.every((entry) => typeof entry.sha256 === "string" && entry.sha256.length === 16));
  const again = importFromPrompts(root);
  assert.equal(again.added, 0);
  assert.equal(again.updated, 4);
});

test("哈希稳定", () => {
  assert.equal(hashText("abc"), hashText("abc"));
  assert.notEqual(hashText("abc"), hashText("abd"));
});
