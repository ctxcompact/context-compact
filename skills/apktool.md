# apktool

## 入口

解包 APK，改资源与 manifest，重打包。

```bash
apktool d -f SAMPLE.apk -o out
apktool b out -o patched.apk
```

## 命令

| 目标 | 命令 |
|---|---|
| 解码 | `apktool d -f SAMPLE.apk -o out` |
| 保留资源 | `apktool d -s SAMPLE.apk -o out` |
| 只解资源 | `apktool d -r SAMPLE.apk -o out` |
| 重打包 | `apktool b out -o patched.apk` |
| 反编译后签名 | `apksigner sign --ks KEY.jks patched.apk` |

```bash
apktool d app.apk -o out
apktool b out -o patched.apk
apksigner sign --ks KEY patched.apk
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 解包成功 | `out/AndroidManifest.xml` 与 `out/res/` 存在 |
| 重打包成功 | 输出 `patched.apk` |
| 可安装 | `adb install patched.apk` 返回 Success |

回编后能安装并启动即通；`AndroidManifest.xml` 可读。

## 产出

`patched.apk` 加一条安装输出。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 解码报错 | 加固包 | 先脱壳再解 |
| 重打包失败 | 资源引用错 | `--use-aapt2` |
| 安装失败 | 未签名 | `apksigner` 签 |

加固壳挡住反编译；资源 ID 冲突让回编失败；签名不一致无法覆盖安装。

## 边界

只解自有或授权应用。
