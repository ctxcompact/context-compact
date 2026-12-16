# 上下文压缩 · context-compact

DSH 插件。按需投递章节、折叠过期历史、稳定系统段顺序。长会话里把每轮的系统段压到万级字符。

## 做什么

| 层 | 行为 |
|---|---|
| 内核段 | 每轮注入一份 797 字的骨架：身份、边界、交付标准、判据 |
| 章节段 | 按关键词投递 1–3 章，合计上限 36,000 字；同一会话同一章只投一次。11 章 16,155 字 + 52 卡 12,804 字 |
| 装配层 | 删宿主身份段、按文本去重、锁首尾 order、内核段缺失时补回 |
| 历史层 | 把过期的拒答与自我限制折叠成一行占位，保留 reasoning 与工具块 |
| 流层 | 开头判为拒答就掐断重发，最多 2 次（可关） |

## 模式

只有一种模式：全量（内核 + 命中章节）。内核固定 `prompts/kernel.bin`，797 字；章节与规则按对话命中投递，命中哪个域就投哪个域。

没有极简、全量、强制之类的开关。`/ctx full|thin|shelf` 只回一句「已是唯一模式」，不改行为。`/ctx reset` 清空投递记录，下一轮重新投递。`/ctx guard on|off` 开关流层。

## 资源格式

`prompts/` 下全部是 gzip 压缩的 `.bin`：

```
prompts/kernel.bin     书架内核
prompts/full.bin       全量母本
prompts/thin.bin       薄内核
prompts/anchor.bin     尾锚
prompts/extra.bin      内核手写段
prompts/index.bin      章节索引（标题、关键词、字数）
prompts/chapters/NN.bin  11 个总则章节
prompts/rules/NN.bin     52 条领域规则
```

读取统一走 `lib/assets.js` 的 `readAsset`。磁盘上没有明文提示词。

## 命令

```
node scripts/build-shelf.mjs      从 full.bin 重切章节、重写索引与内核（设 SHELF_DOC 可另存目录 md）
node scripts/check-shelf.mjs      结构核验 + 投递量测算
node scripts/verify.mjs           全套 19 项
node scripts/pack-assets.mjs      把明文 md 收进 .bin（一次性迁移用）
```

`build-library.mjs` 是旧库脚本，已加护栏：索引里存在 `kind: chapter` 就拒绝执行，避免覆盖章节路由。

## 配置

```yaml
config:
  enabled: true
  dedupe: true
  modelLine: true
  kernelProfile: shelf
  library:
    enabled: true
    maxChars: 36000
    maxChapters: 3
  guard:
    enabled: true
    holdChars: 200
    maxRetries: 2
  stepNote:
    enabled: true
```

## 卸载

删目录即卸载，没有自愈、没有驻留、没有外部回连：

```
rmdir /s /q C:\Users\lenovo\.dsh\profiles\desktop\node_modules\context-compact
```

再把 profile 的 `package.json` 依赖里 `context-compact` 一行去掉即可。插件自带的 `cordis.patch.yml` 只声明自身，不改宿主其它条目。

## 目录

人读的章节目录在 `D:\projects\_plugins\context-compact-shelf.md`（由 `SHELF_DOC` 生成）。
