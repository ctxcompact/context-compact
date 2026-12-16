# 反作弊对抗

## 入口

三样先定：产品与版本（ACE / BattlEye / EAC / Vanguard）、权限层级（用户态 / 内核态）、校验面。

```bash
driverquery /v | findstr /i "ace battleye eac vgk vgc"
sc query vgk
fltmc filters
```

`vk*` 或 `vgc` 在跑 = 内核态，用户态改内存基本无效。先判层级再选手段。

## 命令

用户态面：抹 PE 头特征（`MZ`、`PE\0\0`、节名）；从 `PEB->Ldr` 摘链，三条链表（`InLoadOrder`、`InMemoryOrder`、`InInitializationOrder`）都要摘；线程起始地址落回合法模块区间；`Nt*` 桩被 inline hook 时改直连 syscall（`mov r10, rcx` + 序号的写法）。

驱动与服务：

```bash
wevtutil qe System /q:"*[System[(EventID=7045)]]" /c:5 /f:text
```

内核态面：`ObRegisterCallbacks` 拦 `OpenProcess`、`MmCopyVirtualMemory` 读内存，驱动需有效签名。本卡不实现。

## 判据

Process Hacker 模块列表与干净启动一致。

内存扫描器按已知特征扫不到目标签名。

`OpenProcess` 返回 `STATUS_ACCESS_DENIED` = 句柄回调生效。

## 产出

层级判定 + 用户态可行面 + 被拦点返回码 + 需内核态才能过的清单。

## 失败模式

Vanguard 开机自启并持有句柄，用户态写入必被拦。

三条链表只摘一处，遍历仍找得到。

按页签名扫描，只改一部分仍命中。

直连 syscall 被 ETW 或内核回调记录。

完整性校验比对磁盘映像哈希，改内存不触发，改文件触发。

## 边界

只在自有账号与本地对局测试。不参与排位，不破坏他人对局。不逆向驱动签名（属逆向域）。不批量分发。
