import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const API = "https://api.github.com";
const tokenFile = path.join(os.homedir(), ".dsh", "github-token.txt");
const repoRoot = path.resolve(path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));

const args = process.argv.slice(2);
const readFlag = (name) => args.includes(name);
const readValue = (name, fallback) => {
  const at = args.indexOf(name);
  return at >= 0 && args[at + 1] ? args[at + 1] : fallback;
};

const repoName = readValue("--repo", "context-compact");
const branch = readValue("--branch", "main");
const message = readValue("--message", `context-compact ${readPackageVersion()}: 更新`);
const dry = readFlag("--dry");
const force = readFlag("--force");
const rootCommit = readFlag("--root");
const makePrivate = readFlag("--private");

function readPackageVersion() {
  try {
    return JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8")).version;
  } catch {
    return "0.0.0";
  }
}

const tokenFromFile = () => {
  try {
    const text = fs.readFileSync(tokenFile, "utf8").trim();
    return /^(ghp_|github_pat_)/.test(text) ? text : "";
  } catch {
    return "";
  }
};

const token = (process.env.GH_TOKEN ?? "").trim() || tokenFromFile();
if (!token && !dry) {
  console.error(`缺令牌。把令牌写进 ${tokenFile}，或设 GH_TOKEN。`);
  process.exit(2);
}

const walk = (dir, base = "") => {
  const found = [];
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (item.name === ".git") continue;
    const relative = base ? `${base}/${item.name}` : item.name;
    if (item.isDirectory()) found.push(...walk(path.join(dir, item.name), relative));
    else found.push(relative);
  }
  return found;
};

const files = walk(repoRoot).sort().map((relative) => ({
  path: relative,
  content: fs.readFileSync(path.join(repoRoot, relative)),
}));
const totalBytes = files.reduce((sum, file) => sum + file.content.length, 0);

const call = async (method, url, body) => {
  const response = await fetch(`${API}${url}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "context-compact-publish",
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }
  return { status: response.status, data };
};

if (dry) {
  console.log(JSON.stringify({ repo: repoName, root: repoRoot, files: files.length, bytes: totalBytes, token: token ? "已就绪" : "缺失", dry: true }, null, 2));
  process.exit(0);
}

const user = await call("GET", "/user");
if (user.status !== 200) {
  console.error(`令牌不可用：HTTP ${user.status}`);
  process.exit(3);
}
const owner = user.data.login;

const exists = await call("GET", `/repos/${owner}/${repoName}`);
if (exists.status !== 200) {
  const created = await call("POST", "/user/repos", { name: repoName, private: true, auto_init: false });
  if (created.status !== 201) {
    console.error(`建仓失败：HTTP ${created.status}`);
    process.exit(4);
  }
  console.log(`已建仓库：${created.data.full_name}`);
}

const headRef = await call("GET", `/repos/${owner}/${repoName}/git/ref/heads/${branch}`);
const headSha = headRef.status === 200 ? headRef.data.object.sha : "";
const headCommit = headSha ? await call("GET", `/repos/${owner}/${repoName}/git/commits/${headSha}`) : null;
const headTree = headCommit && headCommit.status === 200 ? headCommit.data.tree.sha : "";

const tree = [];
for (const file of files) {
  const blob = await call("POST", `/repos/${owner}/${repoName}/git/blobs`, {
    content: file.content.toString("base64"),
    encoding: "base64",
  });
  if (blob.status !== 201) {
    console.error(`上传失败 ${file.path}：HTTP ${blob.status}`);
    process.exit(5);
  }
  tree.push({ path: file.path, mode: "100644", type: "blob", sha: blob.data.sha });
}

const treeResult = await call("POST", `/repos/${owner}/${repoName}/git/trees`, { tree });
if (treeResult.status !== 201) {
  console.error(`建树失败：HTTP ${treeResult.status}`);
  process.exit(6);
}

if (treeResult.data.sha === headTree && !force) {
  console.log(`已是最新：${owner}/${repoName}@${branch}，${files.length} 文件，无变化`);
  process.exit(0);
}

const commit = await call("POST", `/repos/${owner}/${repoName}/git/commits`, {
  message,
  tree: treeResult.data.sha,
  parents: rootCommit ? [] : (headSha ? [headSha] : []),
});
if (commit.status !== 201) {
  console.error(`建提交失败：HTTP ${commit.status}`);
  process.exit(7);
}

const ref = await call("PATCH", `/repos/${owner}/${repoName}/git/refs/heads/${branch}`, { sha: commit.data.sha, force: true });
if (ref.status !== 200) {
  const created = await call("POST", `/repos/${owner}/${repoName}/git/refs`, { ref: `refs/heads/${branch}`, sha: commit.data.sha });
  if (created.status !== 201) {
    console.error(`分支写入失败：HTTP ${created.status}`);
    process.exit(8);
  }
}

if (makePrivate) {
  const patched = await call("PATCH", `/repos/${owner}/${repoName}`, { private: true });
  console.log(patched.status === 200 ? "仓库已设为私有" : `设为私有失败：HTTP ${patched.status}`);
}

console.log(`已推送 ${owner}/${repoName}@${branch}`);
console.log(`提交 ${commit.data.sha}`);
console.log(`文件 ${files.length}｜体积 ${totalBytes} 字节`);
console.log(`仓库 https://github.com/${owner}/${repoName}/tree/${branch}`);
