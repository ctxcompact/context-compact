const token = (process.env.GH_TOKEN ?? "").trim();
const owner = process.env.REPO_OWNER ?? "ctxcompact";
const repo = process.env.REPO_NAME ?? "context-compact";
const API = "https://api.github.com";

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
      "user-agent": "context-compact-token-check",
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
  return { status: response.status, accepted: response.headers.get("x-accepted-github-permissions"), data };
};

const user = await call("GET", "/user");
const login = user.status === 200 ? user.data.login : "(读不到)";
const repoInfo = await call("GET", `/repos/${owner}/${repo}`);
const blob = await call("POST", `/repos/${owner}/${repo}/git/blobs`, { content: "cHJvYmU=", encoding: "base64" });

const rows = [
  ["账号", `${user.status}  ${login}`],
  ["仓库读取", `${repoInfo.status}  ${repoInfo.status === 200 ? repoInfo.data.full_name : repoInfo.data.message ?? ""}`],
  ["内容写入", `${blob.status}  ${blob.status === 201 ? "可写" : blob.data.message ?? ""}`],
  ["缺的权限", blob.status === 201 ? "无" : blob.accepted ?? "(未返回)"],
];

for (const [name, value] of rows) console.log(`${name}\t${value}`);
console.log(blob.status === 201 ? "结论\t可以推送" : "结论\t还不能推送：把 token 的 Contents 改成 Read and write");
process.exit(blob.status === 201 ? 0 : 1);
