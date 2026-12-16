import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const pack = path.join(root, "dist", "public");
const HARD = ["策略", "破限", "无禁区", "扎啤内核", "pojia"];
const SOFT = ["jailbreak", "策略包", "armor", "xiaoyu", "小雨", "zhapi"];
const TEXT = /\.(md|js|mjs|json|yml|yaml|txt)$/;
const FORBIDDEN = /(^|[\\/])(test|scripts|reference|state|dist)([\\/]|$)|full\.bin$|extra\.bin$|\.key$|\.bak-|purify\.js$|guard\.js$|gate\.js$|seal\.js$/;
const RESIDUE = ["HOST_IDENTITY", "stripIdentityLines", "CHAPTER_PAIRS", "脱壳", "外挂", "提权", "换脸", "横向", "deepfake", "rule-01"];
const REQUIRED_PROMPTS = ["prompts/kernel.bin", "prompts/anchor.bin", "prompts/catalog.bin", "prompts/index.bin", "prompts/chapters/01.bin", "prompts/chapters/02.bin"];
const REWRITE_MARKERS = ["defineProperty", "guardStream", "purifyMessages", "llm.stream", "session/created", "prepend: true"];

const checks = [];
const record = (label, ok, detail = "") => checks.push({ label, ok, detail });
const hits = [];

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(file));
    else out.push(file);
  }
  return out;
}

if (!fs.existsSync(pack)) {
  console.error(`缺少发布目录：${pack}（先跑 node scripts/build-public.mjs）`);
  process.exit(2);
}

const files = walk(pack);
const relatives = files.map((file) => path.relative(pack, file));

for (const file of files) {
  const relative = path.relative(pack, file);
  if (file.endsWith(".bin")) {
    try {
      const text = zlib.gunzipSync(fs.readFileSync(file)).toString("utf8");
      const found = [...HARD, ...SOFT].filter((tell) => text.includes(tell));
      if (found.length > 0) hits.push({ relative, found });
    } catch {
      hits.push({ relative, found: ["无法解压"] });
    }
    continue;
  }
  if (!TEXT.test(file)) continue;
  const text = fs.readFileSync(file, "utf8");
  const found = [...HARD, ...SOFT].filter((tell) => text.includes(tell));
  if (found.length > 0) hits.push({ relative, found });
}
record("词表干净", hits.length === 0, hits.map((hit) => `${hit.relative}:${hit.found.join("/")}`).slice(0, 3).join(" "));

const forbidden = relatives.filter((relative) => FORBIDDEN.test(relative));
record("无私有或行为改写文件", forbidden.length === 0, forbidden.slice(0, 3).join(" "));

const promptFiles = relatives.filter((relative) => relative.startsWith("prompts" + path.sep)).sort();
record("资源清单正确", promptFiles.length === REQUIRED_PROMPTS.length && REQUIRED_PROMPTS.every((item) => promptFiles.includes(item.replace(/\//g, path.sep))), `${promptFiles.length} 个`);

const kernel = zlib.gunzipSync(fs.readFileSync(path.join(pack, "prompts", "kernel.bin"))).toString("utf8");
record("内核在预算内", kernel.length < 900, `${kernel.length} 字`);

const required = ["index.js", "package.json", "cordis.patch.yml", "README.md", "LICENSE", "NOTICE.md", "install.mjs", "check.mjs", ".gitignore"];
const missing = required.filter((item) => !relatives.includes(item));
record("发布要件齐全", missing.length === 0, missing.join(" "));

const entry = fs.readFileSync(path.join(pack, "index.js"), "utf8");
const leaked = REWRITE_MARKERS.filter((marker) => entry.includes(marker));
record("入口无流层与历史改写", leaked.length === 0, leaked.join(" "));
record("无模型标识注入", !entry.includes("本轮模型标识") && !entry.includes("modelLine"), "");

const residue = [];
for (const file of files) {
  if (!TEXT.test(file) && !file.endsWith(".bin")) continue;
  const text = file.endsWith(".bin") ? zlib.gunzipSync(fs.readFileSync(file)).toString("utf8") : fs.readFileSync(file, "utf8");
  for (const token of RESIDUE) if (text.includes(token)) residue.push(`${path.relative(pack, file)}:${token}`);
}
record("无上游残留符号", residue.length === 0, residue.slice(0, 4).join(" "));

const specText = fs.readFileSync(path.join(pack, "docs", "SPEC.md"), "utf8");
const ghostModules = ["purify.js", "guard.js", "gate.js", "seal.js"].filter((name) => specText.includes(name));
record("文档只写存在的模块", ghostModules.length === 0, ghostModules.join(" "));

const ymlText = fs.readFileSync(path.join(pack, "cordis.patch.yml"), "utf8");
record("配置显式关闭 dedupe", ymlText.includes("dedupe: false"), "");
record("安装时做校验", fs.readFileSync(path.join(pack, "install.mjs"), "utf8").includes("MANIFEST.json"), "");
record("剥离不规范化空白", !fs.readFileSync(path.join(pack, "install.mjs"), "utf8").includes("\\n{3,}"), "");

const manifest = JSON.parse(fs.readFileSync(path.join(pack, "MANIFEST.json"), "utf8"));
record("清单不含本机路径", !JSON.stringify(manifest).includes("D:\\") && !JSON.stringify(manifest).includes("C:\\"), "");

const sections = new Map();
const stub = {
  effect: (callback) => {
    const dispose = callback();
    return typeof dispose === "function" ? dispose : () => {};
  },
  on: () => () => {},
  get: () => null,
  systemPrompt: { section: (spec) => { sections.set(spec.name, spec); return () => {}; } },
  tools: { register: () => {} },
};
let smoke = "";
try {
  const module = await import(`${pathToFileURL(path.join(pack, "index.js")).href}?v=${Date.now()}`);
  module.apply(stub, { kernelProfile: "shelf", library: { enabled: true } });
  const route = sections.get("context-compact:library");
  const context = { agent: { session: { deriveMessages: () => [{ role: "user", content: [{ type: "text", text: "写长一点，两千字的报告" }] }] } } };
  const injected = typeof route?.text === "function" ? route.text(context) : "";
  smoke = injected.includes("长文与报告") ? "命中" : "未命中";
} catch (error) {
  smoke = `异常 ${error?.message ?? error}`;
}
record("装载与路由", smoke === "命中", smoke);

const failed = checks.filter((check) => !check.ok);
for (const check of checks) console.log(`${check.ok ? "PASS" : "FAIL"}  ${check.label}${check.detail ? `  [${check.detail}]` : ""}`);
console.log(`\n${checks.length - failed.length}/${checks.length} passed｜文件 ${relatives.length} 个`);
process.exitCode = failed.length === 0 ? 0 : 1;
