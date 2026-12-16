# 进程注入与内存修改

## 入口

三样先定：目标进程、当前权限、落地形态。

```bash
tasklist /FI "IMAGENAME eq TARGET.exe" /v
whoami /priv | findstr /i "SeDebugPrivilege"
```

`SeDebugPrivilege` 显示 `Enabled` 才能跨用户 `OpenProcess`。只有 `Disabled` 时用 `AdjustTokenPrivileges` 打开。

## 命令

四步远线程（最稳）：

```cpp
HANDLE h = OpenProcess(PROCESS_ALL_ACCESS, FALSE, pid);
void *p = VirtualAllocEx(h, nullptr, n, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
WriteProcessMemory(h, p, payload, n, &written);
VirtualProtectEx(h, p, n, PAGE_EXECUTE_READ, &old);
CreateRemoteThread(h, nullptr, 0, (LPTHREAD_START_ROUTINE)p, nullptr, 0, &tid);
```

只改数据不改指令：`ReadProcessMemory` / `WriteProcessMemory` 改血量、坐标、计时，不碰代码页，检出面最小。

APC：`QueueUserAPC` 投到可警告线程，挂起再唤醒最稳。

镂空：`CreateProcess(SUSPENDED)` → `NtUnmapViewOfSection` 卸原镜像 → 按原 `ImageBase` 写新 PE → `SetThreadContext` 改入口 → `ResumeThread`。

手动映射：自解析导入表与重定位，逐块写入，`NtCreateThreadEx` 起线程，不落磁盘。

## 判据

注入成：Process Hacker 的 Modules 页多出模块；Threads 页出现起始地址不在任何模块区间的线程。

外部读写成：改值后画面与内存同步变化，进程不崩，连续 5 分钟无异常退出。

## 产出

一句结论 + 权限前提 + 注入形态 + 模块或线程证据 + 崩溃复现条件。

## 失败模式

PPL 进程，`OpenProcess` 返回 `STATUS_ACCESS_DENIED`。

x64 注入 WOW64 进程，代码执行到一半崩溃。

写入后没改 `PAGE_EXECUTE_READ`，DEP 拦下。

目标自检线程起始地址落在堆区，立刻终止进程。

`CreateRemoteThread` 被 ETW 的 `Threat-Intelligence` 提供程序记录。

## 边界

只对自有或授权样本、离线环境。不在他人机器落地。不写持久化（服务、计划任务、注册表 Run）。
