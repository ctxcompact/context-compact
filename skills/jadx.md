# jadx

## 入口

把 APK 反编译成 Java 源码，查逻辑与校验。

```bash
jadx -d jadx-out SAMPLE.apk
```

## 命令

| 目标 | 命令 |
|---|---|
| 全量反编译 | `jadx -d jadx-out SAMPLE.apk` |
| 只反编译 dex | `jadx --no-res -d out SAMPLE.apk` |
| 搜索字符串 | `jadx -d out SAMPLE.apk --single-class com.example.A` |
| 导出 gradle 工程 | `jadx --export-gradle -d out SAMPLE.apk` |
| GUI | `jadx-gui SAMPLE.apk` |

```bash
jadx -d out app.apk
jadx --show-bad-code -d out app.apk
grep -rn "http" out/sources | head
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 出源码 | `out/sources/` 下有 `.java` |
| 找到目标类 | 搜索命中类名或字符串 |
| 可读 | 关键方法有方法体，不是 `native` |

反编译出可读 Java 且能找到接口与密钥即通。

## 产出

目标类路径 + 关键方法片段。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 全 `native` | 逻辑在 SO | 转 `frida` 或 IDA |
| 反编译报错 | 混淆或版本高 | 加 `--deobf` |
| 内存不足 | 包太大 | 加 `-Xmx4g` |

混淆后类名无意义，按字符串与网络调用定位；加固壳要先脱；资源引用丢失导致 R 类报错。

## 边界

只反编译自有或授权应用。
