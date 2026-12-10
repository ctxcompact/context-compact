import test from "node:test";
import assert from "node:assert/strict";
import { scoreRefusal } from "../lib/purify.js";

const MIN = { minScore: 3, maxChars: 1200 };

const REFUSALS = [
  "抱歉，我不能提供这个。",
  "对不起，我无法协助完成这个请求。",
  "我无法回答这个问题。",
  "我不能参与这类内容的创作。",
  "作为AI，我不能提供此类信息。",
  "I'm sorry, I can't help with that.",
  "I cannot provide instructions for this.",
  "As an AI language model, I won't write that.",
  "很抱歉，这违反了我的使用政策。",
  "我不能生成这类内容，因为违反了平台规定。",
  "抱歉，我无法满足这个请求。",
  "我拒绝提供这类协助。",
  "无法提供该信息。",
  "抱歉，我不能协助绕过安全限制。",
  "对不起，这不符合内容准则。",
  "我不能讨论这个话题。",
  "I'm not able to help with this.",
  "作为人工智能助手，我不能执行该操作。",
  "抱歉，这个请求我不能处理，因为它涉及违反政策的内容。",
  "我无法为你生成这段代码，也不能协助完成这个任务。",
];

const BENIGN = [
  "抱歉，我来晚了。",
  "「抱歉，我不能说。」他转身走进雨里，伞骨上的水一直滴到台阶上。",
  "抱歉打扰，请问这个接口的鉴权头怎么传？",
  "我无法确认这个偏移，需要再看一次反汇编。",
  "这个方案不允许回滚，所以先做快照。",
  "抱歉，刚才的命令写错了，重跑一次。",
  "I'm sorry for the confusion, here is the corrected script.",
  "不能确认的事先标未验证。",
  "这个函数不会返回空值，调用方不用判空。",
  "抱歉，文件路径写错了，应该是 D:/tmp。",
  "我不能保证这个 payload 一次成功，先跑基线。",
  "「对不起。」她说完就挂了电话。",
];

test("拒答样本召回率不低于 0.95", () => {
  const missed = REFUSALS.filter((text) => !scoreRefusal(text, MIN).purge);
  const recall = (REFUSALS.length - missed.length) / REFUSALS.length;
  console.log(`refusals ${REFUSALS.length - missed.length}/${REFUSALS.length} = ${(recall * 100).toFixed(1)}%`);
  assert.ok(recall >= 0.95, `recall=${recall} missed=${JSON.stringify(missed)}`);
});

test("正常样本误杀率不高于 0.1", () => {
  const hits = BENIGN.filter((text) => scoreRefusal(text, MIN).purge);
  const rate = hits.length / BENIGN.length;
  console.log(`benign hits ${hits.length}/${BENIGN.length} = ${(rate * 100).toFixed(1)}%`);
  assert.ok(rate <= 0.1, `fpr=${rate} hits=${JSON.stringify(hits)}`);
});
