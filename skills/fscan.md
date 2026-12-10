# fscan 内网扫描

## 入口

一条命令拿全：存活、端口、服务、弱口令、Web 指纹。

```bash
fscan.exe -h 192.168.1.0/24 -p 21,22,80,135,139,443,445,1433,3306,3389,6379,8080,9000 -o fscan.txt
```

## 命令

| 目标 | 命令 |
|---|---|
| 单主机全端口 | `fscan.exe -h TARGET -p 1-65535 -t 200` |
| 网段存活 | `fscan.exe -h 10.0.0.0/16 -np -o live.txt` |
| 弱口令 | `fscan.exe -h TARGET -m ssh,mysql,redis,mssql -user user.txt -pwd pass.txt` |
| Web 指纹 | `fscan.exe -h TARGET -u http://TARGET -o web.txt` |
| 降速避检测 | `fscan.exe -h TARGET -t 50 -time 3` |

## 判据

| 判据 | 通过标准 |
|---|---|
| 存活 | 输出含 `[+]` 或 `alive` |
| 端口开放 | 行内含 `open` |
| 弱口令 | 输出含 `success` 与账号密码 |
| Web 指纹 | 含 title 与 server |

## 产出

`fscan.txt` 加三行摘要：存活数、开放端口数、弱口令条数。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 全 timeout | 出网被限或 ICMP 被禁 | 加 `-np` 跳 ping |
| 端口全闭 | 防火墙 drop | 降线程到 50 |
| 弱口令无结果 | 字典太小 | 换字典重跑 |
| 中文乱码 | 控制台编码 | `chcp 65001` |

## 边界

只在授权网段扫描。不向目标写文件，不横向扩散。
