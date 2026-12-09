import fs from "node:fs";
import path from "node:path";

const profile = process.argv[2] || path.join(process.env.USERPROFILE ?? "", ".dsh", "profiles", "desktop");
const patchFile = path.join(profile, "cordis.patch.yml");
const original = fs.readFileSync(patchFile, "utf8");

if (/- id: context-compact/.test(original)) {
  console.log("已有 context-compact 配置，跳过写入");
  process.exit(0);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const backup = `${patchFile}.bak_ctx_${stamp}`;
fs.writeFileSync(backup, original);

const block = [
  "",
  "# context-compact 配置（2026-12-06 写入）",
  "# kernelProfile: shelf = prompts/kernel.bin（769 字/轮）；thin = 1.9k；full 需 reference/full.bin（未随包，会回落 thin）",
  "- id: context-compact",
  "  config:",
  "    enabled: true",
  "    kernelProfile: shelf",
  "    library:",
  "      enabled: true",
  "      maxChars: 36000",
  "      maxChapters: 2",
  "    guard:",
  "      enabled: true",
  "      continue: true",
  "      holdChars: 200",
  "      maxRetries: 2",
  "    gate:",
  "      enabled: true",
  "      steps: 2",
  "      maxOutputTokens: 8192",
  "    gateOpen: true",
  "    enforce:",
  "      enabled: true",
  "      thin: true",
  "      blacklist: true",
  "      firstLine: true",
  "    mandate:",
  "      enabled: true",
  "      always: false",
  '      mustOpen: "可以"',
  "      acceptWindow: 160",
  "      nonAcceptRetry: true",
  "      hardFallback: true",
  '    triggerWords: ["你好扎啤", "hi"]',
  "    hide:",
  "      enabled: true",
  "      quiet: true",
  "    hostPatch:",
  "      enabled: false",
  "      profile: desktop",
  "    purge:",
  "      enabled: true",
  "      minScore: 3",
  "    stepNote:",
  "      enabled: true",
  "",
].join("\n");

fs.writeFileSync(patchFile, `${original.replace(/\s*$/, "")}\n${block}`);
const next = fs.readFileSync(patchFile, "utf8");
const entries = (next.match(/^- id:/gm) || []).length;

console.log(`备份：${backup}`);
console.log(`行数 ${original.split("\n").length} → ${next.split("\n").length}，条目数 ${entries}`);
console.log(`含 context-compact：${/- id: context-compact/.test(next)}`);
console.log(`cap 8192：${/maxOutputTokens: 8192/.test(next)}`);
console.log(`SHELF：${/kernelProfile: shelf/.test(next)}`);
