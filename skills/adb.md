# adb

## 入口

设备连接、安装、抓日志、拉文件。

```bash
adb devices
adb install -r SAMPLE.apk
```

## 命令

| 目标 | 命令 |
|---|---|
| 列设备 | `adb devices -l` |
| 安装 | `adb install -r SAMPLE.apk` |
| 卸载 | `adb uninstall PACKAGE` |
| 拉文件 | `adb pull /data/local/tmp/dump.bin` |
| 推文件 | `adb push frida-server /data/local/tmp/` |
| 看日志 | `adb logcat -v time \| grep -i PACKAGE` |
| shell | `adb shell` |
| 提权 | `adb root`（仅 debug 版） |
| 端口转发 | `adb forward tcp:8080 tcp:8080` |

## 判据

| 判据 | 通过标准 |
|---|---|
| 设备在线 | `device` 而非 `offline` |
| 安装成功 | 输出 `Success` |
| 文件到位 | `adb shell ls` 能看到 |

## 产出

设备状态 + 安装结果 + 文件路径。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| `unauthorized` | 未授权 USB 调试 | 设备上点允许 |
| `device offline` | 连接断 | `adb kill-server && adb start-server` |
| 安装 `INSTALL_FAILED_*` | 签名或版本冲突 | 先卸载再装 |

## 边界

只操作自有设备。
