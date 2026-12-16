# GCP 云渗透

## 入口

先看账号与项目，再枚举 IAM，最后找提权。

```bash
gcloud auth list
gcloud projects list
```

## 命令

| 目标 | 命令 |
|---|---|
| 当前账号 | `gcloud auth list` |
| 列项目 | `gcloud projects list` |
| 列 IAM | `gcloud projects get-iam-policy PROJECT` |
| 元数据 | `curl -H "Metadata-Flavor: Google" http://169.254.169.254/computeMetadata/v1/instance/service-accounts/default/token` |
| 列 bucket | `gsutil ls` |
| 匿名测 | `gsutil ls gs://BUCKET` |

## 判据

| 判据 | 通过标准 |
|---|---|
| 有账号 | 返回 active 账号 |
| 有项目 | 列表非空 |
| 可提权 | 命中上表 |

## 产出

一句结论 + 身份（服务账号 / 工作负载身份）+ 可达项目与 bucket + 提权链。

## 失败模式

元数据请求要带 `Metadata-Flavor: Google`，否则 403。

工作负载身份绑定限定命名空间，换 Pod 即失效。

服务账号密钥默认禁用，只能走 impersonation。

## 边界

只在授权项目内操作。
## 提权链

| 权限 | 利用 |
|---|---|
| `iam.serviceAccounts.actAs` | 冒充服务账号 |
| `iam.setIamPolicy` | 给自己加 `roles/owner` |
| `compute.instances.create` | 起实例带高权 SA |
| `cloudfunctions.functions.create` | 建函数执行 |

