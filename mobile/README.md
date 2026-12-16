# 手机版

同一份内核与章节的浏览器版，手机打开即用，离线可读。

## 打开

在线：https://ctxcompact.github.io/context-compact/mobile/

本地：直接用浏览器打开 `index.html`（无需服务器）。

## 安装

Android Chrome 打开本页，菜单选「安装应用」或「添加到主屏幕」。iOS Safari 分享菜单选「添加到主屏幕」。图标 180 / 192 / 512 已内置。

## 能做什么

| 区块 | 内容 |
|---|---|
| 内核 | 796 字全文，一键复制 |
| 章节 | 11 章，按需展开与复制 |
| 规则 | 52 条，带关键词标签 |
| 试跑 | 填接口地址、密钥、模型，带上内核直接发请求 |

试跑面板只做一件事：把内核作为 system 消息，连同你的问题发到 OpenAI 兼容端点，显示回复。地址与密钥存在浏览器 localStorage，不上传。

## 离线

`sw.js` 用 CacheStorage 缓存三份文件：`index.html`、`manifest.webmanifest`、`./`。首次打开后断网仍可用；点浏览器菜单「添加到主屏幕」可当独立应用。

## 构建

```bash
node scripts/build-mobile.mjs
```

产物：`mobile/index.html`（单文件，约 129 KB）、`mobile/manifest.webmanifest`、`mobile/sw.js`。

## 部署

仓库已开启 GitHub Pages（分支 `main`，根目录），路径 `/mobile/` 即本页。

```bash
# 改完后重新生成并推送
node scripts/build-mobile.mjs
node scripts/publish-fast.mjs
```

Pages 构建约 1 分钟，之后 https://ctxcompact.github.io/context-compact/mobile/ 自动更新。

## 边界

- 只做展示与转发，不存对话、不存密钥到服务端。
- 试跑走你自己的接口，配额与计费由该接口承担。
