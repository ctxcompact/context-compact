# ROPgadget 与 checksec

## 入口

两个工具常一起用：checksec 定路线，ROPgadget 找积木。

```bash
checksec --file=./SAMPLE
ROPgadget --binary ./SAMPLE --only "pop|ret"
```

## 命令

| 目标 | 命令 |
|---|---|
| 保护项 | `checksec --file=./SAMPLE` |
| 全部 gadget | `ROPgadget --binary ./SAMPLE > gadgets.txt` |
| 找 pop rdi | `ROPgadget --binary ./SAMPLE --only "pop|ret" \| grep "pop rdi"` |
| 找 syscall | `ROPgadget --binary ./SAMPLE --only "syscall"` |
| 找字符串地址 | `ROPgadget --binary ./SAMPLE --string "/bin/sh"` |
| 深度搜索 | `ROPgadget --binary ./SAMPLE --depth 10` |

## 判据

| 判据 | 通过标准 |
|---|---|
| 保护项齐 | 输出四行：RELRO / Canary / NX / PIE |
| gadget 可用 | 地址不是 `0x0`，且落在可执行段 |
| 无显式 gadget | 用 `ret2csu` 或 `ret2dlresolve` |

## 产出

保护项四行 + 关键 gadget 地址表 + 路线一句话。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| `checksec` 不存在 | 未装 pwntools | `pip install pwntools` |
| gadget 全带坏字节 | 指令含 `\x00`/`\n` | 加 `--badbytes` 过滤 |
| 地址算错 | PIE 未泄基址 | 先泄基址 |

## 边界

只在自研或授权样本上分析。
