# OPC-UA

## 入口

工业通信标准，默认 4840 端口，可匿名或证书认证。

```bash
nmap -p 4840 --script opcua-browse TARGET
```

## 命令

| 目标 | 命令 |
|---|---|
| 探测 | `nmap -p 4840 --script opcua-browse TARGET` |
| 匿名读 | `python3 opcua_client.py opc.tcp://TARGET:4840` |
| 枚举节点 | `opcua-browse` 脚本输出 |
| 证书信息 | 握手阶段取 server certificate |

```python
from asyncua import Client
c = Client("opc.tcp://TARGET:4840")
await c.connect()
print(await c.get_endpoints())
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 端口开 | 4840 有响应 |
| 可匿名 | 无证书也能读节点 |
| 节点可读 | 返回变量名与值 |

`GetEndpoints` 返回 `SecurityPolicy None` 且允许匿名即通。

节点数超过一万要分页浏览，一次拉全必超时。

## 产出

节点树 + 可读变量清单。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 握手失败 | 要求证书 | 换 `--security none` |
| 无节点 | 命名空间错 | 先读 `Server_NamespaceArray` |

强制 Sign&Encrypt 需证书；匿名只给浏览不给写；会话 60 秒超时，长任务要续。

## 边界

只在授权工控环境只读探测。
