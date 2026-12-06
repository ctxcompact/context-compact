# context-compact

DSH 插件。按话题投递章节段，每轮只注入一份短内核，降低长会话的上下文占用。

## 装完的效果

| 层 | 内容 | 字数 |
|---|---|---|
| 内核段 | 每轮注入一份压缩策略：交付、密度、证据、形状、记账 | 251 |
| 章节段 | 命中关键词才投，单轮上限 36,000 字、3 章 | 按需 |
| 目录段 | 首轮且未命中时投章节索引 | 169 字节 |
| 尾锚段 | 一句任务边界说明 | 35 |
| 装配层 | 按文本去重（默认关）、锁定内核与尾锚段序、缺失时补回 | — |

插件只改系统提示词的组装：不注册模型流钩子、不改历史消息、不发网络请求、不删除宿主段落。短会话会净亏（内核每轮都注入），一两轮就结束的对话不建议装。

## 安装

```bash
node install.mjs --dry
node install.mjs --profile "%USERPROFILE%\.dsh\profiles\desktop"
```

已有同名目录时必须加 `--force` 才会覆盖；`--profile` 指向的目录里必须存在 `cordis.patch.yml`，否则拒绝执行。卸载：`node install.mjs --uninstall --profile <同上>`。残留清理：`--purge` 清 `.bak-`/`.removed-` 目录，`--purge-backups` 连备份目录一起清。

装完重启 DSH。安装会一并复制 `MANIFEST.json`，并对复制结果做 sha256 比对；七项功能自检要另跑 `node check.mjs`。`--dry` 只用 `accessSync` 检查写权限，不落任何文件。

## 内容包（可选）

提示词资产放在 `prompts/`，换一套资产不用重装插件：

```bash
node pack-install.mjs --pack <文件.ctpack> --profile "%USERPROFILE%\.dsh\profiles\desktop"
node pack-verify.mjs
```

`--rollback` 恢复应用前的资产。默认包是两份章节段（delivery-long、code-handoff），不装内容包也能用。格式与自制方法见 `PACKS.md`。

## 用法

| 命令 | 作用 |
|---|---|
| `/ctx` | 看字数与计数 |
| `/ctx shelf` | 书架档（唯一档位） |
| `/ctx reload` | 重读资源 |
| `/ctx reset` | 清空投递记录 |
| `/ctx backup` / `backups` / `rollback` | 备份与回滚提示词资产 |

工具 `ctx_audit`：`profile` 看统计与失败记录，`export` 导出路由日志，`snapshot` / `backups` / `rollback` 管备份。

备份目录在 `%USERPROFILE%\.dsh\backups\context-compact`，不在插件目录内，卸载插件不会连带删除。

## 配置

`cordis.patch.yml` 里改：

| 键 | 默认 | 作用 |
|---|---|---|
| `enabled` | true | 总开关 |
| `kernelProfile` | shelf | 只有 shelf |
| `library.enabled` | true（yml） | 章节路由开关 |
| `library.maxChapters` | 3 | 单轮最多投几章 |
| `library.maxChars` | 36000 | 单轮章节字数上限 |
| `library.repeatAfter` | 3 | 同章几轮内不重投 |
| `library.catalogOnMissOnly` | true | 目录只在未命中时投 |
| `dedupe` | false | 按文本去重，默认关 |

代码内后备默认：`kernelProfile` 缺省 `shelf`，`maxChapters` 缺省 3，`library.enabled` 缺省关闭，以 yml 为准。

## 自检

```bash
node check.mjs
```

七项：内核可读、索引可解析、章节文件齐全、字数与索引一致、路由命中、日常不误伤、校验和一致。

## 目录

```
index.js           插件入口（系统提示词组装）
lib/               装配、路由、资源读取、备份
prompts/           内核、尾锚、目录、索引、章节（gzip）
docs/SPEC.md       格式与预算
docs/DESIGN.md     设计取舍
```

## 校验

装前跑 `node check.mjs`，它会打印 8 项结果与一行包摘要。把摘要与 Release 说明里公布的值对照，一致才装。

## 隐私

- 运行时只读最近一条用户消息做关键词匹配，不落盘、不写日志文件。
- 路由记录只留轮次、章节 ID、字数，内存最多 50 条；不记时间戳，不发往任何地方。
- 不需要记录时在 yml 里写 `library: { routeLog: false }`。

## 来源核验

包内 `SHA256SUMS.txt` 是逐文件哈希，`check.mjs` 末尾打印「包摘要」。把包摘要贴到发布页；别人装前跑一次 `check.mjs` 比对，就能发现整包被换。

## 许可

MIT，见 `LICENSE`。
