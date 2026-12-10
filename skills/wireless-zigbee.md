# ZigBee

## 入口

需要支持 802.15.4 的硬件：CC2531、nRF52840、ApiMote。

```bash
zbstumbler
```

## 命令

| 目标 | 命令 |
|---|---|
| 扫网络 | `zbstumbler` |
| 抓包 | `zbdump -c CH -w cap.pcap` |
| 解包 | Wireshark 加 ZigBee 解析器 |
| 找密钥 | `zbfind` 或 `killbee` |
| 重放 | `zbreplay -c CH -f cap.pcap` |

```bash
zbstumbler -i dev
zbdump -i dev -f 15 -w cap.pcap
```

密钥：入网瞬间抓 Transport Key 帧；默认 TC Link Key 为固定值。

嗅探时固定信道：`zbdump -f 15`，否则入网帧抓不到。

边抓边解：`zbwireshark -i dev -f 15`。

## 判据

| 判据 | 通过标准 |
|---|---|
| 扫到 PAN | 有 PAN ID 与信道 |
| 抓到帧 | pcap 有数据 |
| 解出密钥 | 抓到 transport key |

`zbdump` 解出的 NWK 层为明文即拿到网络密钥。

入网帧含 Transport Key（命令 0x05）即可解网络密钥。

## 产出

PAN ID + 信道 + 抓包文件 + 解包片段。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 扫不到 | 信道错 | 扫 11-26 |
| 解不开 | 加密 | 抓入网过程拿 key |

信道漂移丢包；协调器拒绝新设备入网；OTA 固件签名校验挡住改包。

## 边界

只测自有或授权网络。
