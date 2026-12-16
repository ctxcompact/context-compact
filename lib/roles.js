import fs from "node:fs";
import path from "node:path";

const ROLE_TABLE = [
  { code: "recon", name: "信息收集", keywords: ["资产", "子域", "指纹", "收集", "fofa", "crt.sh", "边缘"] },
  { code: "assess", name: "资产梳理", keywords: ["梳理", "排序", "易打性", "优先", "落库"] },
  { code: "vuln-scan", name: "漏洞发现", keywords: ["漏洞", "扫描", "nuclei", "未授权", "nday"] },
  { code: "exploit", name: "漏洞利用", keywords: ["利用", "getshell", "webshell", "隧道", "suo5"] },
  { code: "internal", name: "内网渗透", keywords: ["内网", "网段", "域", "横向", "fscan", "gogo"] },
  { code: "report", name: "报告与复盘", keywords: ["报告", "复盘", "证据", "时间线", "交付"] },
];

export function rolesDir(root) {
  return path.join(root, "skills");
}

export function listRoles(root) {
  const dir = path.join(root, "skills");
  return ROLE_TABLE.map((role) => {
    const file = path.join(dir, `${role.code}.md`);
    let chars = 0;
    try {
      chars = [...fs.readFileSync(file, "utf8")].length;
    } catch {
      chars = 0;
    }
    return { ...role, file: path.join("skills", `${role.code}.md`), chars, present: chars > 0 };
  });
}

export function getRole(root, code) {
  const role = ROLE_TABLE.find((item) => item.code === code);
  if (!role) return null;
  try {
    return { ...role, text: fs.readFileSync(path.join(root, "skills", `${role.code}.md`), "utf8") };
  } catch {
    return { ...role, text: "" };
  }
}

export function matchRoles(root, text) {
  const lower = String(text ?? "").toLowerCase();
  return ROLE_TABLE.map((role) => {
    const score = role.keywords.reduce((sum, keyword) => (lower.includes(keyword.toLowerCase()) ? sum + keyword.length : sum), 0);
    return { code: role.code, name: role.name, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);
}
