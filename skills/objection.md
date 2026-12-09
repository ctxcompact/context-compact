# objection

## 入口

Frida 的封装工具，命令行直接跑常见 hook。

```bash
objection -g PACKAGE explore
```

## 命令

| 目标 | 命令 |
|---|---|
| 关 SSL pinning | `android sslpinning disable` |
| 关 root 检测 | `android root disable` |
| 列 activity | `android hooking list activities` |
| hook 方法 | `android hooking watch class_method com.a.B.m --dump-args --dump-return` |
| 内存漫游 | `memory search "password"` |
| 导出文件 | `file download /data/data/APP/db/data.db` |

```bash
objection -g PACKAGE explore
android sslpinning disable
android root disable
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 注入成功 | 出现 `(agent) ` 提示符 |
| pinning 关掉 | 抓包能看到明文 |
| hook 命中 | 打印入参与返回 |

`sslpinning disable` 后抓包出明文即通。

## 产出

一条 objection 命令加命中日志。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 连不上 | frida-server 未起 | `adb shell su -c /data/local/tmp/frida-server &` |
| 无输出 | 类名错 | `android hooking list classes` 核对 |
| 被检测 | 加固 | 先脱壳 |

加固与反调试让 attach 失败；多进程应用要指定 pid；Frida 版本与架构不匹配。

## 边界

只在自有或授权应用上操作。
