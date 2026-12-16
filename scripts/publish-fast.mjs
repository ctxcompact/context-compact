import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const API = "https://api.github.com";
const repoRoot = path.resolve(path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
const token = (process.env.GH_TOKEN ?? "").trim() || fs.readFileSync(path.join(os.homedir(), ".dsh", "github-token.txt"), "utf8").trim();
const args = process.argv.slice(2);
const message = args.indexOf("--message") >= 0 ? args[args.indexOf("--message") + 1] : "release 1.9.8";
const repoName = "context-compact";
const branch = "main";

const call = async (method, url, body) => {
  const response = await fetch(`${API}${url}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "context-compact-publish-fast",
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

const blobSha = (buffer) => crypto.createHash("sha1").update(`blob ${buffer.length}\0`).update(buffer).digest("hex");

const user = await call("GET", "/user");
if (user.status !== 200) {
  console.error(`令牌不可用：HTTP ${user.status}`);
  process.exit(3);
}
const owner = user.data.login;

const headRef = await call("GET", `/repos/${owner}/${repoName}/git/ref/heads/${branch}`);
const headSha = headRef.status === 200 ? headRef.data.object.sha : "";
const headTreeMap = new Map();
if (headSha) {
  const headCommit = await call("GET", `/repos/${owner}/${repoName}/git/commits/${headSha}`);
  const headTree = await call("GET", `/repos/${owner}/${repoName}/git/trees/${headCommit.data.tree.sha}?recursive=1`);
  for (const entry of headTree.data.tree ?? []) {
    if (entry.type === "blob") headTreeMap.set(entry.path, entry.sha);
  }
}

const files = walk(repoRoot).sort().map((relative) => {
  const content = fs.readFileSync(path.join(repoRoot, relative));
  return { path: relative, content, sha: blobSha(content) };
});

const tree = [];
let uploaded = 0;
let reused = 0;
for (const file of files) {
  const remoteSha = headTreeMap.get(file.path);
  if (remoteSha === file.sha) {
    tree.push({ path: file.path, mode: "100644", type: "blob", sha: file.sha });
    reused += 1;
    continue;
  }
  const blob = await call("POST", `/repos/${owner}/${repoName}/git/blobs`, {
    content: file.content.toString("base64"),
    encoding: "base64",
  });
  if (blob.status !== 201) {
    console.error(`上传失败 ${file.path}：HTTP ${blob.status}`);
    process.exit(5);
  }
  tree.push({ path: file.path, mode: "100644", type: "blob", sha: blob.data.sha });
  uploaded += 1;
}

const rootCommitMode = true;

const treeResult = await call("POST", `/repos/${owner}/${repoName}/git/trees`, { tree });
if (treeResult.status !== 201) {
  console.error(`建树失败：HTTP ${treeResult.status} ${JSON.stringify(treeResult.data).slice(0,300)}`);
  process.exit(6);
}

const commit = await call("POST", `/repos/${owner}/${repoName}/git/commits`, {
  message,
  tree: treeResult.data.sha,
  parents: rootCommitMode ? [] : (headSha ? [headSha] : []),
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

console.log(`已推送 ${owner}/${repoName}@${branch}`);
console.log(`提交 ${commit.data.sha}`);
console.log(`文件 ${files.length}｜上传 ${uploaded}｜复用 ${reused}`);
console.log(`仓库 https://github.com/${owner}/${repoName}/tree/${branch}`);
