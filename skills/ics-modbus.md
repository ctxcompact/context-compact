# Modbus

## 入口

工控协议，默认 502 端口，无认证。

```bash
nmap -p 502 --script modbus-discover TARGET
```

## 命令

| 目标 | 命令 |
|---|---|
| 探测 | `nmap -p 502 --script modbus-discover TARGET` |
| 读线圈 | `modbus_client -m rtu -a 1 -r 0 -c 10` |
| 读寄存器 | `modbus_client -m tcp -a 1 -r 0 -c 10` |
| 写线圈 | `modbus_client -m tcp -a 1 -r 0 -c 1 -v 1` |

```bash
nmap -p502 --script modbus-discover TARGET
mbtget -r0 -n10 -a1 TARGET
mbtget -w6 -a1 100 TARGET
```

交叉验证：`mbtget -r3 -n5 -a0 TARGET` 读输入寄存器。

## 判据

| 判据 | 通过标准 |
|---|---|
| 端口开 | 502 有响应 |
| 可读 | 返回寄存器值 |
| 可写 | 写入后读回一致 |

读到寄存器且在量程内即通；写后读回一致才算成功。

读线圈与读寄存器结果交叉验证，单一来源不算。

## 产出

命令 + 读回的寄存器表。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 无响应 | 协议不匹配 | 换 RTU/TCP |
| 读空 | 从站地址错 | 扫 1-247 |

unit id 错回 0x0B；地址越界回 0x02，换偏移；网关做地址映射，直连地址与 HMI 不一致。

## 边界

只在授权工控环境测试。不写生产设备。
