# 封包与协议

## 入口

三样先定：链路（TCP / UDP / WebSocket / 裸以太网）、加密形态（明文 / 对称 / 带 nonce）、复现窗口。

```bash
tcpdump -i any -nn -vv -w cap.pcap host HOST and port PORT
```

判据先行：明文能直接读字段；密文看首部是否定长、包长分布是否成簇、字节熵是否接近 8 bit/byte。

## 命令

读字段：

```bash
tshark -r cap.pcap -T fields -e ip.src -e tcp.srcport -e data.data | head
tshark -r cap.pcap -Y "tcp.len>0" -T json | head -40
```

WebSocket 先解帧：`tshark -r cap.pcap -Y websocket -T fields -e websocket.payload`。

改包与重放：

```python
p = rdpcap("cap.pcap")[0]
p[Raw].load = p[Raw].load[:8] + b"\x02" + p[Raw].load[9:]
p[IP].chksum = None
p[TCP].chksum = None
sendp(p, iface="eth0")
```

opcode 表：一功能一行，写方向、字段宽度、取值范围、示例值。时序先画再改：握手 → 鉴权 → 心跳 → 动作。

## 判据

改一字节，服务端行为一致变化。

三次重放结果相同 = 无防重放。

乱序或重复序号被丢弃 = 有序号校验。

改完校验和不对仍被接受 = 对端不校验校验和。

## 产出

opcode 表 + 字段宽度 + 时序图 + 三次重放结果 + 校验和策略。

## 失败模式

总长变了被长度校验丢包；改值必须保持总长。

帧带 CRC，改值须重算（`zlib.crc32` 或按多项式手算）。

链路走 TLS 改不动；先试降级，或用 `SSLKEYLOGFILE` 解。

心跳超时踢连接；重放间隔要小于超时。

protobuf 变长编码，改字段要重算 varint 长度。

## 边界

只在自有服务端或书面授权的对端做。不刷他人服务器。不做流量放大。不改真实用户数据。
