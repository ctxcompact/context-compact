# 内网横向

## 入口

三件事：当前身份、可到达段、认证面。

```bash
whoami /all
ipconfig /all
net view /domain
```

## 命令

```bash
fscan -h 10.0.0.0/24 -p 445,3389,22
nmap -sn 10.0.0.0/24
net view /domain
nltest /dclist:DOMAIN
impacket-secretsdump DOMAIN/user:pass@HOST
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 可达 | 目标端口有响应 |
| 凭据有效 | 认证返回 200 或得到 shell |
| 域信息 | BloodHound 出图 |

## 产出

一句结论 + 可达网段 + 凭据来源 + 横向路径 + 复现命令。

## 失败模式

网段隔离与 ACL 挡在内网边界。

EDR 拦 `psexec`，换 `wmiexec` 或 winrm。

票据时间偏差超五分钟即失效，先校时。

## 边界

只在授权网段操作。不写持久化。
## 域内信息

```bash
bloodhound-python -u USER -p PASS -d DOMAIN -ns DC_IP -c All
GetUserSPNs.py DOMAIN/USER:PASS -dc-ip DC_IP -request
GetNPUsers.py DOMAIN/ -dc-ip DC_IP -no-pass -usersfile users.txt
```

## 工具分工

| 阶段 | 技能 |
|---|---|
| 网段扫描 | `fscan.md` |
| 资产测绘 | `gogo.md` |
| 隧道 | `chisel.md`、`frp.md`、`suo5.md` |
| 落地 | `webshell.md` |
| 凭据与横向 | 本文域内信息段 |

