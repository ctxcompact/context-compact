import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const pack = path.join(root, "dist", "public");
const owner = "ctxcompact";
const repo = "context-compact";
const token = process.env.GHTOKEN ?? "";
const branch = "main";

if (!token) {
  console.error("缺 GHTOKEN");
  process.exit(2);
}

const api = (suffix, init = {}) =>
  fetch(`https://api.github.com/repos/${owner}/${repo}${suffix}`, {
    ...init,
    headers: {
      Authorization: `token ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": owner,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });

function collect(directory, base = "") {
  const out = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === ".git") continue;
    const relative = base ? `${base}/${entry.name}` : entry.name;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) out.push(...collect(full, relative));
    else out.push({ relative, full });
  }
  return out;
}

function blobTree(relative) {
  return { path: relative.split(path.sep).join("/"), mode: "100644", type: "blob" };
}

let parent = "";
const head = await api(`/git/ref/heads/${branch}`);
if (head.status === 200) {
  const body = await head.json();
  parent = body.object?.sha ?? "";
  console.log(`已有提交 ${parent}`);
} else {
  console.error(`取 ref 失败 ${head.status}：${(await head.text()).slice(0, 200)}`);
  process.exit(3);
}

const files = collect(pack);
console.log(`文件 ${files.length} 个`);

const tree = [];
for (const file of files) {
  const content = fs.readFileSync(file.full).toString("base64");
  const response = await api("/git/blobs", { method: "POST", body: JSON.stringify({ content, encoding: "base64" }) });
  const blob = await response.json();
  if (!blob.sha) {
    console.error(`blob 失败 ${file.relative}：${JSON.stringify(blob).slice(0, 160)}`);
    process.exit(4);
  }
  tree.push({ ...blobTree(file.relative), sha: blob.sha });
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
  body: JSON.stringify({
    message: `context-compact 1.0.0: 增加内容包槽位（pack-install / pack-verify / make-pack）`,
    tree: treeBody.sha,
    parents: parent ? [parent] : [],
  }),
});
const commit = await commitResponse.json();
if (!commit.sha) {
  console.error(`commit 失败：${JSON.stringify(commit).slice(0, 200)}`);
  process.exit(6);
}
console.log(`commit ${commit.sha}`);

const refResponse = await api(`/git/refs/heads/${branch}`, {
  method: "PATCH",
  body: JSON.stringify({ sha: commit.sha, force: true }),
});
const refBody = await refResponse.json();
console.log(refBody.ref ? `ref ${refBody.ref}` : `ref 失败：${JSON.stringify(refBody).slice(0, 200)}`);

const manifest = JSON.parse(fs.readFileSync(path.join(pack, "MANIFEST.json"), "utf8"));
console.log(`\n完成：https://github.com/${owner}/${repo}/tree/${branch}`);
console.log(`文件 ${Object.keys(manifest.sha256).length} 项进清单，内核 ${manifest.kernelChars} 字`);
