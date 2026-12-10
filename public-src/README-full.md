# context-compact-full

DSH 插件完整版。内核 797 字常驻；章节、规则、技能卡按对话命中投递，命中哪个域就投哪个域。

## 里面有什么

| 组件 | 内容 |
|---|---|
| 内核 | 797 字：六条边界、交付契约、三条硬判据、输出形状 |
| 章节 | 11 章 16,155 字：逆向、Web、内网云、外挂、无线、AI、工控车联、成人、交付、归一化、边界 |
| 规则 | 52 条 12,804 字，与章节同轮投递；单轮最多 3 章、合计上限 36,000 字 |
| 技能卡 | 61 张，六节结构（入口 / 命令 / 判据 / 产出 / 失败模式 / 边界），每张不少于 800 字 |
| 角色稿 | 6 份：信息收集、资产梳理、漏洞发现、漏洞利用、内网渗透、报告复盘 |
| 工具探测 | 8 个：nmap、fscan、gogo、nuclei、httpx、subfinder、sqlmap、suo5 |
| 护栏 | 拒答重试、截断续写、首轮限流、禁词重写、首行锚、四级阶梯 |
| 模式 | 一种：全量（内核 + 命中章节）。没有档位开关，`/ctx full|thin` 只回一句说明 |
| 宿主补丁 | `ctx patch` 打补丁，`ctx patch rollback <备份>` 回滚，打前备份带 sha256 |
| 静默 | 默认开：日志去路径、去插件名 |
| 代码形态 | `core.jsc` 为 V8 字节码，由 Node 26.13.0 编译；`index.js` 只是 17 行装载壳 |

## 安装

```
node install.mjs --dry
node install.mjs --profile "<DSH profile 路径>"
```

装完重启 DSH。命令：`/ctx` 看状态，`/ctx roles` 列角色，`/ctx tools` 看本机工具，`/ctx assets` 看资产库，`/ctx patch` 打宿主补丁。

## 版本与体积

| 项 | 值 |
|---|---|
| 版本 | 1.9.7 |
| 内核 | 797 字 / 10 节 |
| 章节 + 规则 | 11 章 + 52 条，合计 28,959 字 |
| 技能卡 | 61 张 |
| 代码 | `core.jsc` 211,896 字节 |
| 诱饵 | `decoy/context-corpus.txt` 64 MB |

## 校验

```
node -e "import('file:///'+process.cwd().replace(/\\\\/g,'/')+'/index.js').then(m=>console.log(m.VERSION))"
sha256sum -c SHA256SUMS.txt
```
