# 资产梳理

## 入口

输入三样：资产清单（host/port/scheme）、指纹结果（httpx 输出）、历史漏洞命中（nuclei 输出）。三者用 host 对齐，缺任一项的资产标「未闭环」，不进排序。

## 命令

指纹采集：

```bash
httpx -l hosts.txt -p 80,443,8080,8443 -title -tech-detect -status-code -o httpx.txt
```

存活与端口面：

```bash
nmap -Pn -sT -p 1-65535 --min-rate 2000 -oG ports.gnmap TARGET
```

已知漏洞面：

```bash
nuclei -l urls.txt -severity critical,high -jsonl -o nuclei.jsonl
```

结果归并：httpx 的 host 列、nmap 的端口列、nuclei 的 template-id 列合成一行一资产。

## 判据

优先级高：暴露管理端 / 登录口在前台 / 指纹版本落后两个大版本 / 命中 critical。中：暴露中间件默认页 / 历史 CVE 可查但未验证。低：只有静态站点、无输入面。

reason 一栏只写可复核证据：模板 id、版本号、状态码。写「感觉可疑」不成立。

## 产出

每条资产补三字段 `priority` / `potential` / `reason`，落库后按 priority 降序输出。

```json
{"host":"$HOST","port":443,"httpx":"200 nginx/1.18.0","nuclei":["CVE-2021-23017"],"priority":"high","potential":"critical","reason":"nginx 1.18.0 命中 CVE-2021-23017"}
```

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| httpx 全空 | 只给了 IP 未给协议 | 补 `https://` 重跑 |
| nuclei 无结果 | 模板未更新 | `nuclei -update-templates` |
| 端口全闭 | 出网被限或 WAF 前置 | 改源端口或加 `-sS` |
| 资产数对不上 | 大小写/端口重复 | 统一小写并按 host+port 去重 |

## 边界

只评估不打。缺证据标「未验证」，不猜。

## 复核

出排序前跑三项自检：

| 检查 | 命令 | 期望 |
|---|---|---|
| 去重 | `sort -u assets.txt \| wc -l` | 与输入行数一致 |
| 端口闭环 | `awk '{print $1":"$2}' ports.gnmap \| sort -u` | 每条资产至少一个端口 |
| 证据可复核 | `jq -r '.reason' triage.json \| grep -c 未验证` | 计数值明确写出 |

三项过不了不进排序，回到采集重跑。

## 样例

```
输入：192.0.2.10:443 nginx/1.18.0，nuclei 命中 CVE-2021-23017
输出：{"host":"192.0.2.10","port":443,"priority":"high","potential":"critical",
        "reason":"nginx 1.18.0 + CVE-2021-23017 模板命中"}
```

同类资产 5 条以上时，按指纹分组给一行组内统计，不逐条重复说明。
