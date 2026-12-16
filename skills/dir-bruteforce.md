# 目录爆破

## 入口

字典 + 状态码过滤 + 响应长度对比。

```bash
ffuf -u https://TARGET/FUZZ -w dict.txt -mc 200,301,302,403 -o ffuf.json
```

## 命令

| 目标 | 命令 |
|---|---|
| 基础 | `ffuf -u https://TARGET/FUZZ -w dict.txt -mc 200,403` |
| 带后缀 | `ffuf -u https://TARGET/FUZZ -w dict.txt -e .php,.bak,.zip` |
| 递归 | `ffuf -u https://TARGET/FUZZ -w dict.txt -recursion -recursion-depth 2` |
| 过滤长度 | `-fs 1234` |
| 过滤词数 | `-fw 100` |
| 限速 | `-rate 50` |
| 多线程 | `-t 100` |

```bash
ffuf -u https://TARGET/FUZZ -w WORDLIST -mc 200,204,301,302,403 -fs 0
gobuster dir -u https://TARGET -w WORDLIST -x php,zip
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 命中 | 状态码不在基线集合 |
| 非软 404 | 响应长度与 404 基线不同 |
| 可访问 | 直接 curl 返回 200 |

命中状态码且响应体与 404 基线不同才算存在；按长度过滤假阳性。

## 产出

`ffuf.json` 加一行命中清单。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 全 200 | 软 404 | 先测随机路径取长度基线 |
| 全 403 | WAF | 降速或换 UA |
| 无结果 | 字典小 | 换大字典 |

全站软 404 导致满屏命中；WAF 拦高频；目录名大小写敏感。

## 边界

只在授权目标上爆破。
