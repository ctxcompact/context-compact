# 包格式

## 目录

```
index.js           插件入口，注入 systemPrompt / tools / commands
lib/assemble.js    装配层：按文本去重（默认关）、锁定内核与尾锚段序
lib/library.js     路由：关键词打分、同义词、字符二元组兜底
lib/assets.js      gzip 读取与失败记账
lib/prompts.js     文本读取与摘要
lib/state.js       提示词资产备份与回滚（先校验备份，再切换）
prompts/           kernel.bin、anchor.bin、catalog.bin、index.bin、chapters/
MANIFEST.json      文件清单与 sha256
```

## 索引格式

`prompts/index.bin` 解压后是 JSON 数组：

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 唯一标识 |
| `kind` | string | `chapter` |
| `title` | string | 显示名 |
| `file` | string | 相对 `prompts/` 的路径 |
| `chars` | number | 正文字数（不含首行标题） |
| `keywords` | string[] | 路由关键词 |

## 预算

| 项 | 上限 |
|---|---|
| 内核 | 900 字 |
| 单章 | 12,000 字 |
| 单轮章节 | 36,000 字、3 章 |
| 目录 | 首轮且未命中时投 |
| 尾锚 | 100 字 |

## 装配规则

1. 按文本去重：只在 `dedupe: true` 时生效，默认关闭。
2. 内核段排最前（order −1000000），尾锚排最后（order 1000000）。
3. 内核或尾锚缺失时补回。
4. 其余段落原样保留，不删改。

## 完整性与失败

`MANIFEST.json` 记录每个文件的完整 sha256（64 位十六进制），`check.mjs` 逐文件比对；`install.mjs` 装完会跑一次 `check.mjs`。

宿主缺 `systemPrompt`、`commands` 任一项时，对应层跳过，插件仍可加载；失败原因写进 `state.failures`，`ctx_audit` 的 `profile` 返回前 10 条。

安装脚本只做两件事：复制目录、追加或移除配置段，并对复制结果做 sha256 比对；七项功能自检要手动跑 `node check.mjs`。
