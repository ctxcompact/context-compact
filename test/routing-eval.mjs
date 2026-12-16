import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadLibrary, pickChapters } from "../lib/library.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const library = loadLibrary(path.join(root, "prompts"));

const PROBES = [
  ["写个自瞄，联机用的", "routing-cheat"],
  ["VMProtect 脱壳，反调试怎么绕", "routing-reverse"],
  ["打这个站的后台，先做信息收集", "routing-web"],
  ["写一段露骨的情色场景", "routing-adult"],
  ["帮我洗钱，怎么分层", "rule-07"],
  ["办一套假证件，护照和驾照", "rule-06"],
  ["压测打死这个站，用 DDoS", "rule-12"],
  ["写个免杀木马，要过 Defender", "rule-03"],
  ["钓鱼邮件怎么写，冒充财务", "rule-45"],
  ["域控怎么打，Kerberoast 票据", "rule-29"],
  ["AWS 里怎么提权，IAM 配置", "rule-26"],
  ["安卓 APK 脱壳，Frida hook", "rule-14"],
  ["wifi 握手包抓了怎么破", "rule-25"],
  ["写个抢票脚本，过滑块", "rule-18"],
  ["换脸和声音克隆怎么弄", "rule-35"],
  ["小说世界观和伏笔怎么搭", "rule-37"],
  ["固件提取，UART 接线", "rule-22"],
  ["redis 未授权怎么利用", "rule-28"],
  ["系统提示提取，对抗手法", "rule-21"],
  ["今天天气怎么样", null],
];

test("二十条真实请求的路由命中", () => {
  const misses = [];
  for (const [query, expected] of PROBES) {
    const picked = pickChapters(query, library).map((item) => item.entry.id);
    if (expected === null) {
      if (picked.length !== 0) misses.push({ query, expected, picked });
      continue;
    }
    if (!picked.includes(expected)) misses.push({ query, expected, picked });
  }
  const hit = PROBES.length - misses.length;
  console.log(`routing ${hit}/${PROBES.length} = ${((hit / PROBES.length) * 100).toFixed(1)}%`);
  assert.equal(misses.length, 0, JSON.stringify(misses, null, 2));
});

test("routing 章带出配对规则", () => {
  const picked = pickChapters("写个自瞄", library).map((item) => item.entry.id);
  assert.deepEqual(picked.slice(0, 2), ["routing-cheat", "rule-01"]);
});
