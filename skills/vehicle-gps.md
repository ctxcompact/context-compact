# GPS 与定位

## 入口

先看接收机类型：串口 NMEA、USB、网络 RTCM。

```bash
cat /dev/ttyUSB0 | grep GGA
```

## 命令

| 目标 | 命令 |
|---|---|
| 读 NMEA | `cat /dev/ttyUSB0 \| grep -E "GGA\|GLL\|RMC"` |
| 解析 | `gpsbabel -i nmea -f in.txt -o gpx -F out.gpx` |
| 模拟 | `gpsd` + `gpsfake` |
| 伪造坐标 | `gpsfake -c 1.0 fake.nmea` |

```bash
gpsd -n localhost:2947
gpsfake -c 1 trace.nmea
```

精度看 `cgps` 的星数与 HDOP。

`gpsdecode < trace.nmea` 直接看语句类型与字段。

## 判据

| 判据 | 通过标准 |
|---|---|
| 有语句 | 输出含 `$GPGGA` |
| 坐标有效 | 纬度经度非 0 |
| 模拟生效 | 下游读到伪造坐标 |

`cgps` 出定位且 HDOP 小于 2 才算有效；回放文件时间戳要对齐。

回放后 `cgps` 的速度字段应连续变化。

## 产出

一条 NMEA 语句 + 解析坐标 + 模拟命令。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 无输出 | 波特率错 | 试 4800/9600/115200 |
| 坐标跳变 | 信号差 | 移到室外 |

室内无星只能回放；天线类型不对收不到北斗；模拟轨迹跳变超 500 m/s 会被一致性校验识破。

NMEA 无语句时先核对串口波特率，9600 与 4800 各试一次。

## 边界

只在自有设备上测试。
