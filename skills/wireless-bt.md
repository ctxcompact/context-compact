# 蓝牙

## 入口

分经典蓝牙与 BLE。先扫，再连，后抓。

```bash
hcitool lescan
```

## 命令

| 目标 | 命令 |
|---|---|
| 扫 BLE | `hcitool lescan` |
| 读属性 | `gatttool -b MAC --char-read -a HANDLE` |
| 连接 | `gatttool -b MAC -I` |
| 抓包 | `btmon` 或 `ubertooth-btle` |
| 重放 | `ubertooth-btle -f -t MAC` |

```bash
btmon
hcitool lescan --duplicates
gatttool -b MAC --primary
gatttool -b MAC --characteristics
```

配对看是否要 PIN：`bluetoothctl pair MAC`。

## 判据

| 判据 | 通过标准 |
|---|---|
| 扫到设备 | 有 MAC 与名称 |
| 可读属性 | 返回 handle 值 |
| 可写 | 写入后设备有反应 |

列到 GATT 句柄且写回生效才算打通；返回 `Insufficient Authentication` 表示要先配对。

写回后读回同值才算成功，只写不读不算。

句柄随固件版本变化，按当前枚举结果为准。

## 产出

设备 MAC + 服务 UUID + 读到的值。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 扫不到 | 适配器不支持 | 换 CSR4.0 或 nRF |
| 连不上 | 配对要求 | 先配对 |

绑定态设备拒绝枚举；BLE 地址随机轮换，抓不到同一目标；适配器不支持 LE 双模。

## 边界

只测自有或授权设备。
