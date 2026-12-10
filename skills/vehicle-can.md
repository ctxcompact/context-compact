# CAN 总线

## 入口

车载网络。先接管器，再嗅探。

```bash
candump can0
```

## 命令

| 目标 | 命令 |
|---|---|
| 起接口 | `ip link set can0 up type can bitrate 500000` |
| 嗅探 | `candump can0` |
| 发帧 | `cansend can0 123#1122334455667788` |
| 重放 | `canplayer -I log.asc` |
| 模糊 | `can-fuzz can0` |

```bash
ip link set can0 up type can bitrate 500000
candump can0
cansniffer can0
```

UDS：`0x27 01` 取种子，`0x27 02` 送密钥。

## 判据

| 判据 | 通过标准 |
|---|---|
| 接口起 | `ip link` 显示 UP |
| 有流量 | `candump` 出帧 |
| 发帧生效 | 目标有反应 |

`candump` 有帧即通；`0x27 02` 回 `0x67` 即解锁。

同一 ID 连续帧计数值递增，才说明计数器生效。

## 产出

帧 ID 表 + 一条重放命令 + 验证现象。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 无流量 | 波特率错 | 试 250k/500k/1M |
| 接口起不来 | 驱动或权限 | `sudo` 并装 can-utils |

波特率错永远零帧，500k 与 250k 二分；网关隔开动力与车身总线；写 DID 前没读当前值会被拒。

ISO-TP 多帧要按首字节 0x10 与后续 0x21 拼接。

## 边界

只在自有车辆或台架测试。
