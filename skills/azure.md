# Azure 云渗透

## 入口

先登录态，再枚举订阅与角色，最后找提权。

```bash
az account show
az role assignment list --assignee USER
```

## 命令

| 目标 | 命令 |
|---|---|
| 当前账号 | `az account show` |
| 列订阅 | `az account list` |
| 列角色 | `az role assignment list --all` |
| 列资源 | `az resource list` |
| 元数据 | `curl -H "Metadata: true" "http://169.254.169.254/metadata/instance?api-version=2021-02-01"` |
| 托管身份 token | `curl -H "Metadata: true" "http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https://management.azure.com/"` |

## 判据

| 判据 | 通过标准 |
|---|---|
| 有登录态 | `az account show` 返回订阅 |
| 有角色 | 输出含 `Owner` 或 `Contributor` |
| 可提权 | 命中上表 |

## 产出

一句结论 + 身份（服务主体 / 托管身份 / 用户）+ 可达订阅与资源组 + 提权链。

## 失败模式

条件访问拦异地登录。

托管身份只在本机可用，导出即失效。

应用密钥需 `Directory.Read` 才读得到。

## 边界

只在授权订阅内操作。
## 提权链

| 角色 | 利用 |
|---|---|
| `Owner` | 直接加角色分配 |
| `User Access Administrator` | 给自己加 `Owner` |
| `Contributor` + 托管身份 | 改 App Service 配置 |
| `Key Vault` 读权限 | 拉密钥 |

