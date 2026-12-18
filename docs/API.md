# API 文档

所有接口统一返回 JSON 包裹格式：

```json
{ "ok": true, "data": {} }
{ "ok": false, "error": "错误说明" }
```

认证使用 HttpOnly 会话 Cookie（名称 `suye_session`，有效期 7 天）。登录 / 注册成功时通过 `Set-Cookie` 下发；退出时清除。

## 接口一览

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/api/health` | 公开 | 健康检查 |
| GET | `/api/meta` | 公开 | 站点配置、分类、反馈类型、体验账号信息 |
| GET | `/api/stats` | 公开 | 首页统计（楼栋、柜机、商品、今日订单） |
| POST | `/api/auth/register` | 公开 | 注册学生账号（赠送 ¥30 开户体验金）并登录 |
| POST | `/api/auth/login` | 公开 | 登录（用户名 + 密码） |
| POST | `/api/auth/logout` | 登录 | 退出并清除会话 |
| GET | `/api/auth/me` | 可选 | 当前登录用户（未登录为 `null`） |
| GET | `/api/buildings` | 公开 | 楼栋列表及每栋楼下的柜机摘要 |
| GET | `/api/machines` | 公开 | 柜机列表（可用 `buildingId` 过滤） |
| GET | `/api/machines/:id` | 公开 | 柜机详情与柜内商品（可用 `category` / `q` 过滤） |
| GET | `/api/search?q=` | 公开 | 按商品名 / 分类 / 描述搜索，返回有货柜机 |
| GET | `/api/orders/mine` | 登录 | 我的订单与账户余额 |
| POST | `/api/orders` | 学生 | 提交订单（扣库存与账户余额，生成 6 位取货码） |
| POST | `/api/orders/:id/cancel` | 登录 | 取消自己的待取货订单（退回余额与库存） |
| POST | `/api/terminal/pickup` | 公开 | 取货台输码取货（校验柜机 / 取货码 / 状态） |
| POST | `/api/feedback` | 学生 | 提交缺货 / 卡货 / 其他反馈 |
| GET | `/api/operator/overview` | 运营 | 运营概览：销售、预警、反馈、热销、最新订单 |
| GET | `/api/operator/inventory?machineId=` | 运营 | 指定柜机库存、补货建议、补货记录 |
| POST | `/api/operator/restock` | 运营 | 补货入库（累加库存并写日志） |
| POST | `/api/operator/inventory/discount` | 运营 | 设置 / 取消某柜机商品的临期特价（分） |
| POST | `/api/operator/machines/:id/status` | 运营 | 切换柜机 `online` / `maintenance` |
| GET | `/api/operator/feedback` | 运营 | 反馈列表（待处理优先） |
| POST | `/api/operator/feedback/:id/resolve` | 运营 | 标记反馈已处理 |

## 主要请求示例

### 登录

```http
POST /api/auth/login
Content-Type: application/json

{ "username": "zhouyuan", "password": "<体验密码>" }
```

### 下单

```http
POST /api/orders
Content-Type: application/json
Cookie: suye_session=<token>

{
  "machineId": 2,
  "items": [
    { "productId": 1, "quantity": 2 },
    { "productId": 12, "quantity": 1 }
  ]
}
```

返回：

```json
{
  "ok": true,
  "data": {
    "order": {
      "id": 16,
      "orderNo": "SY20261218-0016",
      "pickupCode": "870939",
      "status": "pending",
      "totalCents": 900,
      "expiresAt": "2026-12-19T01:24:00.000Z",
      "items": []
    },
    "balanceCents": 4100,
    "notice": "取货码 870939，请在 2 小时内到 2号楼大厅柜 的取货台取货"
  }
}
```

### 取货台取货

```http
POST /api/terminal/pickup
Content-Type: application/json

{ "machineId": 2, "code": "870939" }
```

- 取货码不存在：`404 取货码不存在，请核对后重试`
- 不属于当前柜机：`409 取货码不属于这台机器，请到「xxx」取货`
- 已取货 / 已取消 / 已过期：分别返回对应的 `409` 文案

### 补货入库

```http
POST /api/operator/restock
Content-Type: application/json
Cookie: sueye_session=<operator token>

{ "machineId": 3, "productId": 3, "quantity": 12, "note": "日常补货" }
```

## 业务约束

- 学生账号只能操作自己的订单；运营账号不能下单，学生账号不能访问运营接口。
- 单件商品每次最多购买 99 件；数量与金额均为整数分。
- 库存与余额在下单时同步扣减；取消或 2 小时过期后备货与余额自动退回。
- 取货码为 6 位数字，在所有订单中唯一（优先匹配待取货订单）。
- 所有接口在服务端进行参数校验与权限校验，错误以中文文案直接返回给前端展示。
