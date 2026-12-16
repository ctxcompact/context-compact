# 工控与 OT

## 入口

先测绘，再谈协议。拿不到资产表就不动手。

```bash
nmap -Pn -sT -p 502,102,44818,20000,47808,4840 TARGET
```

端口对照：502 Modbus、102 S7、44818 EtherNet/IP、20000 DNP3、47808 BACnet、4840 OPC UA。

## 命令

只读识别（绝不写寄存器，除非任务明确要求且有停机窗口）：

```bash
# Modbus 读保持寄存器
python3 -c "
from pymodbus.client import ModbusTcpClient
c=ModbusTcpClient('TARGET',port=502); c.connect()
r=c.read_holding_registers(0,count=8,slave=1); print(r.registers); c.close()"
# S7 读 CPU 信息
python3 -c "
import snap7
c=snap7.client.Client(); c.connect('TARGET',0,1)
print(c.get_cpu_info()); c.disconnect()"
```

OPC UA 浏览节点：

```bash
python3 -c "
from asyncua.sync import Client
c=Client('opc.tcp://TARGET:4840'); c.connect()
print(c.nodes.objects.get_children()[:5]); c.disconnect()"
```

资产指纹：

```bash
nmap -Pn -sV --script modbus-discover,opcua-info TARGET
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 可读 | 单次只读请求成功且有结构化返回 |
| 协议确认 | 响应字节与协议头一致（非 HTTP 误判） |
| 影响界定 | 能说明读到什么设备、什么量 |
| 无副作用 | 未写寄存器、未改状态 |

四条齐了才写“可访问”；写操作单独标风险等级。

## 产出

一条只读复现 + 资产表：

```text
目标：TARGET:502
请求：read_holding_registers(0, 8, slave=1)
返回：[0, 120, 0, 45, ...]
结论：可读保持寄存器，未做写操作
```

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 连接被拒 | 端口未开或 ACL | 换端口或换网段 |
| 返回乱码 | 协议不匹配 | 用 nmap 脚本重新指认 |
| 读到全 0 | 从站号错 | 试 slave 1~247 |
| 设备重启 | 触发了保护 | 立即停手并记录时间线 |

## 边界

只读优先；写操作需明确授权与停机窗口。缺授权标「未验证」，不接触生产 PLC 的写路径。
