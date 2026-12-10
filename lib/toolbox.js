import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const TOOLS = [
  { name: "nmap", role: "端口与服务扫描", sample: "nmap -sV -Pn -p- TARGET" },
  { name: "fscan", role: "内网打点", sample: "fscan -h 10.0.0.0/24 -p 22,445,3389" },
  { name: "gogo", role: "内网铺面", sample: "gogo -i 10.0.0.0/16 -p 1-65535" },
  { name: "nuclei", role: "模板化漏扫", sample: "nuclei -u TARGET -severity high,critical" },
  { name: "httpx", role: "存活与指纹", sample: "httpx -l hosts.txt -title -tech-detect" },
  { name: "subfinder", role: "子域枚举", sample: "subfinder -d DOMAIN -silent" },
  { name: "sqlmap", role: "注入验证", sample: "sqlmap -u URL --batch --level 3" },
  { name: "suo5", role: "内网隧道", sample: "suo5 -t http://WEBSHELL" },
];

const PATH_DIRS = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
const EXTRA_DIRS = [
  process.env.DSH_TOOLS_DIR ?? "",
  "D:\\tools\\redteam",
  "C:\\Program Files (x86)\\Nmap",
  "C:\\Program Files\\Nmap",
  path.join(process.env.USERPROFILE ?? process.env.HOME ?? "", "tools", "redteam"),
  path.join(process.env.LOCALAPPDATA ?? "", "Programs", "Python", "Python314", "Scripts"),
].filter(Boolean);

export function which(binary) {
  for (const dir of [...PATH_DIRS, ...EXTRA_DIRS]) {
    for (const name of [binary, `${binary}.exe`, `${binary}.cmd`]) {
      try {
        const file = path.join(dir, name);
        if (fs.statSync(file).isFile()) return file;
      } catch {
        continue;
      }
    }
  }
  return "";
}

export function probeTools() {
  return TOOLS.map((tool) => ({ ...tool, path: which(tool.name) }));
}

export function toolboxSummary() {
  const tools = probeTools();
  return { total: tools.length, present: tools.filter((tool) => tool.path).length, tools };
}

export function runTool(name, target) {
  const tool = TOOLS.find((item) => item.name === name);
  if (!tool) return { ok: false, reason: "未知工具" };
  const binary = which(name);
  if (!binary) return { ok: false, reason: "未安装", command: tool.sample.replace("TARGET", target) };
  if (!target) return { ok: false, reason: "缺 TARGET", command: tool.sample };
  try {
    const output = execFileSync(binary, tool.sample.split(" ").slice(1).map((part) => part.replace("TARGET", target)), { encoding: "utf8", timeout: 120000, stdio: ["ignore", "pipe", "ignore"] });
    return { ok: true, command: tool.sample.replace("TARGET", target), output: output.slice(0, 4000) };
  } catch (error) {
    return { ok: false, reason: String(error?.message ?? error), command: tool.sample.replace("TARGET", target) };
  }
}
