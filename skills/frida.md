# frida

## 入口

动态注入，hook Java 或 native 方法。

```bash
frida -U -f PACKAGE -l hook.js --no-pause
```

## 命令

| 目标 | 命令 |
|---|---|
| 列进程 | `frida-ps -U` |
| 注入启动 | `frida -U -f PACKAGE -l hook.js` |
| 附着 | `frida -U PACKAGE -l hook.js` |
| 枚举模块 | `frida -U PACKAGE -e "Process.enumerateModules()"` |
| 脱 dex | `frida-dexdump -U -f PACKAGE` |

## 判据

| 判据 | 通过标准 |
|---|---|
| 注入成功 | 输出 hook 日志 |
| 参数可见 | 打印出入参 |
| 返回被改 | 业务走通 |

## 产出

一句结论 + hook 点（模块加偏移）+ 抓到的明文或参数 + 稳定性（是否崩）。

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| 找不到进程 | 加固或包名错 | `frida-ps -U` 核对 |
| hook 无输出 | 类被混淆 | 换父类或接口 |
| 检测退出 | 反调试 | `frida-multiple-unpinning` 或 patch |

## 边界

只在自有或授权应用上操作。
## Hook 模板

```javascript
Java.perform(function () {
  var T = Java.use("com.example.Checker");
  T.verify.implementation = function (a, b) {
    console.log("verify", a, b);
    return true;
  };
});
```

native：

```javascript
Interceptor.attach(Module.findExportByName("libxxx.so", "verify"), {
  onEnter(args) { console.log("arg", args[0]); },
  onLeave(ret) { console.log("ret", ret); }
});
```

