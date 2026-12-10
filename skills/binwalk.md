# binwalk 固件拆解

## 入口

拿到固件先看有没有已知文件系统，再决定递归拆。

```bash
binwalk SAMPLE.bin
binwalk -e SAMPLE.bin
```

## 命令

| 目标 | 命令 |
|---|---|
| 看签名 | `binwalk SAMPLE.bin` |
| 提取 | `binwalk -e SAMPLE.bin` |
| 递归提取 | `binwalk -Me SAMPLE.bin` |
| 熵分析 | `binwalk -E SAMPLE.bin` |
| 指定类型 | `binwalk -D 'gzip:gz' SAMPLE.bin` |
| 看压缩包 | `binwalk -A SAMPLE.bin` |

```bash
binwalk -A firmware.bin
binwalk -e firmware.bin
unsquashfs -l squashfs-root.sqsh | head
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 识别到文件系统 | 输出含 Squashfs / Cramfs / JFFS2 / ext |
| 提取成功 | 生成 `_SAMPLE.bin.extracted/` 目录 |
| 可挂载 | `unsquashfs -l` 列出文件 |

`-A` 认出架构即通；`-e` 出目录且含 `etc` 或 `bin` 才算解出文件系统。

## 产出

`_SAMPLE.bin.extracted/` 目录 + 文件系统类型 + 根目录清单。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 只识别到头 | 固件有头偏移 | `binwalk -o OFFSET` |
| 提取为空 | 加密或压缩嵌套 | 先 `-E` 看熵，再解压 |
| Squashfs 版本不支持 | 工具旧 | 换 `sasquatch` |

镜像带加密头要先找密钥；分卷固件按偏移拼接；squashfs 版本不匹配换参数。

## 边界

只拆自研或授权固件。不发布解出的私有代码。
