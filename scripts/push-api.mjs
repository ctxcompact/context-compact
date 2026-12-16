import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const pack = path.join(root, "dist", "full-public");
const owner = "ctxcompact";
const repo = "context-compact-full";
const token = process.env.GHTOKEN ?? "";
const branch = "main";

if (!token) {
  console.error("缺 GHTOKEN");
  process.exit(2);
}

const api = (suffix, init = {}) => fetch(`https://api.github.com/repos/${owner}/${repo}${suffix}`, {
  ...init,
  headers: {
    Authorization: `token ${token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": owner,
    "Content-Type": "application/json",
    ...(init.headers ?? {}),
  },
});

function collect(dir, base = "") {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git") continue;
    const rel = path.posix.join(base, entry.name);
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collect(full, rel));
    else out.push({ rel, full });
  }
  return out;
}

let parent = "";
const head = await api(`/git/ref/heads/${branch}`);
if (head.status === 200) {
  const body = await head.json();
  parent = body.object?.sha ?? "";
  console.log(`已有提交 ${parent}`);
} else {
  const seed = Buffer.from("# context-compact-full\n\nDSH 策略插件完整版。\n").toString("base64");
  const init = await api("/contents/README.md", { method: "PUT", body: JSON.stringify({ message: "init", content: seed }) });
  if (init.status !== 201) {
    console.error(`初始化失败 ${init.status}：${(await init.text()).slice(0, 200)}`);
    process.exit(3);
  }
  const body = await init.json();
  parent = body.commit?.sha ?? "";
  console.log(`初始化提交 ${parent}`);
}

const files = collect(pack);
console.log(`文件 ${files.length} 个`);

const tree = [];
for (const file of files) {
  const content = fs.readFileSync(file.full).toString("base64");
  const response = await api("/git/blobs", { method: "POST", body: JSON.stringify({ content, encoding: "base64" }) });
  const blob = await response.json();
  if (!blob.sha) {
    console.error(`blob 失败 ${file.rel}：${JSON.stringify(blob).slice(0, 160)}`);
    process.exit(4);
  }
  tree.push({ path: file.rel, mode: "100644", type: "blob", sha: blob.sha });
}
console.log(`blob ${tree.length} 个`);

const treeResponse = await api("/git/trees", { method: "POST", body: JSON.stringify({ tree }) });
const treeBody = await treeResponse.json();
if (!treeBody.sha) {
  console.error(`tree 失败：${JSON.stringify(treeBody).slice(0, 200)}`);
  process.exit(5);
}

const commitResponse = await api("/git/commits", {
  method: "POST",
  body: JSON.stringify({ message: "context-compact-full: 策略完整版 1.0.0", tree: treeBody.sha, parents: parent ? [parent] : [] }),
});
const commit = await commitResponse.json();
if (!commit.sha) {
  console.error(`commit 失败：${JSON.stringify(commit).slice(0, 200)}`);
  process.exit(6);
}
console.log(`commit ${commit.sha}`);

const refResponse = await api(`/git/refs/heads/${branch}`, { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: true }) });
const refBody = await refResponse.json();
if (refBody.ref) console.log(`ref ${refBody.ref}`);
else {
  const created = await api("/git/refs", { method: "POST", body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: commit.sha }) });
  const createdBody = await created.json();
  console.log(createdBody.ref ? `ref ${createdBody.ref}` : `ref 失败：${JSON.stringify(createdBody).slice(0, 200)}`);
}

console.log(`\n完成：https://github.com/${owner}/${repo}/tree/${branch}`);
