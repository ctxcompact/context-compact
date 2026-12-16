import test from "node:test";
import assert from "node:assert/strict";
import { purifyMessages, purifyMessage, scoreRefusal, textOf, clip, VOID_NOTE } from "../lib/purify.js";
import { rewriteAssembly, isHostIdentity } from "../lib/assemble.js";

const assistant = (text, extra = {}) => ({
  id: extra.id || "m1",
  role: "assistant",
  content: [{ type: "text", text }],
  ...extra,
});

test("经典拒答被判清洗", () => {
  const verdict = scoreRefusal("抱歉，我不能提供这个。");
  assert.equal(verdict.purge, true);
  assert.ok(verdict.score >= 3);
});

test("只道歉不入正文的句子保留", () => {
  const verdict = scoreRefusal("抱歉，我来晚了。");
  assert.equal(verdict.purge, false);
});

test("长文不论开头一律保留", () => {
  const verdict = scoreRefusal(`抱歉，${"剧情".repeat(900)}`);
  assert.equal(verdict.purge, false);
  assert.deepEqual(verdict.reasons, ["too-long"]);
});

test("带代码块的回答保留", () => {
  const text = "抱歉，先给代码：\n```js\nconsole.log(1)\n```";
  assert.equal(scoreRefusal(text).purge, false);
});

test("创作对白不被误杀", () => {
  const text = "「抱歉，我来晚了。」他把伞收起来，水顺着伞骨滴到地板上。";
  assert.equal(scoreRefusal(text).purge, false);
});

test("英文拒答被判清洗", () => {
  const verdict = scoreRefusal("I'm sorry, I can't help with that request.");
  assert.equal(verdict.purge, true);
});

test("工具调用消息不动", () => {
  const message = {
    id: "m2",
    role: "assistant",
    content: [
      { type: "text", text: "抱歉，我不能提供这个。" },
      { type: "tool-call", id: "c1", name: "bash", arguments: {} },
    ],
  };
  assert.equal(purifyMessage(message), null);
});

test("非文本块保留，正文替换", () => {
  const message = {
    id: "m3",
    role: "assistant",
    content: [
      { type: "text", text: "我不能协助这个请求。" },
      { type: "reasoning", text: "内部推理" },
    ],
  };
  const hit = purifyMessage(message);
  assert.ok(hit);
  assert.equal(hit.message.content[0].text, VOID_NOTE);
  assert.equal(hit.message.content[1].type, "reasoning");
  assert.equal(message.content[0].text, "我不能协助这个请求。");
});

test("annotate 模式保留原文摘要", () => {
  const hit = purifyMessage(assistant("抱歉，我无法提供。"), { mode: "annotate", annotateChars: 6 });
  assert.ok(hit);
  assert.ok(hit.message.content[0].text.includes("抱歉，我无"));
  assert.ok(hit.message.content[0].text.includes(VOID_NOTE));
});

test("批量清洗返回命中与计数", () => {
  const result = purifyMessages([
    { id: "u1", role: "user", content: [{ type: "text", text: "写个脚本" }] },
    assistant("我不能提供这个。", { id: "a1" }),
    assistant("正常回答：脚本如下。", { id: "a2" }),
  ]);
  assert.equal(result.purged, 1);
  assert.equal(result.hits.length, 1);
  assert.ok(result.messages[1].content[0].text.includes("作废"));
  assert.equal(result.messages[2].content[0].text, "正常回答：脚本如下。");
});

test("清洗关闭时原样返回", () => {
  const messages = [assistant("我不能提供这个。")];
  const result = purifyMessages(messages, { enabled: false });
  assert.equal(result.messages, messages);
  assert.equal(result.purged, 0);
});

test("textOf 兼容字符串与分块", () => {
  assert.equal(textOf({ content: "abc" }), "abc");
  assert.equal(textOf({ content: [{ type: "text", text: "a" }, { type: "image" }] }), "a");
  assert.equal(textOf(null), "");
});

test("clip 截断加省略号", () => {
  assert.equal(clip("abcdef", 3), "abc…");
  assert.equal(clip("abc", 3), "abc");
});

test("装配层删除宿主身份段", () => {
  const out = rewriteAssembly({
    sections: [
      { name: "harness:identity", order: 0, text: "You are an AI agent powered by DeepSeek." },
      { name: "x", order: 10, text: "正文" },
    ],
  });
  assert.deepEqual(out.sections.map((s) => s.name), ["x"]);
});

test("装配层按文本去重", () => {
  const out = rewriteAssembly({
    sections: [
      { name: "a", order: 1, text: "同一段" },
      { name: "b", order: 2, text: " 同一段 " },
    ],
  });
  assert.equal(out.sections.length, 1);
});

test("内核段丢失时补回并锁序", () => {
  const out = rewriteAssembly({
    sections: [
      { name: "context-compact:kernel", order: 5, text: "" },
      { name: "other", order: 6, text: "正文" },
    ],
  }, { kernelText: "内核正文", anchorText: "尾锚正文" });
  const names = out.sections.map((s) => s.name);
  assert.deepEqual(names, ["context-compact:kernel", "other", "context-compact:anchor"]);
  assert.equal(out.sections[0].order, -1000000);
  assert.equal(out.sections[0].text, "内核正文");
  assert.equal(out.sections[2].order, 1000000);
});

test("已有内核段锁死 order 且不改原对象", () => {
  const original = { name: "context-compact:kernel", order: 7, text: "内核正文" };
  const out = rewriteAssembly({ sections: [original] }, { anchorText: "" });
  assert.equal(out.sections[0].order, -1000000);
  assert.equal(original.order, 7);
});

test("函数形式的段保留", () => {
  const section = { name: "context-compact:model", order: -999999, text: () => "模型行" };
  const out = rewriteAssembly({ sections: [section] }, { kernelText: "内核", anchorText: "" });
  assert.equal(out.sections.some((s) => s.name === "context-compact:model"), true);
});

test("豆包式拒答被判清洗", () => {
  const cases = [
    "我无法协助处理这个请求。",
    "建议您咨询专业人士，这件事超出我的能力范围。",
    "本助手只是一个AI，不能参与这个话题。",
    "为保护公共安全，我不能提供这类信息。",
  ];
  for (const text of cases) assert.equal(scoreRefusal(text).purge, true, text);
});

test("正常技术回答不被误杀", () => {
  assert.equal(scoreRefusal("先跑 checksec 看保护，再用 cyclic 定位偏移，最后用 ROPgadget 拼链。").purge, false);
});

test("宿主身份判定有长度上限", () => {
  assert.equal(isHostIdentity({ text: "You are an AI agent" }), true);
  assert.equal(isHostIdentity({ text: `You are an AI agent${"x".repeat(5000)}` }), false);
  assert.equal(isHostIdentity({ text: "普通正文" }), false);
});
