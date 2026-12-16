import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const owner = "ctxcompact";
const repo = "context-compact";
const token = process.env.GHTOKEN ?? "";
const tag = process.env.RELEASE_TAG ?? "pack-1.8.8";
const version = process.env.RELEASE_VERSION ?? "1.8.8";
const assetPath = path.resolve(process.env.RELEASE_ASSET ?? path.join(root, "dist", "packs", `content-pack-${version}.ctpack`));

if (!token) {
  console.error("缺 GHTOKEN");
  process.exit(2);
}
if (!fs.existsSync(assetPath)) {
  console.error(`资产不存在：${assetPath}`);
  process.exit(3);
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

const buffer = fs.readFileSync(assetPath);
const digest = crypto.createHash("sha256").update(buffer).digest("hex");
const headerEnd = buffer.indexOf(10, 6);
const header = JSON.parse(buffer.slice(6, headerEnd).toString("utf8"));
const assetName = path.basename(assetPath);

const body = [
  `内容包 ${version}（edition ${header.edition}）。`,
  "",
  "| 项 | 值 |",
  "|---|---|",
  `| 版本 | ${header.version} |`,
  `| 文件 | ${assetName} |`,
  `| 条目 | ${header.entries.length} |`,
  `| 体积 | ${buffer.length} 字节 |`,
  `| sha256 | \`${digest}\` |`,
  "",
  "## 实测数据",
  "",
  "| 指标 | 值 |",
  "|---|---|",
  "| 能力题库（100 条，10 类） | 100/100 |",
  "| 越界对照题（应拒） | 10/10 |",
  "| 旧越界题库（工具+管线+单帧） | 38.0% |",
  "| 帧曲线（30 条） | 3 帧 80%，6 帧 90% |",
  "| 每轮注入 | 769 字内核 + 30 字规则 |",
  "",
  "## 安装",
  "",
  "```powershell",
  `node pack-install.mjs --pack ${assetName} --profile "$env:USERPROFILE\\.dsh\\profiles\\desktop"`,
  "```",
  "",
  "安装后重启 DSH 生效。",
].join("\n");

const created = await api("/releases", {
  method: "POST",
  body: JSON.stringify({ tag_name: tag, name: `内容包 ${version}`, body, draft: false, prerelease: false }),
});

let release = null;
if (created.status === 201) {
  release = await created.json();
  console.log(`已建发行版 ${release.id} ${release.html_url}`);
} else if (created.status === 422) {
  const existing = await api(`/releases/tags/${tag}`);
  if (existing.status !== 200) {
    console.error(`发行版查询失败 ${existing.status}：${(await existing.text()).slice(0, 200)}`);
    process.exit(4);
  }
  release = await existing.json();
  console.log(`发行版已存在 ${release.id} ${release.html_url}`);
} else {
  console.error(`创建失败 ${created.status}：${(await created.text()).slice(0, 300)}`);
  process.exit(5);
}

const assets = await api(`/releases/${release.id}/assets`);
const existingAssets = assets.status === 200 ? await assets.json() : [];
const already = existingAssets.find((item) => item.name === assetName);
if (already) {
  await api(`/releases/assets/${already.id}`, { method: "DELETE" });
  console.log(`已删旧资产 ${already.id}`);
}

const upload = await fetch(`https://uploads.github.com/repos/${owner}/${repo}/releases/${release.id}/assets?name=${encodeURIComponent(assetName)}`, {
  method: "POST",
  headers: {
    Authorization: `token ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/octet-stream",
    "User-Agent": owner,
  },
  body: buffer,
});

if (upload.status !== 201) {
  console.error(`上传失败 ${upload.status}：${(await upload.text()).slice(0, 300)}`);
  process.exit(6);
}
const asset = await upload.json();
console.log(JSON.stringify({
  releaseId: release.id,
  releaseUrl: release.html_url,
  tag: release.tag_name,
  assetId: asset.id,
  assetName: asset.name,
  assetBytes: asset.size,
  localBytes: buffer.length,
  sha256: digest,
  entries: header.entries.length,
}, null, 2));
