# 信息收集

## 入口

三样先定：目标域名、目标网段、授权范围。范围外的子域与 IP 不碰。

```bash
dig +short DOMAIN A
whois DOMAIN | grep -E 'Registrar|Creation'
```

## 命令

子域枚举（被动优先，主动降频）：

```bash
subfinder -d DOMAIN -all -silent -o subs.txt
cat subs.txt | httpx -silent -title -tech-detect -status-code -o live.txt
```

端口与指纹（限速，避免触发 IDS）：

```bash
nmap -Pn -sT --min-rate 500 -p 21,22,80,443,445,3306,6379,8080,8443 -oG ports.gnmap TARGET
nuclei -l live.txt -t technologies/ -jsonl -o tech.jsonl
```

内容面：

```bash
ffuf -u https://TARGET/FUZZ -w WORDLIST -mc 200,301,302,403 -o dirs.json
curl -s https://TARGET/robots.txt
curl -s https://TARGET/.well-known/security.txt
```

证书与旁站：

```bash
curl -s "https://crt.sh/?q=%25.DOMAIN&output=json" | jq -r '.[].name_value' | sort -u
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 子域可信 | 解析成功且 HTTP 有响应（`live.txt` 内有状态码） |
| 资产归并 | 同一 IP 的多域名合并为一条资产 |
| 指纹可复核 | 标题与版本号能对应上 |
| 不越界 | 所有条目在授权清单内 |

## 产出

三份文件 + 一张总表：

```text
subs.txt   子域 320 条
live.txt   存活 74 条（200/301/302/403）
dirs.json  目录 41 条
总表：域名 / IP / 状态码 / 标题 / 指纹
```

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 子域暴增但全 NXDOMAIN | 通配符解析 | 抽 3 个验证，全失败则丢弃该来源 |
| httpx 全超时 | 出口被封或 WAF | 换源端口或降并发 |
| 目录全 403 | 有前置鉴权 | 记录为「需认证」 |
| 指纹缺失 | 自定义 Server 头 | 标「未识别」，不猜 |

## 边界

只枚举授权域名；不扫范围外网段、不做口令爆破。缺授权清单标「未验证」并停。
