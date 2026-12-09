# gdb 调试与偏移

## 入口

gdb 用来复核偏移、看寄存器、抓崩溃现场。pwn 场景配 `pwndbg` 或 `gef`。

```bash
gdb -q ./SAMPLE -ex 'run < input.txt' -ex 'info registers rip rsp rbp' -ex 'bt' -ex quit
```

## 命令

| 目标 | 命令 |
|---|---|
| 看崩溃点 | `gdb -q ./SAMPLE -ex 'run' -ex 'bt'` |
| 看栈 | `x/40gx $rsp` |
| 看寄存器 | `info registers` |
| 断点 | `break *0x400123` |
| 跟到 OEP | `catch syscall` 或硬件断点 |
| 反汇编 | `disassemble main` |
| 查字符串 | `x/s 0x402000` |
| 脚本化 | `gdb -q -batch -ex 'run' -ex 'bt' ./SAMPLE` |

## 判据

| 判据 | 通过标准 |
|---|---|
| 偏移复核 | `x/20gx $rsp` 里 `AAAA` 出现在预期位置 |
| 崩溃点一致 | `bt` 指向目标函数 |
| 寄存器可控 | 目标寄存器值等于输入的一部分 |

## 产出

偏移值 + 崩溃现场片段 + 复核命令。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 无符号 | 二进制被 strip | 用地址定位 |
| `ptrace` 失败 | 内核限制 | `echo 0 > /proc/sys/kernel/yama/ptrace_scope` |
| 反调试退出 | 有检测 | 先 patch 或 `set follow-fork-mode` |

## 边界

只调试自研或授权样本。
