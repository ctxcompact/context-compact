# RFID

## 入口

先判频段：125 kHz 低频、13.56 MHz 高频、860-960 MHz 超高频。

| 频段 | 卡型 | 工具 |
|---|---|---|
| 125 kHz | EM4100 | Proxmark3 / PM3 |
| 13.56 MHz | MIFARE Classic | Proxmark3 / ACR122U |
| 13.56 MHz | MIFARE DESFire | Proxmark3 |
| 860-960 MHz | UHF EPC | Proxmark3 / Flipper |

## 命令

| 目标 | 命令 |
|---|---|
| 读低频 | `lf search` |
| 读高频 | `hf search` |
| 解 MIFARE | `hf mf autopwn` |
| 克隆 UID | `hf mf csetuid UID` |
| 写块 | `hf mf wrbl --blk N -d DATA` |

```bash
proxmark3 /dev/ttyACM0
hf 14a reader
hf mf autopwn
lf em 410x read
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 读到卡 | 输出 UID 与卡型 |
| 密钥破解 | `autopwn` 出 key |
| 克隆可用 | 门禁识别新卡 |

读出 UID 与刷卡日志一致即可克隆；`autopwn` 出密钥表即解扇区。

## 产出

卡型 + UID + 密钥 + 克隆验证。

## 失败模式

加密扇区要密钥，`autopwn` 失败即换 hardnested。

UID 不可写的卡克隆后原卡可能失效。

低频卡读距短，必须贴近天线。

加密扇区要密钥，失败换 hardnested；UID 不可写的卡克隆后原卡可能失效；低频读距短。

## 边界

只克隆自有卡。不做门禁系统攻击。
