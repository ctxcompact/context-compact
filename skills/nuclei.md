# nuclei

## 入口

模板驱动的漏洞扫描。先更新模板，再按严重度跑。

```bash
nuclei -update-templates
nuclei -l urls.txt -severity critical,high -jsonl -o hits.jsonl
```

## 命令

| 目标 | 命令 |
|---|---|
| 全量高危 | `nuclei -l urls.txt -severity critical,high -jsonl -o hits.jsonl` |
| 指定模板 | `nuclei -u TARGET -t cves/ -jsonl` |
| 技术指纹 | `nuclei -u TARGET -t technologies/ -jsonl` |
| 限速 | `nuclei -l urls.txt -rate-limit 50 -c 25` |
| 只验证不利用 | `nuclei -u TARGET -t nuclei-templates/http/misconfiguration/` |

## 判据

| 判据 | 通过标准 |
|---|---|
| 命中 | `matched-at` 与 `template-id` 有值 |
| 可复现 | 同 URL 连跑两次一致 |
| 非误报 | 有 `extracted-results` 或响应差异 |

## 产出

`hits.jsonl` 加三行摘要：模板数、命中数、误报比。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 无结果 | 模板旧 | `-update-templates` |
| 命中多但空响应 | 模板匹配过宽 | 换精确模板 |
| 被 WAF 拦 | 频控 | 降 `-rate-limit` |

## 边界

只在授权目标上扫描。
