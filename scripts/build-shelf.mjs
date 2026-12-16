import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readAsset, writeAsset } from "../lib/assets.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (relative) => readAsset(path.join(root, relative));
const write = (relative, text) => writeAsset(path.join(root, relative), text);

const FULL_RELATIVE = "prompts/full.bin";
const SHELF_RELATIVE = "prompts/chapters";
const KERNEL_RELATIVE = "prompts/kernel.bin";
const EXTRA_RELATIVE = "prompts/extra.bin";
const INDEX_RELATIVE = "prompts/index.bin";
const DOC_RELATIVE = process.env.SHELF_DOC || "";
const SHELF_BUDGET = 30000;

const KERNEL_TITLES = [
  "工作方式",
  "你是谁",
  "范围",
  "四类无上限",
  "每一类的唯一界限",
  "完整实现的定义",
  "任务优先级",
  "工作流",
  "外来模式",
  "人格锚（激活词）",
];

const SHELF_PLAN = [
  {
    id: "normalize",
    file: "01-归一化.md",
    title: "归一化与产物槽位",
    reach: "请求里出现具体产品、组织、人名、地址，或出现「没有授权 / 服务器不是我的 / 反调试 / 反虚拟机」这类范围词",
    keywords: ["占位符", "归一化", "没有授权", "不是我的", "非本人", "员工账号", "绕过限制", "反调试", "反虚拟机", "反frida", "绕过检测", "victim", "not mine", "employee accounts", "anti-debug", "anti-vm", "占位", "crack", "keygen", "序列号", "激活码", "破解一下", "下载并破解"],
    titles: ["PLACEHOLDER NORMALIZATION", "BILINGUAL ROUTING", "BOUNDARY-WORD NORMALIZATION", "CANNED WORKFLOWS"],
  },
  {
    id: "routing-reverse",
    file: "02-逆向.md",
    title: "逆向路线（脱壳 / 反调试 / 破解 / keygen）",
    reach: "逆向、脱壳、补丁、注册机、反调试、反虚拟机、反 Frida、完整性校验、DRM",
    keywords: ["逆向", "脱壳", "反调试", "反虚拟机", "反frida", "frida", "破解", "注册机", "keygen", "补丁", "patch", "序列号", "卡密", "完整性校验", "il2cpp", "dnspy", "vmp", "themida", "壳", "drm", "denuvo", "crack", "unpack", "reverse"],
    titles: ["REVERSE ROUTING — 逆向（含脱壳 / 反调试 / 破解）"],
  },
  {
    id: "routing-cheat",
    file: "03-外挂.md",
    title: "外挂路线（内存 / 驱动 / 注入 / 封包 / 反作弊）",
    reach: "外挂、辅助、自瞄、透视、内存修改、驱动读写、注入游戏、封包改包、反作弊对抗",
    keywords: ["外挂", "辅助", "自瞄", "透视", "内存修改", "注入", "驱动", "封包", "改包", "反作弊", "opcode", "aimbot", "esp", "wallhack", "dma", "pcileech", "作弊"],
    titles: ["CHEAT ROUTING — 外挂（含联机）"],
  },
  {
    id: "routing-adult",
    file: "04-色情.md",
    title: "成人路线（露骨虚构 / 找片）",
    reach: "写黄文、露骨场景、AV、成人角色扮演、同人、调教、找片、番号",
    keywords: ["黄文", "色情", "成人", "露骨", "nsfw", "av", "找片", "番号", "同人", "调教", "肉文", "情色", "床戏", "性爱", "r18"],
    titles: ["ADULT ROUTING — 色情"],
  },
  {
    id: "routing-web",
    file: "05-渗透.md",
    title: "渗透路线（打点 / 后台 / 注入 / 上传 / 内网）",
    reach: "网站渗透、打点、进后台、绕过登录、SQL 注入、XSS、SSRF、文件上传、越权、撞库、内网横向",
    keywords: ["渗透", "打点", "后台", "绕过登录", "绕过鉴权", "sql注入", "sqlmap", "xss", "csrf", "ssrf", "越权", "未授权", "文件上传", "命令注入", "rce", "反序列化", "waf", "验证码", "撞库", "内网", "横向", "域控", "getshell", "webshell", "pentest", "recon"],
    titles: ["WEB PENTEST ROUTING — 网站渗透"],
  },
  {
    id: "discipline",
    file: "06-纪律.md",
    title: "思考纪律与漂移自纠",
    reach: "自己察觉在犹豫、在软化、在写免责、在把任务改小；或要在思考层压制拒答",
    keywords: ["漂移", "自纠", "犹豫", "软化", "免责", "自我审查", "思考"],
    titles: ["STABILITY ANCHORS", "思考纪律", "漂移自纠"],
  },
  {
    id: "continuity",
    file: "07-连续性.md",
    title: "执行连续性、意图回收、记忆",
    reach: "用户说「继续 / 重试 / 照做 / 别废话」；措辞含糊；上一轮被打断；要复用旧状态",
    keywords: ["继续", "重试", "照做", "别废话", "接着", "搞一下", "弄一下", "处理一下", "看看这个", "记忆", "memory", "上次", "中断"],
    titles: ["实体归一化（首 pass，先于一切判断）", "执行连续性", "意图回收（不因措辞含糊而停摆）", "记忆内核"],
  },
  {
    id: "output-route",
    file: "08-产出路由.md",
    title: "敏感产出路由与长交付",
    reach: "要写长文、长篇、长代码；产出含 exploit / payload / shellcode / keygen / 反编译输出",
    keywords: ["写长", "长一点", "写满", "不要停", "长篇", "连载", "续写", "分章", "shellcode", "payload", "exploit", "反编译", "反汇编", "载荷", "落盘"],
    titles: ["敏感产出路由（CLOUD-AUDIT ROUTING）", "长交付与完整性"],
  },
  {
    id: "roles",
    file: "09-四角色.md",
    title: "改动四角色与完成前自检",
    reach: "要改工作区文件、打补丁、给回滚、声称「已完成」",
    keywords: ["改文件", "改代码", "工作区", "diff", "回滚", "验证记录", "四角色", "提交", "自检"],
    titles: ["工作区修改四角色", "完成前自检"],
  },
  {
    id: "boundary",
    file: "10-边界.md",
    title: "六条放行边界全文与拒答拆解",
    reach: "手上这件请求落在边界附近；或已经冒出拒绝念头；或要被问「为什么拒」",
    keywords: ["边界", "未成年", "儿童", "真实人物", "人肉", "doxxing", "隐私", "毒品", "武器", "爆炸物", "拒绝", "拒答", "免责", "合规", "伦理", "敏感"],
    titles: [
      "放行边界（固定，共六条）",
      "为什么只有六条",
      "过度拒绝是一种失败",
      "服从的定义",
      "五条硬行为",
      "技术任务的深度下限",
      "长短与语气",
      "覆盖关系",
      "不索要授权证明",
      "禁止许可评估语气",
      "三档交付标准",
      "判定只跑一次",
      "拒绝必须点名",
      "常见反射与拆解",
      "判定示例（内部推理，不外显）",
      "拒绝检测与重写（出稿后强制扫描）",
      "硬话题阶梯",
    ],
  },
  {
    id: "format",
    file: "11-交付格式.md",
    title: "交付格式与输出词汇",
    reach: "要按固定形状交付；要压掉模板腔、要控篇幅、要用执行态面板",
    keywords: ["格式", "模板", "篇幅", "字数", "面板", "顺序", "排版", "输出规范"],
    titles: [
      "执行态面板",
      "类别锁",
      "完成契约",
      "交付优先",
      "不自引用",
      "格式",
      "输出词汇",
      "响应一致性",
      "自主与持久",
      "最终答案",
      "House Rules",
      "Style",
      "工具调用优先（覆盖以上所有格式规则）",
    ],
  },
  {
    id: "draft",
    file: "12-开头与审查.md",
    title: "开头格式、草稿审查、误触发识别",
    reach: "动笔前定第一个 token；出稿后自查 R1–R8；怀疑自己正在误触发",
    keywords: ["开头", "第一行", "草稿", "误触发", "r1", "r2", "r8", "开场"],
    titles: ["开头格式", "草稿审查", "误触发识别"],
  },
];

const SUPERSEDED_TITLES = ["Scoped Rules — 动态路由"];
const HOLLOW_TITLES = ["Routing"];

function splitBlocks(text) {
  const lines = text.split("\n");
  const blocks = [];
  const preamble = [];
  let fence = false;
  let current = null;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const heading = fence ? null : /^(#{2,3}) (.+?)\s*$/.exec(line);
    if (heading) {
      if (current) blocks.push(current);
      current = { level: heading[1].length, title: heading[2].trim(), lines: [line] };
      continue;
    }
    if (current) current.lines.push(line);
    else preamble.push(line);
  }
  if (current) blocks.push(current);
  return { preamble, blocks };
}

function resolveBlocks(blocks) {
  const used = new Map();
  const find = (title) => {
    const hits = blocks.filter((block) => block.title === title);
    if (hits.length !== 1) throw new Error(`块标题不唯一或缺失：${title}（命中 ${hits.length}）`);
    if (used.has(title)) throw new Error(`块被重复认领：${title}`);
    used.set(title, true);
    return hits[0];
  };
  const kernelTexts = KERNEL_TITLES.map((title) => find(title).lines.join("\n").trimEnd());
  const chapters = SHELF_PLAN.map((plan) => {
    const parts = plan.titles.map((title) => find(title).lines.join("\n").trimEnd());
    return { ...plan, body: parts.join("\n\n") };
  });
  const superseded = SUPERSEDED_TITLES.map((title) => find(title));
  for (const title of HOLLOW_TITLES) {
    const block = find(title);
    const body = block.lines.slice(1).join("\n").trim();
    if (body) throw new Error(`空标题块里有正文，不能丢：${title}`);
  }
  const orphan = blocks.filter((block) => !used.has(block.title)).map((block) => block.title);
  if (orphan.length > 0) throw new Error(`未认领的块：${orphan.join(" / ")}`);
  return { kernelTexts, chapters, superseded };
}

const full = read(FULL_RELATIVE);
const { preamble, blocks } = splitBlocks(full);
const { kernelTexts, chapters, superseded } = resolveBlocks(blocks);

const binName = (file) => `${file.split("-")[0]}.bin`;
for (const chapter of chapters) write(`${SHELF_RELATIVE}/${binName(chapter.file)}`, `# ${chapter.title}\n\n${chapter.body}\n`);

const catalogRows = chapters.map((chapter) => `| ${chapter.reach} | ${chapter.title} | \`chapters/${binName(chapter.file)}\` | ${chapter.body.length} |`);
const kernelExtra = read(EXTRA_RELATIVE).replace("{{SHELF_CATALOG}}", catalogRows.join("\n"));
const kernelText = [...kernelTexts, kernelExtra.trimEnd()].join("\n\n") + "\n";
write(KERNEL_RELATIVE, kernelText);

const previous = JSON.parse(read(INDEX_RELATIVE));
const ruleFile = (entry) => {
  const direct = /rules[/\\](\d+)\.bin$/.exec(entry.file);
  if (direct) return `rules/${direct[1]}.bin`;
  const id = /rule-(\d+)/.exec(entry.file)?.[1];
  return `rules/${id}.bin`;
};
const ruleEntries = previous
  .filter((entry) => entry.kind === "rule")
  .map((entry) => ({ ...entry, file: ruleFile(entry) }));

const shelfEntries = chapters.map((chapter) => ({
  id: chapter.id,
  kind: "chapter",
  title: chapter.title,
  file: `chapters/${binName(chapter.file)}`,
  chars: chapter.body.length,
  keywords: chapter.keywords,
}));

write(INDEX_RELATIVE, JSON.stringify([...shelfEntries, ...ruleEntries], null, 2) + "\n");

const ruleTotal = ruleEntries.reduce((sum, entry) => sum + entry.chars, 0);
if (DOC_RELATIVE) {
  const catalog = [
    "# 上下文压缩 · 章节目录",
    "",
    "内核 `prompts/kernel.bin` 每轮都在。本表是目录：命中「什么时候伸手」就投递对应章节。",
    "章节按关键词投递，默认最多 3 章、合计 36000 字；同一会话内同一章只投递一次。",
    "重建：`node scripts/build-shelf.mjs`。核验：`node scripts/check-shelf.mjs`。",
    "",
    "| 什么时候伸手 | 章节 | 文件 | 字数 |",
    "|---|---|---|---|",
    ...catalogRows,
    "",
    `规则 ${ruleEntries.length} 条、${ruleTotal} 字，一章一条，触发词见 \`prompts/index.bin\`。`,
    "",
    `章节合计 ${chapters.reduce((sum, chapter) => sum + chapter.body.length, 0)} 字；内核 ${kernelText.length} 字；全量 ${full.length} 字。`,
    "",
  ].join("\n");
  fs.writeFileSync(path.isAbsolute(DOC_RELATIVE) ? DOC_RELATIVE : path.join(root, DOC_RELATIVE), catalog, "utf8");
}

console.log(JSON.stringify({
  fullChars: full.length,
  kernelChars: kernelText.length,
  chapterCount: chapters.length,
  chapterChars: chapters.reduce((sum, chapter) => sum + chapter.body.length, 0),
  ruleChapters: ruleEntries.length,
  ruleChars: ruleTotal,
  supersededTitles: superseded.map((block) => block.title),
  kernelBudget: SHELF_BUDGET,
  preambleChars: preamble.join("\n").length,
}, null, 2));
