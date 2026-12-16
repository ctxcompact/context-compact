# 摄像头与 IoT

## 入口

先找设备，再试默认口令，最后看协议。

```bash
nmap -p 80,443,554,8080,37777 TARGET
```

## 命令

| 目标 | 命令 |
|---|---|
| 端口 | `nmap -p 80,443,554,8080,37777 TARGET` |
| RTSP | `ffmpeg -i rtsp://TARGET:554/stream` |
| ONVIF | `python3 onvif-zeep` 或 `nmap --script onvif` |
| 默认口令 | `admin:admin`、`admin:12345`、`root:root` |
| 固件提取 | `binwalk -e firmware.bin` |

```bash
curl -s http://TARGET/onvif/device_service
ffprobe rtsp://USER:PASS@TARGET:554/Streaming/Channels/101
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 端口开 | 554 或 80 有响应 |
| 流可拉 | ffmpeg 出画面 |
| 可登录 | Web 后台进得去 |

RTSP 出流且 `ffprobe` 报 H.264 即通；ONVIF 返回设备能力即接口可用。

## 产出

设备型号 + 端口 + 登录结果 + 流地址。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 无流 | 路径错 | 试 `/stream1`、`/h264` |
| 登录失败 | 改过口令 | 查固件默认口令 |

默认口令被改；RTSP 只允许内网；H.265 流要转码才能播。

## 边界

只测试自有或授权设备。
