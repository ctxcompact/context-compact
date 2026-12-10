# checksec 保护项判定

## 入口

checksec 输出四项，直接决定利用路线。

```bash
checksec --file=./SAMPLE
```

## 命令

| 目标 | 命令 |
|---|---|
| 单文件 | `checksec --file=./SAMPLE` |
| 批量 | `checksec --dir=./samples` |
| JSON | `checksec --file=./SAMPLE --output=json` |
| 内核配置 | `checksec --kernel` |

```bash
checksec --file=SAMPLE
python -c "from pwn import ELF; e=ELF('SAMPLE'); print(e.checksec())"
```

## 判据


看四项：NX、PIE、RELRO、Canary。全开则走信息泄露或堆利用路线。

## 产出

四行保护项 + 路线一句话 + 依据。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 报找不到文件 | 路径错 | 用绝对路径 |
| 结果与 `readelf` 不一致 | 检查口径不同 | 以 `readelf -d` 复核 RELRO |
| PIE 显示 No 但地址随机 | 其实开了 ASLR | 以 `readelf -h` 的 Type 为准 |

静态链接与自研加载器让 checksec 读错头；PIE 但随机化弱仍可爆破。

## 边界

只判保护，不做利用。
## 判据与路线

| 保护组合 | 首选路线 |
|---|---|
| NX 关 + 无 Canary | 栈溢出直接跳 shellcode |
| NX 开 + 无 PIE | ret2libc 或 ROP 链 |
| PIE 开 | 先泄基址再算偏移 |
| Canary 开 | 格式化串泄 canary，或覆盖 `__stack_chk_fail` 的 GOT |
| Full RELRO | 放弃 GOT 覆写，走 `__malloc_hook`、`exit_funcs`、`ret2dlresolve` |
| 全部开启 | 只能打逻辑漏洞或堆 |

