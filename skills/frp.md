# frp 隧道

## 入口

frp 分服务端 frps 与客户端 frpc，各自一份 ini。

```ini
# frps.ini
[common]
bind_port = 7000
token = TOKEN
```

```ini
# frpc.ini
[common]
server_addr = VPS
server_port = 7000
token = TOKEN

[socks]
type = tcp
remote_port = 1080
plugin = socks5
```

## 命令

| 目标 | 命令 |
|---|---|
| 起服务端 | `frps -c frps.ini` |
| 起客户端 | `frpc -c frpc.ini` |
| SOCKS5 代理 | `plugin = socks5` + `remote_port = 1080` |
| 端口映射 | `[rdp] type=tcp local_ip=127.0.0.1 local_port=3389 remote_port=13389` |
| 后台运行 | `nohup frpc -c frpc.ini > frpc.log 2>&1 &` |

## 判据

| 判据 | 通过标准 |
|---|---|
| frps 起来 | 日志含 `frps started successfully` |
| frpc 连上 | 日志含 `login to server success` |
| 映射生效 | 本地 `curl --socks5 127.0.0.1:1080 http://TARGET` 有内容 |

## 产出

两份 ini 加一条验证命令与输出。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| `token mismatch` | 两边 token 不同 | 核对 |
| 端口占用 | 7000 或 1080 被占 | 换端口 |
| 连接超时 | 安全组未放行 | 放行 7000 |
| 映射不通 | `local_ip` 写成公网 | 改 127.0.0.1 |

## 边界

只映射自己控制的资产。不在目标机常驻服务。
