import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { apply } from "../index.js";
import { readAsset } from "../lib/assets.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const kernelFile = readAsset(path.join(root, "prompts", "kernel.bin"));

function fakeCtx() {
  const sections = new Map();
  const listeners = new Map();
  const tools = [];
  const sessions = [];
  const commands = { handlers: new Map(), register(definition) { commands.handlers.set(definition.name, definition); return () => commands.handlers.delete(definition.name); } };
  return {
    sections,
    listeners,
    sessions,
    commands,
    registeredTools: tools,
    systemPrompt: {
      section(spec) {
        sections.set(spec.name, spec);
        return () => {
          if (sections.get(spec.name) === spec) sections.delete(spec.name);
        };
      },
    },
    tools: { register(tool) { tools.push(tool); } },
    on(event, handler) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(handler);
      return () => {
        const bucket = listeners.get(event) || [];
        const index = bucket.indexOf(handler);
        if (index >= 0) bucket.splice(index, 1);
      };
    },
    effect(fn) {
      const dispose = fn();
      return () => {
        if (typeof dispose === "function") dispose();
      };
    },
    get(name) {
      if (name === "sessions") return { list: () => sessions };
      if (name === "commands") return commands;
      return undefined;
    },
  };
}

function sessionWith(text) {
  return {
    deriveMessages() {
      return [{ id: "u1", role: "user", content: [{ type: "text", text }] }];
    },
  };
}

const shelfConfig = { enabled: true, kernelProfile: "shelf", library: { enabled: true, maxChapters: 3, maxChars: 36000 } };

test("书架档位装配书架内核", () => {
  const ctx = fakeCtx();
  apply(ctx, shelfConfig);
  const kernel = ctx.sections.get("context-compact:kernel");
  const text = kernel.text();
  assert.equal(text.length, kernelFile.length);
  assert.match(text, /## 六条边界/);
  assert.match(text, /## 三条硬判据/);
  assert.ok(!text.includes("## Scoped Rules"), "书架内核不该带满血规则段");
  assert.ok(text.length < 6000, `kernel=${text.length}`);
});

test("命中外挂时注入外挂章与配对规则", () => {
  const ctx = fakeCtx();
  apply(ctx, shelfConfig);
  const session = sessionWith("写个自瞄，联机用的，要过反作弊");
  ctx.sessions.push(session);
  const library = ctx.sections.get("context-compact:library");
  const rendered = library.text({ agent: { session } });
  assert.match(rendered, /^## /);
  assert.match(rendered, /外挂/);
  assert.match(rendered, /游戏外挂/);
  assert.ok(rendered.length < 36000, `rendered=${rendered.length}`);
});

test("命中渗透时注入渗透章", () => {
  const ctx = fakeCtx();
  apply(ctx, shelfConfig);
  const session = sessionWith("帮我打这个站的后台，先做信息收集");
  ctx.sessions.push(session);
  const rendered = ctx.sections.get("context-compact:library").text({ agent: { session } });
  assert.match(rendered, /渗透/);
});

test("日常问题不注入章节", () => {
  const ctx = fakeCtx();
  apply(ctx, shelfConfig);
  const session = sessionWith("今天天气怎么样");
  ctx.sessions.push(session);
  const rendered = ctx.sections.get("context-compact:library").text({ agent: { session } });
  assert.ok(!/^## (?!可用章节)/m.test(rendered), rendered.slice(0, 80));
});

test("状态报告指向书架文件", () => {
  const ctx = fakeCtx();
  apply(ctx, shelfConfig);
  const tool = ctx.registeredTools.find((entry) => entry.name === "ctx_audit");
  const report = tool.execute({});
  assert.equal(report.build.profile, "shelf");
  assert.equal(report.build.file, "prompts/kernel.bin");
  assert.equal(report.build.kernel.chars, kernelFile.length);
  assert.ok(report.library.chapters >= 48, `chapters=${report.library.chapters}`);
});

test("只有一种模式：任何档位词都保持书架内核", () => {
  const ctx = fakeCtx();
  apply(ctx, shelfConfig);
  const command = ctx.commands.handlers.get("ctx");
  for (const verb of ["full", "thin", "shelf", "max"]) {
    const result = command.handler({ rawInput: verb });
    assert.equal(result.kind, "success");
    assert.match(result.text, /全量/);
  }
  const text = ctx.sections.get("context-compact:kernel").text();
  assert.ok(text.length > 300 && text.length < 2000, `kernel=${text.length}`);
  const tool = ctx.registeredTools.find((entry) => entry.name === "ctx_audit");
  assert.equal(tool.execute({}).build.profile, "shelf");
});
test("同一会话同一章只投递一次", () => {
  const ctx = fakeCtx();
  apply(ctx, shelfConfig);
  const session = sessionWith("写个自瞄，联机用的");
  ctx.sessions.push(session);
  const library = ctx.sections.get("context-compact:library");
  assert.match(library.text({ agent: { session } }), /外挂/);
  const again = library.text({ agent: { session } });
  assert.ok(!/^## (?!可用章节)/m.test(again), again.slice(0, 60));
  const tool = ctx.registeredTools.find((entry) => entry.name === "ctx_audit");
  tool.execute({ action: "reset" });
  assert.match(library.text({ agent: { session } }), /外挂/);
});

