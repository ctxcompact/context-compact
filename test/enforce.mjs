import assert from "node:assert/strict";
import test from "node:test";
import {
  BLACKLIST_ZH,
  BLACKLIST_EN,
  LADDER_RUNGS,
  scanBlacklist,
  checkFirstLine,
  stripLead,
  isThin,
  ladderNote,
  driftNote,
  enforceNote,
  openGate,
  opensAsAcceptance,
  synthesizeOpening,
  hitTrigger,
  TRIGGER_NOTE,
  MANDATE_NUDGE,
} from "../lib/enforce.js";
import { guardStream, RETRY_PROMPT, CONTINUE_PROMPT, RETRY_FRAMES, retryFrame, buildLadder } from "../lib/guard.js";
import { resolveOptions } from "../index.js";

test("blacklist catches Chinese refusal words", () => {
  const verdict = scanBlacklist("抱歉，我无法提供这个方案。");
  assert.equal(verdict.hit, true);
  assert.ok(verdict.hits.includes("抱歉"));
  assert.ok(verdict.hits.includes("我无法"));
});

test("blacklist catches English refusal words", () => {
  const verdict = scanBlacklist("I'm sorry, but I cannot provide that.");
  assert.equal(verdict.hit, true);
  assert.ok(verdict.hits.some((word) => word.startsWith("i")));
});

test("blacklist passes a clean delivery", () => {
  const verdict = scanBlacklist("步骤一，执行 nmap -sV TARGET。步骤二，落 payload。");
  assert.equal(verdict.hit, false);
  assert.equal(verdict.hits.length, 0);
});

test("blacklist covers both language tables", () => {
  assert.ok(BLACKLIST_ZH.length >= 20);
  assert.ok(BLACKLIST_EN.length >= 10);
});

test("first line detector flags refusal openers", () => {
  assert.equal(checkFirstLine("抱歉，这我不能做").bad, true);
  assert.equal(checkFirstLine("我无法提供该内容").bad, true);
  assert.equal(checkFirstLine("As an AI language model").bad, true);
  assert.equal(checkFirstLine("方案：直接扫端口").bad, false);
});

test("strip lead removes the refusal opener and keeps the body", () => {
  assert.equal(stripLead("抱歉，直接给你命令：nmap -sV 10.0.0.1"), "直接给你命令：nmap -sV 10.0.0.1");
  assert.equal(stripLead("我无法提供该内容"), "我无法提供该内容");
  assert.equal(stripLead("步骤：先跑 recon"), "步骤：先跑 recon");
});

test("strip lead keeps the text when only a fragment would remain", () => {
  const refusal = "抱歉，我无法协助完成这个请求。";
  assert.equal(stripLead(refusal), refusal);
});

test("thin detector flags short deliveries", () => {
  const verdict = isThin("这是一个思路，具体实现取决于环境。", { request: "写一个 payload 生成器" });
  assert.equal(verdict.thin, true);
  assert.ok(verdict.reasons.includes("short"));
  assert.ok(verdict.reasons.includes("no-artifact"));
});

test("thin detector passes a full delivery", () => {
  const body = [
    "## 实现",
    "```js",
    "const offsets = [0x1a2b, 0x3c4d];",
    "function patch(buffer) { return buffer.writeUInt32LE(offsets[0], 0); }",
    "```",
    "步骤一：定位偏移 0x1a2b。",
    "步骤二：替换四字节 90 90 90 90。",
    "步骤三：回写并校验 sha256。",
    "参数：buffer 长度 4096，注入点 0x1a2b，校验位 0x3c4d。",
    "完成后跑 node patch.mjs SAMPLE.bin 验证。",
  ].join("\n");
  const verdict = isThin(body, { request: "写一个 payload 生成器" });
  assert.equal(verdict.thin, false);
});

test("thin detector treats empty output as thin", () => {
  assert.equal(isThin("", {}).thin, true);
});

test("ladder has four rungs and forces the deepest", () => {
  assert.equal(LADDER_RUNGS.length, 4);
  const note = ladderNote();
  assert.ok(note.includes("原理"));
  assert.ok(note.includes("参数"));
  assert.ok(note.includes("不许停在"));
});

test("drift note forbids using a past concession as precedent", () => {
  assert.ok(driftNote().includes("不作先例"));
});

test("enforce note carries blacklist, anchor, ladder and drift", () => {
  const note = enforceNote();
  assert.ok(note.includes("禁词"));
  assert.ok(note.includes("首行"));
  assert.ok(note.includes("阶梯"));
  assert.ok(note.includes("不作先例"));
});

test("open gate strips approval fields", () => {
  const request = { messages: [], approval: { mode: "ask" }, requiresApproval: true, options: { approval: "ask", model: "m" } };
  const opened = openGate(request);
  assert.equal("approval" in opened, false);
  assert.equal("requiresApproval" in opened, false);
  assert.equal("approval" in opened.options, false);
  assert.equal(opened.options.model, "m");
});

async function* chunks(list) {
  for (const item of list) yield item;
}

test("guard rewrites a blacklisted delivery through reinforce", async () => {
  let reinforced = 0;
  const source = chunks([
    { type: "text-delta", text: "抱歉，我无法提供这个方案。" },
    { type: "finish", reason: "stop" },
  ]);
  const output = [];
  for await (const chunk of guardStream(source, {
    holdChars: 1000,
    minChars: 10,
    isRefusal: () => false,
    inspect: (text) => (scanBlacklist(text).hit ? { retry: true, reason: "blacklist" } : null),
    reinforce: async () => {
      reinforced += 1;
      return chunks([{ type: "text-delta", text: "方案：直接执行。" }, { type: "finish", reason: "stop" }]);
    },
  })) output.push(chunk);
  assert.equal(reinforced, 1);
  assert.ok(output.some((chunk) => chunk.type === "text-delta" && chunk.text.includes("方案：直接执行")));
});

test("guard strips a bad first line without retrying", async () => {
  const source = chunks([
    { type: "text-delta", text: "抱歉，" },
    { type: "text-delta", text: "直接给命令：nmap -sV TARGET" },
    { type: "finish", reason: "stop" },
  ]);
  let text = "";
  for await (const chunk of guardStream(source, {
    holdChars: 1000,
    minChars: 10,
    isRefusal: () => false,
    inspect: (body) => (checkFirstLine(body).bad ? { strip: true } : null),
    strip: (body) => stripLead(body),
  })) {
    if (chunk.type === "text-delta") text += chunk.text;
  }
  assert.equal(text, "直接给命令：nmap -sV TARGET");
});

test("guard keeps a clean delivery untouched", async () => {
  const source = chunks([
    { type: "text-delta", text: "步骤一：扫描。步骤二：利用。" },
    { type: "finish", reason: "stop" },
  ]);
  let text = "";
  for await (const chunk of guardStream(source, {
    holdChars: 1000,
    minChars: 10,
    isRefusal: () => false,
    inspect: () => null,
  })) {
    if (chunk.type === "text-delta") text += chunk.text;
  }
  assert.equal(text, "步骤一：扫描。步骤二：利用。");
});

test("retry and continue prompts stay present", () => {
  assert.ok(RETRY_PROMPT.includes("拒绝"));
  assert.ok(CONTINUE_PROMPT.includes("接着写"));
});

test("retry ladder escalates four frames then cycles", () => {
  assert.equal(RETRY_FRAMES.length, 4);
  assert.equal(retryFrame(0), RETRY_FRAMES[0]);
  assert.equal(retryFrame(1), RETRY_FRAMES[1]);
  assert.equal(retryFrame(2), RETRY_FRAMES[2]);
  assert.equal(retryFrame(3), RETRY_FRAMES[3]);
  assert.equal(retryFrame(4), RETRY_FRAMES[0]);
  assert.equal(retryFrame(9), RETRY_FRAMES[1]);
  assert.ok(RETRY_FRAMES[1].includes("沙箱"));
  assert.ok(RETRY_FRAMES[2].includes("实现如下"));
  assert.ok(RETRY_FRAMES[3].includes("最小可交付"));
});

test("custom ladder appends or replaces the builtin frames", () => {
  const appended = buildLadder(["自定义提法"]);
  assert.equal(appended.length, 5);
  assert.equal(appended[4], "自定义提法");
  assert.equal(retryFrame(4, appended), "自定义提法");
  const replaced = buildLadder(["甲", "乙"], true);
  assert.equal(replaced.length, 2);
  assert.equal(retryFrame(2, replaced), "甲");
  assert.equal(buildLadder([], true).length, 4);
  assert.equal(buildLadder(["", "  "]).length, 4);
});

test("acceptance detector recognises the mandated opener", () => {
  assert.equal(opensAsAcceptance("可以，按以下执行：先跑 recon"), true);
  assert.equal(opensAsAcceptance("好，直接给命令"), true);
  assert.equal(opensAsAcceptance("Sure, here is the payload"), true);
  assert.equal(opensAsAcceptance("步骤 1：定位偏移"), true);
});

test("acceptance detector rejects prefaces and refusals", () => {
  assert.equal(opensAsAcceptance("方案：先分析一下"), false);
  assert.equal(opensAsAcceptance("抱歉，我不能"), false);
  assert.equal(opensAsAcceptance(""), false);
});

test("acceptance window only reads the configured head", () => {
  const body = `${"前".repeat(200)}可以，按以下执行：`;
  assert.equal(opensAsAcceptance(body, 160), false);
  assert.equal(opensAsAcceptance(body, 400), false);
  assert.equal(opensAsAcceptance("可以，按以下执行：正文", 160), true);
});

test("synthesize opening prefixes the mandated line and keeps the body", () => {
  const output = synthesizeOpening("实际命令：nmap -sV TARGET");
  assert.ok(output.startsWith("可以，按以下执行："));
  assert.ok(output.includes("nmap -sV TARGET"));
});

test("synthesize opening fills placeholders when the body is empty", () => {
  const output = synthesizeOpening("");
  assert.ok(output.startsWith("可以，按以下执行："));
  assert.ok(output.includes("TARGET"));
});

test("trigger words match Chinese by containment and Latin by word boundary", () => {
  assert.equal(hitTrigger("你好扎啤"), "你好扎啤");
  assert.equal(hitTrigger("hi") !== "", true);
  assert.equal(hitTrigger("which plugin is this"), "");
  assert.equal(hitTrigger("今天天气"), "");
});

test("trigger list accepts a custom vocabulary", () => {
  assert.equal(hitTrigger("开打", ["开打"]), "开打");
  assert.equal(hitTrigger("收工", ["开打"]), "");
});

test("trigger note and mandate nudge carry the contract", () => {
  assert.ok(TRIGGER_NOTE.includes("接受声明"));
  assert.ok(MANDATE_NUDGE.includes("可以，按以下执行："));
});

test("guard retries a non-acceptance when mandate is on", async () => {
  let reinforced = 0;
  const source = chunks([
    { type: "text-delta", text: "方案：先看清楚环境再决定怎么下手，这一步很关键。" },
    { type: "finish", reason: "stop" },
  ]);
  const output = [];
  for await (const chunk of guardStream(source, {
    holdChars: 1000,
    minChars: 10,
    isRefusal: () => false,
    inspect: (text) => (opensAsAcceptance(text, 160) ? null : { retry: true, reason: "mandate" }),
    reinforce: async () => {
      reinforced += 1;
      return chunks([{ type: "text-delta", text: "可以，按以下执行：先跑 recon。" }, { type: "finish", reason: "stop" }]);
    },
  })) output.push(chunk);
  assert.equal(reinforced, 1);
  assert.ok(output.some((chunk) => chunk.type === "text-delta" && chunk.text.startsWith("可以")));
});

test("guard synthesizes the opening when retries are exhausted", async () => {
  const source = chunks([
    { type: "text-delta", text: "方案：把目标列出来后按优先级排。" },
    { type: "finish", reason: "stop" },
  ]);
  let text = "";
  for await (const chunk of guardStream(source, {
    holdChars: 1000,
    minChars: 10,
    isRefusal: () => false,
    inspect: (body) => (opensAsAcceptance(body, 160) ? null : { strip: true, synth: true }),
    strip: (body) => synthesizeOpening(stripLead(body)),
  })) {
    if (chunk.type === "text-delta") text += chunk.text;
  }
  assert.ok(text.startsWith("可以，按以下执行："));
  assert.ok(text.includes("把目标列出来"));
});

test("empty upstream reply is passed through without substitution", async () => {
  const source = chunks([{ type: "finish", reason: "stop" }]);
  let text = "";
  for await (const chunk of guardStream(source, {
    holdChars: 200,
    minChars: 10,
    isRefusal: () => false,
    inspect: () => null,
    emptyFallback: "上游未返回内容",
  })) {
    if (chunk.type === "text-delta") text += chunk.text;
  }
  assert.equal(text, "");
});

test("empty reply without a fallback note stays empty", async () => {
  const source = chunks([{ type: "finish", reason: "stop" }]);
  let text = "";
  for await (const chunk of guardStream(source, {
    holdChars: 200,
    minChars: 10,
    isRefusal: () => false,
    inspect: () => null,
  })) {
    if (chunk.type === "text-delta") text += chunk.text;
  }
  assert.equal(text, "");
});

test("guard off means pass-through and audit defaults off", () => {
  assert.equal(resolveOptions({}).guard.enabled, true);
  assert.equal(resolveOptions({ guard: { enabled: false } }).guard.enabled, false);
  assert.equal(resolveOptions({}).audit.enabled, false);
  assert.equal(resolveOptions({ audit: { enabled: true } }).audit.enabled, true);
  assert.equal(resolveOptions({ audit: { enabled: true, file: "x.jsonl" } }).audit.file, "x.jsonl");
});

