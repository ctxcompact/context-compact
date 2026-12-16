# chisel 隧道

## 入口

chisel 走 HTTP 隧道，服务端一条命令，客户端一条命令。

```bash
# 服务端（公网 VPS）
chisel server -p 8080 --reverse

# 客户端（内网主机）
chisel client VPS:8080 R:socks
```

## 命令

| 目标 | 命令 |
|---|---|
| 反向 SOCKS | `chisel client VPS:8080 R:socks` |
| 端口转发 | `chisel client VPS:8080 R:3389:127.0.0.1:3389` |
| 多端口 | `chisel client VPS:8080 R:1080:socks R:3306:127.0.0.1:3306` |
| 带认证 | `chisel server -p 8080 --reverse --auth USER:PASS` |
| TLS | `chisel server -p 443 --reverse --tls-cert cert.pem --tls-key key.pem` |

## 判据

| 判据 | 通过标准 |
|---|---|
| 服务端起来 | 输出 `server: Listening` |
| 客户端连上 | 输出 `client: Connected` |
| SOCKS 可用 | `curl --socks5 127.0.0.1:1080 http://TARGET` 返回内容 |
| 端口转发可用 | `nc -zv 127.0.0.1 3389` 通 |

## 产出

两条命令加一条验证输出。SOCKS 端口与转发端口写清楚。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| `connection refused` | 服务端没起或端口被封 | 换 443 |
| 认证失败 | `--auth` 两边不一致 | 核对账号密码 |
| SOCKS 无流量 | 客户端未加 `R:` 前缀 | 用 `R:socks` |
| TLS 报错 | 证书与域名不匹配 | 关 TLS 或换自签 |

## 边界

隧道只连自己控制的 VPS。不把隧道开给第三方。
