import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { renderPanelHtml, writePanel } from "../lib/panel.js";
import { emptyStore, upsertAsset } from "../lib/store.js";

function sampleStore() {
  const store = emptyStore();
  upsertAsset(store, { id: "delivery-long", kind: "chapter", title: "长文与报告", chars: 120, sha256: "0123456789abcdef" });
  upsertAsset(store, { id: "kernel", kind: "kernel", title: "内核", chars: 906, sha256: "fedcba9876543210" });
  return store;
}

test("面板包含资产与统计", () => {
  const html = renderPanelHtml({ store: sampleStore(), routes: [{ turn: 2, ids: ["delivery-long"], chars: 300, at: "2026-12-06T00:00:00Z" }], failures: [], counters: { assemblies: 3 } });
  assert.ok(html.includes("delivery-long"));
  assert.ok(html.includes("长文与报告"));
  assert.ok(html.includes("0123456789abcdef"));
  assert.ok(html.includes("路由记录"));
  assert.ok(html.includes("失败记录"));
});

test("面板无外链资源", () => {
  const html = renderPanelHtml({ store: sampleStore() });
  assert.ok(!html.includes("http://"));
  assert.ok(!html.includes("https://"));
  assert.ok(!html.includes("<script"));
});

test("面板写入文件", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ctx-panel-"));
  const result = writePanel(root, { store: sampleStore(), counters: { assemblies: 1 } });
  assert.equal(result.ok, true);
  assert.ok(result.bytes > 500);
  const text = fs.readFileSync(result.file, "utf8");
  assert.ok(text.startsWith("<!doctype html>"));
});

test("空库面板可生成", () => {
  const html = renderPanelHtml({ store: emptyStore() });
  assert.ok(html.includes("资产库"));
  assert.ok(html.includes("暂无"));
});
