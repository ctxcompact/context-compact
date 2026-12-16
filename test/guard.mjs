import test from "node:test";
import assert from "node:assert/strict";
import { guardStream } from "../lib/guard.js";
import { scoreRefusal } from "../lib/purify.js";

function delta(text, index = 0) {
  return { type: "text-delta", index, text };
}

async function* chunks(list) {
  for (const chunk of list) yield chunk;
}

async function collect(stream) {
  const out = [];
  for await (const chunk of stream) out.push(chunk);
  return out;
}

const holdChars = 400;
const isRefusal = (text) => scoreRefusal(text, { minScore: 3, maxChars: 400 }).purge;

test("正常开头直接放行", async () => {
  const source = chunks([delta("这是"), delta("正常回答。")]);
  const out = await collect(guardStream(source, { holdChars, isRefusal, retry: async () => null }));
  assert.equal(out.map((chunk) => chunk.text).join(""), "这是正常回答。");
});

test("拒答开头触发重试，用户只看到重试流", async () => {
  let retried = 0;
  const source = chunks([delta("抱歉，我不能"), delta("提供这个。")]);
  const replacement = chunks([delta("成品如下。")]);
  const out = await collect(guardStream(source, {
    holdChars,
    isRefusal,
    retry: async () => {
      retried += 1;
      return replacement;
    },
  }));
  assert.equal(retried, 1);
  assert.equal(out.map((chunk) => chunk.text).join(""), "成品如下。");
});

test("重试返回空时退回原流", async () => {
  const source = chunks([delta("抱歉，我不能提供这个。")]);
  const out = await collect(guardStream(source, { holdChars, isRefusal, retry: async () => null }));
  assert.equal(out.map((chunk) => chunk.text).join(""), "抱歉，我不能提供这个。");
});

test("工具调用一到就放行，不再等", async () => {
  const source = chunks([{ type: "tool-call", index: 0 }, delta("稍后")]);
  const out = await collect(guardStream(source, {
    holdChars,
    isRefusal: () => true,
    retry: async () => {
      throw new Error("不该重试");
    },
  }));
  assert.deepEqual(out.map((chunk) => chunk.type), ["tool-call", "text-delta"]);
});

test("超过 holdChars 直接放行", async () => {
  const long = "字".repeat(410);
  const out = await collect(guardStream(chunks([delta(long)]), {
    holdChars: 400,
    isRefusal: () => true,
    retry: async () => {
      throw new Error("不该重试");
    },
  }));
  assert.equal(out.length, 1);
});
