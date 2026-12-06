# 内容包（.ctpack）

插件把提示词资产放在 `prompts/`：一份内核、一份目录、一份索引、若干章节、若干领域卡。换一套资产不用重装插件，用内容包覆盖。

默认包只有两份章节段（`delivery-long`、`code-handoff`）。不装任何内容包，插件照常工作。

## 应用内容包

```bash
node pack-install.mjs --pack <文件.ctpack> --profile "%USERPROFILE%\.dsh\profiles\desktop"
node pack-verify.mjs
```

| 选项 | 作用 |
|---|---|
| `--pack <文件>` | 内容包路径，必填 |
| `--profile <目录>` | DSH profile 目录，默认 `%USERPROFILE%\.dsh\profiles\desktop` |
| `--dry` | 只打印将写入的文件，不改磁盘 |
| `--rollback` | 恢复最近一次应用前的 `prompts/` 与 `MANIFEST.json` |

应用过程：校验包内每个文件的 sha256 → 被覆盖的原文件复制到 `packs/backup-<时间戳>/` → 写入新文件 → 重算 `MANIFEST.json` → 写 `packs/applied.json` 记录版本与包哈希。`--rollback` 从最近的 `packs/backup-*` 还原，并删掉包里新增、原来没有的文件。

## 内容包格式

```
"CTPK1\n"                     5 字节魔数
{"format":"ctpack/1",...}\n   一行 JSON 头部：edition、version、createdAt、entries[]
<gzip 正文>                    正文是 JSON：{"format":"ctpack/1","payload":{"prompts/kernel.bin":"<base64>",...}}
```

头部明文可读，用来在解包前核对版本与文件清单。正文单层 gzip。

## 自制内容包

```bash
node make-pack.mjs --root . --include prompts,lib,index.js --version 1.0.0 --edition standard --out my-pack.ctpack
```

| 选项 | 默认 | 作用 |
|---|---|---|
| `--root` | 无 | 插件目录，包内路径保持原样（推荐） |
| `--include` | `prompts,lib,index.js` | 逗号分隔的包含项，目录递归、单文件直取 |
| `--src` | `prompts` | 旧用法：打包单个目录，路径加 `--prefix` 前缀 |
| `--version` | `1.0.0` | 版本号，写进头部 |
| `--edition` | `standard` | 包名，写进头部与 `MANIFEST.json` |
| `--prefix` | 源目录名 | 旧用法下的包内前缀 |
| `--out` | `payload-<版本>.ctpack` | 输出文件 |
| `--force` | 关 | 目标存在时覆盖 |

包内只收三类路径：`prompts/`、`lib/`、`index.js`。资产层放 `prompts/`；要连代码层一起换，把 `lib/` 与 `index.js` 也打进包。

源目录里放什么，包内就是什么。内核固定为 `kernel.bin`，索引固定为 `index.bin`，章节放 `chapters/NN.bin`，领域卡放 `rules/NN.bin`。索引里每条 `file` 字段与章节文件名对应，字数写进 `chars` 字段，`check.mjs` 会逐条比对。

## 安全边界

- 只接受 `prompts/`、`lib/`、`index.js` 三类路径；含 `..`、反斜杠或绝对路径的条目直接拒绝，退出码 3。
- 每个文件按头部记录的 sha256 校验，任一不符整包拒绝。
- 路径与校验和都在解包后、落盘前检查，失败不产生任何文件。
- `--rollback` 只认本插件目录内的 `prompts.pre-*`，不碰插件目录外的路径。

## 校验

应用后跑 `node pack-verify.mjs`。它按 `MANIFEST.json` 逐文件比对哈希，再核对内核字数、章节数、领域卡数、索引指向的文件是否存在，任一不符以退出码 1 结束。
