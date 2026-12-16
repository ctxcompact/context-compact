# 无人机

## 入口

分三块：遥控链路、图传、飞控。

| 块 | 频段 | 协议 |
|---|---|---|
| 遥控 | 2.4G / 900M | 厂商私有 |
| 图传 | 5.8G / 2.4G | OcuSync / WiFi |
| 飞控 | 串口 | MAVLink |

## 命令

| 目标 | 命令 |
|---|---|
| 扫频 | `hackrf_sweep -f 2400:2500` |
| 抓包 | `inspectrum` 或 `Universal Radio Hacker` |
| MAVLink | `mavproxy.py --master=/dev/ttyUSB0` |
| 看遥测 | `mavlink` 脚本读 HEARTBEAT |

```bash
mavproxy.py --master=udp:127.0.0.1:14550
```

参数：`param show` 看全量，`param set NAME VALUE` 改单项。

## 判据

| 判据 | 通过标准 |
|---|---|
| 有信号 | 频谱有峰 |
| 可解包 | URH 出比特流 |
| 遥测可读 | 收到 HEARTBEAT |

连上后 `status` 有电压与飞行模式即通。

心跳间隔小于 1 秒说明链路健康。

`param show` 能读全量，说明参数协议通；遥测频率与心跳一致。

## 产出

频段 + 协议 + 一条解包结果。

## 失败模式

固件签名校验挡住改包。

链路加密后先解协议再谈重放。

频段受管制，只在屏蔽箱内测。

链路加密后位流不可解，先抓客户端解流；遥控器抢占让指令被覆盖；地理围栏拒绝解锁。

地面站做参数范围校验，改前先 `param show` 读范围。

## 边界

只在自有无人机与合法频段测试。
