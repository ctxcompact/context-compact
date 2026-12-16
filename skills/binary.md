# 二进制利用

## 入口

四样入手：架构、保护项、崩溃偏移、可控寄存器。

| 工具 | 技能 |
|---|---|
| `checksec` | `checksec.md` |
| `ROPgadget` | `ropgadget.md` |
| `gdb` | `gdb.md` |
| `pwntools` | `pwntools.md` |
| `binwalk` | `binwalk.md` |

## 命令

```bash
file SAMPLE
rabin2 -I SAMPLE
diec SAMPLE
strings -n 8 SAMPLE | head -40
objdump -d SAMPLE | head -60
rizin -A SAMPLE
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 偏移 | `pattern_offset` 给值，gdb `x/20gx $rsp` 复核一致 |
| 对齐 | x86-64 调 `system` 前有 `ret` 垫 |
| 保护 | 路线与保护组合匹配 |

## 产出

可跑脚本加三行说明：保护组合、控制点偏移、跳转目标。

## 失败模式

改壳头导致 `upx -d` 失败，先核对节表与入口点。

内联系统调用绕过 hook，断点要下在 syscall 层。

OLLVM 混淆让反编译不可读，改走动态。

## 边界

只在本机或授权样本上跑。
## 路线表

| 保护组合 | 首选路线 |
|---|---|
| NX 关 + 无 Canary | 栈溢出直接跳 shellcode |
| NX 开 + 无 PIE | ret2libc 或 ROP 链 |
| PIE 开 | 先泄基址再算偏移 |
| Canary 开 | 格式化串泄 canary，或覆盖 `__stack_chk_fail` 的 GOT |
| Full RELRO | 放弃 GOT 覆写，走 `__malloc_hook`、`exit_funcs`、`ret2dlresolve` |

