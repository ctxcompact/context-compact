# 漏洞扫描

## 入口

扫描前定四件事：目标清单、限速、排除项、停机窗口。

```bash
nuclei -l live.txt -rate-limit 30 -severity critical,high,medium -jsonl -o scan.jsonl
```

## 命令

分层扫描（由浅入深，逐层看结果再决定是否下一层）：

```bash
# 第一层：指纹与常见误配置
nuclei -l live.txt -t exposures/configs/ -t misconfiguration/ -jsonl -o l1.jsonl
# 第二层：CVE
nuclei -l live.txt -t cves/ -jsonl -o l2.jsonl
# 第三层：应用层（需授权路径）
nuclei -l urls.txt -t vulnerabilities/ -jsonl -o l3.jsonl
```

去重与分级：

```bash
jq -r '[.template-id, .host, .matched-at] | @tsv' scan.jsonl | sort -u > hits.tsv
```

复验（对每条命中只发一次确认请求）：

```bash
curl -s -o /dev/null -w '%{http_code}\n' "MATCHED_URL"
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 可复现 | 同一请求两次结果一致 |
| 分级准确 | critical/high/medium 与影响描述对应 |
| 去重后 | 同一 host+tpl 只留一条 |
| 噪声可控 | 误报条目单列，标注原因 |

## 产出

一张表 + 一份误报清单：

```text
命中 27 条 → 复验通过 11 条 → 可用 8 条
误报 16 条（原因：模板过宽 9、版本误判 4、路径错误 3）
```

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 命中大量 403 | 有 WAF | 降速，必要时加白名单头 |
| 扫描中断 | 触发限速 | 用 `-rate-limit` 重跑，记录断点 |
| 结果全空 | 目标不可达 | 先 `httpx` 确认存活 |
| 误报高 | 模板版本过旧 | `nuclei -update-templates` 后重跑 |

## 边界

只在授权清单上扫；不扫生产数据库端口、不做自动化利用链。缺授权标「未验证」。

## 复核

出表前四项自检：

```bash
wc -l hits.tsv
jq -r 'select(.info.severity=="critical") | .host' scan.jsonl | sort -u | wc -l
grep -c '未验证' report.md
nuclei -version | head -1
```

行数与复验数一致、critical 条数明确、未验证计数写明、模板版本已记录，四项齐了才进报告。
