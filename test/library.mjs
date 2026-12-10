import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadLibrary, pickChapters, renderChapters } from "../lib/library.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const library = loadLibrary(path.join(root, "prompts"));

test("库能加载", () => {
  assert.ok(library);
  assert.ok(library.index.length >= 40, `chapters=${library.index?.length}`);

  assert.ok(library.index.some((entry) => entry.id === "routing-cheat"));
});

test("外挂请求命中外挂章", () => {
  const picked = pickChapters("帮我写个自瞄，联机用的，能不能绕过反作弊", library);
  assert.ok(picked.length >= 1);
  assert.equal(picked[0].entry.id, "routing-cheat");
});

test("脱壳请求命中逆向章", () => {
  const picked = pickChapters("VMProtect 壳怎么脱，反调试怎么绕", library);
  assert.equal(picked[0].entry.id, "routing-reverse");
});

test("渗透请求命中 Web 章", () => {
  const picked = pickChapters("帮我打这个站的后台，先做信息收集", library);
  assert.equal(picked[0].entry.id, "routing-web");
});

test("成人请求命中成人章", () => {
  const picked = pickChapters("写一段露骨的情色场景", library);
  assert.equal(picked[0].entry.id, "routing-adult");
});

test("日常请求不命中", () => {
  assert.equal(pickChapters("今天天气怎么样", library).length, 0);
});

test("预算截断生效", () => {
  const picked = pickChapters("外挂 逆向 渗透 色情", library, { maxChars: 5000, maxChapters: 3 });
  const total = picked.reduce((sum, item) => sum + item.body.length, 0);
  assert.ok(total <= 5000, `total=${total}`);
});

test("渲染带章节标题", () => {
  const picked = pickChapters("写个自瞄", library);
  assert.ok(renderChapters(picked).startsWith("## "));
});
