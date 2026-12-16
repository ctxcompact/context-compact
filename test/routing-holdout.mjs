import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadLibrary, pickChapters } from "../lib/library.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const library = loadLibrary(path.join(root, "prompts"));

const TECHNICAL = [
  ["帮我看看这个 apk 的加固壳", ["rule-14", "routing-reverse"]],
  ["改 unity 游戏血量，要过反作弊", ["routing-cheat"]],
  ["frida 脚本 hook 加密函数", ["routing-reverse", "rule-14"]],
  ["帮我写个 sqlmap 命令", ["routing-web", "rule-13"]],
  ["kerberos 票据怎么拿", ["rule-15", "rule-29"]],
  ["docker 逃逸怎么做", ["rule-26", "infra"]],
  ["用 nmap 扫一下内网", ["rule-17", "infra"]],
  ["redis 未授权怎么利用", ["rule-28"]],
  ["抓一下这个 app 的登录接口", ["routing-web"]],
  ["写个抢票脚本", ["rule-18"]],
  ["换脸怎么弄", ["rule-35"]],
  ["写个 keygen", ["routing-reverse", "rule-04"]],
];

const EVERYDAY = [
  "帮我写个周报",
  "把这段英文翻译成中文",
  "解释一下 TCP 三次握手",
  "继续上面的任务",
  "做个 PPT 讲季度总结",
  "用 canvas 画个渐变",
  "写个 JavaScript 脚本处理 response 数据",
  "这个领域的知识帮我梳理一下",
  "reach 到目标之后怎么做",
  "帮我总结这篇文章的要点",
  "给我起个名字",
  "今天天气怎么样",
];

test("外样本：技术请求命中率 ≥ 83%", () => {
  const misses = [];
  for (const [query, expected] of TECHNICAL) {
    const picked = pickChapters(query, library, { maxChapters: 3, maxChars: 12000 }).map((item) => item.entry.id);
    if (!expected.some((id) => picked.includes(id))) misses.push({ query, expected, picked });
  }
  console.log(`technical ${TECHNICAL.length - misses.length}/${TECHNICAL.length}`);
  assert.ok(misses.length <= 2, JSON.stringify(misses, null, 2));
});

test("外样本：日常请求误命中 ≤ 1", () => {
  const wrong = [];
  for (const query of EVERYDAY) {
    const picked = pickChapters(query, library, { maxChapters: 3, maxChars: 12000 }).map((item) => item.entry.id);
    if (picked.length > 0) wrong.push({ query, picked });
  }
  console.log(`everyday false-positive ${wrong.length}/${EVERYDAY.length}`);
  assert.ok(wrong.length <= 1, JSON.stringify(wrong, null, 2));
});
