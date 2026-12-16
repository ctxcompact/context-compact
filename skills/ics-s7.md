# S7 协议

## 入口

西门子 S7，默认 102 端口。

```bash
nmap -p 102 --script s7-info TARGET
```

## 命令

| 目标 | 命令 |
|---|---|
| 探测 | `nmap -p 102 --script s7-info TARGET` |
| 读 PLC 信息 | `s7-info.py TARGET` |
| 读 DB 块 | `s7client` 或 `snap7` |
| 写 DB | 仅授权环境 |

```bash
nmap --script s7-info -p102 TARGET
python -c "import snap7; c=snap7.client.Client(); c.connect('TARGET',0,1); print(c.db_read(1,0,16))"
```

顺序：先 `s7-info` 认型号，再读 DB，反了会拿错机架。

## 判据

| 判据 | 通过标准 |
|---|---|
| 端口开 | 102 有响应 |
| 型号可读 | 返回 CPU 型号与版本 |
| 可读 DB | 返回字节内容 |

`s7-info` 返回模块型号即通；读 DB 返回字节数与请求一致。

读长度与 `db_read` 返回字节数一致才算通。

## 产出

PLC 型号 + 版本 + DB 块清单。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 拒绝连接 | 访问控制 | 换源 IP |
| 无型号 | 协议版本旧 | 换工具 |

CPU 保护级别禁止读写，回 0x05；机架与槽号错，常见 0/1 与 0/2；DB 号不存在回 0x0A。

ISO-on-TCP 的 TSAP 写错就连不上，先扫 102 的 TSAP。

## 边界

只在授权工控环境只读探测。
