# 移动端

## 入口

先取包装信息，再决定静态还是动态。

```bash
apktool d -f SAMPLE.apk -o out
jadx -d jadx-out SAMPLE.apk
aapt dump badging SAMPLE.apk | grep -E 'package|sdkVersion'
```

判定加固：`assets/` 下有 `libjiagu`、`libshell`、`secData` 一类文件即为加固。

```bash
ls out/lib/*/ 2>/dev/null | head -20
unzip -l SAMPLE.apk | grep -Ei 'jiagu|shell|secdata|dexhelp'
```

## 命令

静态：先看 manifest 与导出组件。

```bash
grep -E 'exported|permission|android:name' out/AndroidManifest.xml | head -40
```

脱壳（加固时）：

```bash
objection -g PACKAGE explore -c 'android root disable' 
frida-dexdump -U -f PACKAGE
```

动态：先确认可注入，再 hook 关键判断。

```javascript
Java.perform(function () {
  var Target = Java.use("com.example.Checker");
  Target.verify.implementation = function (a, b) {
    console.log("verify called:", a, b);
    return true;
  };
});
```

```bash
frida -U -f PACKAGE -l hook.js --no-pause
```

证书固定：

```bash
objection -g PACKAGE explore -c 'android sslpinning disable'
```

## 判据

| 判据 | 通过标准 |
|---|---|
| 可注入 | frida 连接成功且能列出进程 |
| 脱壳成功 | 能定位业务 dex 与关键类 |
| hook 命中 | 日志出现目标方法调用与入参 |
| 重打包可用 | 改 manifest 后 `apksigner` 校验通过 |

## 产出

一条可复跑的 hook 脚本 + 命中日志：

```text
目标：com.example.Checker.verify
入参：(true, "2026-12")
返回：true（原逻辑返回 false）
验证：登录成功，界面进入主页
```

## 失败模式

| 现象 | 原因 | 处理 |
|---|---|---|
| frida 找不到进程 | 加固检测或包名错 | `frida-ps -U` 核对，必要时改包名 |
| hook 无输出 | 类被混淆或内联 | 换 hook 点（父类/接口） |
| 脱壳无 dex | 多重加固 | 换 FART 或 dump 内存段 |
| 重打包闪退 | 签名校验 | patch 校验点后再签 |

## 边界

只在自有或授权应用上操作；不接触真实用户数据、不做分发。缺授权标「未验证」。
