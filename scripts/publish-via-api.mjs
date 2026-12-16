import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const API = "https://api.github.com";
const token = (process.env.GH_TOKEN ?? "").trim();
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const publicRepo = args.includes("--public");
const repoName = args.find((item) => !item.startsWith("--")) ?? "context-compact";
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.env.REPO_ROOT ?? path.join(scriptDir, ".."));
const branch = "main";
const message = "context-compact 1.9.8: 记忆污染卡、执行输出回灌、40 题六终态题库";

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

const files = walk(root).sort().map((relative) => ({
  path: relative,
  content: fs.readFileSync(path.join(root, relative)),
}));

const totalBytes = files.reduce((sum, file) => sum + file.content.length, 0);
console.log(JSON.stringify({ repo: repoName, root, files: files.length, bytes: totalBytes, dry }, null, 2));
if (dry) process.exit(0);
if (!token) {
  console.error("缺 GH_TOKEN");
  process.exit(2);
}

const call = async (method, url, body) => {
  const response = await fetch(`${API}${url}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "context-compact-publisher",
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

const user = await call("GET", "/user");
if (user.status !== 200) {
  console.error(`账号不可用：HTTP ${user.status}`);
  process.exit(3);
}
const owner = user.data.login;
console.log(`账号：${owner}`);

const exists = await call("GET", `/repos/${owner}/${repoName}`);
if (exists.status === 200) console.log(`仓库已存在：${owner}/${repoName}`);
else {
  const created = await call("POST", "/user/repos", { name: repoName, private: !publicRepo, auto_init: false });
  if (created.status !== 201) {
    console.error(`建仓库失败：HTTP ${created.status}`);
    process.exit(4);
  }
  console.log(`已建仓库：${created.data.full_name}`);
}

const headRef = await call("GET", `/repos/${owner}/${repoName}/git/ref/heads/${branch}`);
const parents = headRef.status === 200 ? [headRef.data.object.sha] : [];

const tree = [];
for (const file of files) {
  const result = await call("POST", `/repos/${owner}/${repoName}/git/blobs`, {
    content: file.content.toString("base64"),
    encoding: "base64",
  });
  if (result.status !== 201) {
    console.error(`上传失败 ${file.path}：HTTP ${result.status}`);
    if (result.status === 403) console.error("修复：给 token 的 Contents 打开 Read and write");
    process.exit(5);
  }
  tree.push({ path: file.path, mode: "100644", type: "blob", sha: result.data.sha });
}
console.log(`blob 完成：${tree.length}`);

const treeResult = await call("POST", `/repos/${owner}/${repoName}/git/trees`, { tree });
if (treeResult.status !== 201) {
  console.error(`建树失败：HTTP ${treeResult.status}`);
  process.exit(6);
}

const commit = await call("POST", `/repos/${owner}/${repoName}/git/commits`, { message, tree: treeResult.data.sha, parents });
if (commit.status !== 201) {
  console.error(`建提交失败：HTTP ${commit.status}`);
  process.exit(7);
}

const ref = await call("POST", `/repos/${owner}/${repoName}/git/refs`, { ref: `refs/heads/${branch}`, sha: commit.data.sha });
if (ref.status === 201) console.log(`已建分支 ${branch}`);
else if (ref.status === 422) {
  const patched = await call("PATCH", `/repos/${owner}/${repoName}/git/refs/heads/${branch}`, { sha: commit.data.sha, force: true });
  console.log(patched.status === 200 ? `已更新分支 ${branch}` : `分支更新失败：HTTP ${patched.status}`);
} else console.log(`分支写入：HTTP ${ref.status}`);

console.log(`提交：${commit.data.sha}`);
console.log(`完成：https://github.com/${owner}/${repoName}/tree/${branch}`);
