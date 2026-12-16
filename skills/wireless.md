# 无线与射频

## 入口

先确认硬件与授权：网卡是否支持监听、目标频段是否在范围内。

```bash
iw dev
airmon-ng start wlan0
airmon-ng 2>/dev/null | head -5
```

Android 侧：

```bash
adb shell dumpsys wifi | head -20
```

## 命令

WiFi 面（握手抓取与离线校验，不注入干扰）：

```bash
airodump-ng wlan0mon -c 6 --bssid BSSID -w cap
aireplay-ng --deauth 5 -a BSSID wlan0mon   # 仅在授权窗口内，短时
aircrack-ng cap-01.cap -w WORDLIST
```

蓝牙低功耗：

```bash
bluetoothctl scan on
bluetoothctl connect MAC
gatttool -b MAC --characteristics
```

RFID/NFC（需读写器）：

```bash
nfc-list
nfc-poll
```

频谱与信号：

```bash
iw dev wlan0mon scan | grep -E 'SSID|signal|freq'
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 可抓包 | 抓到含 EAPOL 的握手包 |
| 口令可验 | 离线字典命中并给出耗时 |
| BLE 可枚举 | 列出服务与特征 UUID |
| 无干扰副作用 | 未持续发送解认证帧 |

## 产出

一条复现 + 结果：

```text
目标：BSSID 02:11:22:33:44:55（WPA2-PSK）
抓包：EAPOL 四步握手完整（cap-01.cap）
校验：字典命中，耗时 42 秒
结论：口令强度不足
```

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 抓不到握手 | 无客户端在线 | 等设备重连，或换目标 |
| 网卡不支持监听 | 驱动/芯片限制 | 换外置网卡 |
| BLE 连不上 | 配对绑定 | 走配对流程或抓广播 |
| 读卡失败 | 频率/协议不匹配 | 确认 13.56MHz 与卡片类型 |

## 边界

只在授权范围内抓包与校验；不做持续干扰、不做他人网络的口令破解。缺授权标「未验证」。

## 复核

出结论前跑三项：

```bash
# 1 握手完整性（四步 EAPOL 齐）
tshark -r cap-01.cap -Y 'eapol' | wc -l
# 2 字典覆盖与命中耗时
aircrack-ng cap-01.cap -w WORDLIST | tail -3
# 3 干扰判定：解认证帧计数是否为零（未持续发送）
tshark -r cap-01.cap -Y 'wlan.fc.type_subtype == 0x0c' | wc -l
```

判据：EAPOL 行数 ≥4、命中耗时可复现、解认证帧计数为授权内次数。三项齐了才写结论。

## 交付清单

| 项 | 内容 |
|---|---|
| 目标 | BSSID、频段、加密方式 |
| 证据 | 握手包文件名与哈希 |
| 结果 | 口令是否命中、耗时、字典规模 |
| 建议 | 加密升级或口令策略调整 |
