# AWS 云渗透

## 入口

先拿身份，再枚举权限，最后找提权链。

```bash
aws sts get-caller-identity
aws iam list-attached-user-policies --user-name USER
```

## 命令

| 目标 | 命令 |
|---|---|
| 身份 | `aws sts get-caller-identity` |
| 列权限 | `aws iam list-attached-user-policies --user-name USER` |
| 仿真 | `aws iam simulate-principal-policy --policy-source-arn ARN --action-names s3:GetObject` |
| 列 bucket | `aws s3 ls` |
| 匿名测 | `aws s3 ls s3://BUCKET --no-sign-request` |
| 元数据 | `curl -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/` |
| IMDSv2 token | `curl -X PUT -H "X-aws-ec2-metadata-token-ttl-seconds: 21600" http://169.254.169.254/latest/api/token` |

## 判据

| 判据 | 通过标准 |
|---|---|
| 有身份 | 返回 ARN |
| 有权限 | `simulate` 返回 `allowed` |
| 可提权 | 命中上表任一条 |

## 产出

一句结论 + 身份形态（IAM 用户 / 角色 / 实例配置）+ 可达资源清单 + 提权链 + 复现命令。

## 失败模式

IMDSv2 强制时先 PUT 拿 token，否则 401。

SCP 与权限边界会砍掉 `iam:PassRole`。

CloudTrail 记录 AssumeRole，短期凭据要在轮转前用完。

## 边界

只在授权账号内操作。
## 提权链

| 权限 | 利用 |
|---|---|
| `iam:PassRole` + `ec2:RunInstances` | 起 EC2 挂高权角色 |
| `iam:PassRole` + `lambda:CreateFunction` | 建 Lambda 执行 |
| `iam:CreatePolicyVersion` | 给自己加 `*` |
| `sts:AssumeRole` | 跨账号跳 |

