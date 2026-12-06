import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { execFileSync } from "node:child_process";

const root = path.dirname(decodeURIComponent(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")));
const repoName = "context-compact";
const CANDIDATES = [process.env.GIT_BIN, "D:/tools/PortableGit/cmd/git.exe", "C:/Program Files/Git/cmd/git.exe", "git"].filter(Boolean);

function findGit() {
  for (const candidate of CANDIDATES) {
    try {
      execFileSync(candidate, ["--version"], { stdio: "ignore" });
      return candidate;
    } catch {
      continue;
    }
  }
  return "";
}

const GIT_BIN = findGit();
if (!GIT_BIN) {
  console.error("找不到 git。设 GIT_BIN 指向 git.exe 再跑。");
  process.exit(2);
}

function git(args, options = {}) {
  return execFileSync(GIT_BIN, args, { cwd: root, encoding: "utf8", stdio: options.quiet ? ["ignore", "pipe", "ignore"] : "inherit" });
}

async function ask(question, fallback) {
  if (fallback) return fallback;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(question)).trim();
  rl.close();
  return answer;
}

const token = process.env.GHTOKEN ?? (await ask("Personal Access Token（repo 权限）：", ""));
if (!token) {
  console.error("缺 token");
  process.exit(2);
}

console.log("[0/5] 识别账号");
let user = process.env.GHUSER ?? "";
if (!user) {
  const me = await fetch("https://api.github.com/user", { headers: { Authorization: "token " + token, "User-Agent": "context-compact" } });
  const body = await me.json().catch(() => ({}));
  user = body.login ?? "";
  console.log("  " + (user ? "账号：" + user : "识别失败：" + me.status));
}
if (!user) process.exit(3);

const mail = process.env.GHEMAIL ?? user + "@users.noreply.github.com";
git(["config", "user.name", user]);
git(["config", "user.email", mail]);

console.log("[1/5] 创建远程仓库");
const response = await fetch("https://api.github.com/user/repos", {
  method: "POST",
  headers: { Authorization: "token " + token, Accept: "application/vnd.github+json", "User-Agent": user },
  body: JSON.stringify({ name: repoName, description: "上下文压缩：按需投递章节段，降低长会话上下文占用", private: false }),
});
const payload = await response.json().catch(() => ({}));
if (response.status === 201) console.log("  已创建");
else if (response.status === 422 && JSON.stringify(payload).includes("already exists")) console.log("  仓库已存在，继续");
else if (response.status === 401) {
  console.error("  token 无效或过期");
  process.exit(4);
} else console.log("  返回 " + response.status + " " + (payload.message ?? ""));

console.log("[2/5] 设置远程");
try {
  git(["remote", "remove", "origin"], { quiet: true });
} catch {
  console.log("  无旧远程");
}
git(["remote", "add", "origin", "https://" + user + ":" + token + "@github.com/" + user + "/" + repoName + ".git"]);

console.log("[3/5] 提交");
try {
  git(["add", "-A"]);
  git(["commit", "-m", "context-compact: 上下文压缩插件"], { quiet: true });
  console.log("  已提交");
} catch {
  console.log("  无新改动，跳过");
}

console.log("[4/5] 推送");
git(["branch", "-M", "main"]);
try {
  git(["push", "-u", "origin", "main"]);
} catch {
  console.error("  推送失败");
  try {
    git(["remote", "remove", "origin"], { quiet: true });
  } catch {
    console.log("  远程未清理");
  }
  process.exit(5);
}

console.log("[5/5] 清除 token");
git(["remote", "set-url", "origin", "https://github.com/" + user + "/" + repoName + ".git"]);

const digest = execFileSync("certutil", ["-hashfile", path.join(root, "MANIFEST.json"), "SHA256"], { encoding: "utf8" })
  .split("\n")
  .map((line) => line.replace(/\s/g, ""))
  .find((line) => /^[0-9a-f]{64}$/i.test(line)) ?? "";

console.log("\n完成：https://github.com/" + user + "/" + repoName);
console.log("包摘要：" + digest);
