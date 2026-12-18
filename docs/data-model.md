# 数据模型与业务规则

本项目的数据以单个状态对象保存（本机写入 `data/store.json`，线上写入 Durable Object `vending-state` 的存储 key `state`）。状态对象是纯 JSON，便于备份、重置与迁移到 SQLite / D1。

## 状态结构

### meta

| 字段 | 说明 |
|---|---|
| version | 状态结构版本（当前为 1） |
| seededAt | 初始化时间（ISO 8601） |
| categories | 商品分类：`饮料`、`零食`、`速食`、`日用品` |

### users

```json
{ "id": 2, "username": "zhouyuan", "displayName": "周予安", "role": "student", "balanceCents": 5000, "passwordHash": "...", "createdAt": "..." }
```

- `role`：`student` 或 `operator`
- 密码使用 `scrypt + 随机盐` 哈希（Cloudflare Worker 环境使用加盐 SHA-256 以适配 CPU 限额）
- `balanceCents`：账户余额（单位：分）

### sessions

```json
{ "tokenHash": "sha256(token)", "userId": 2, "expiresAt": 1790000000000 }
```

会话有效期 7 天，Cookie 为 HttpOnly、SameSite=Lax。

### buildings / machines

| 集合 | 主要字段 |
|---|---|
| buildings | `id`、`name`（1号宿舍楼 / 2号宿舍楼 / 3号宿舍楼）、`area`、`sortOrder`、`note` |
| machines | `id`、`code`、`name`、`buildingId`、`location`、`status`（`online` / `maintenance`）、`lastRestockAt` |

首批数据共 3 栋楼、4 台柜机：

| 楼栋 | 柜机 | 位置 |
|---|---|---|
| 1号宿舍楼 | 1号楼大厅柜 | 一层大厅东侧 |
| 2号宿舍楼 | 2号楼大厅柜 | 一层门厅 |
| 2号宿舍楼 | 2号楼三层柜 | 三层楼梯口 |
| 3号宿舍楼 | 3号楼大厅柜 | 一层宿管室旁 |

### products

```json
{ "id": 12, "name": "汤达人日式豚骨拉面", "category": "速食", "spec": "125g", "priceCents": 700, "emoji": "🍥", "description": "...", "active": true }
```

首批共 20 个商品：饮料 6 个、零食 4 个、速食 5 个、日用品 5 个。

### stock（柜机 × 商品）

```json
{ "id": 1, "machineId": 2, "productId": 12, "quantity": 4, "lowThreshold": 5, "discountPriceCents": 500, "discountLabel": "临期特价", "updatedAt": "..." }
```

- 库存状态：`quantity <= 0` → `out`（售罄）；`quantity <= lowThreshold` → `low`（偏低）；否则 `ok`
- 若设置 `discountPriceCents`，展示与结算均使用特价，原价划线展示
- 首批共 63 条库存记录，其中部分商品处于偏低 / 售罄 / 临期特价状态

### orders / orderItems

```json
{
  "id": 16, "orderNo": "SY20261218-0016", "userId": 2, "machineId": 2,
  "pickupCode": "870939", "status": "pending", "totalCents": 900,
  "createdAt": "...", "expiresAt": "...", "pickedUpAt": null, "cancelledAt": null, "expiredAt": null
}
```

```json
{ "id": 21, "orderId": 16, "productId": 1, "productName": "农夫山泉 饮用天然水", "unitPriceCents": 200, "quantity": 2, "lineTotalCents": 400, "emoji": "💧", "spec": "550ml" }
```

订单状态机：

```text
pending（待取货） ──取货成功──▶ picked_up（已取货）
        │
        ├──用户取消──▶ cancelled（已取消，退回余额与库存）
        └──超过 2 小时──▶ expired（已过期，自动退回余额与库存）
```

- 下单时按 `生效单价 × 数量` 计算总额，账户余额不足返回 `402`
- 取货码为 6 位数字，在所有订单中唯一
- 订单条目保存商品名称 / 单价 / 规格 / emoji 快照，商品后续改价不影响历史订单

### feedback

```json
{ "id": 4, "userId": 2, "machineId": 3, "productId": 3, "type": "out_of_stock", "note": "...", "status": "open", "createdAt": "...", "resolvedAt": null, "resolvedBy": null }
```

- `type`：`out_of_stock`（缺货）、`jam`（卡货 / 柜门未弹开）、`other`（其他问题）
- `status`：`open`（待处理）→ `resolved`（已处理，记录处理时间与处理人）

### restockLogs

```json
{ "id": 5, "machineId": 3, "productId": 3, "quantity": 12, "operatorId": 1, "note": "日常补货", "createdAt": "..." }
```

### nextIds

各集合的自增 ID 计数器（`user`、`order`、`orderItem`、`feedback`、`restock`、`stock`）。

## 统计口径

- **今日销售额**：按北京时间当天创建的 `pending` + `picked_up` 订单金额合计（`cancelled` / `expired` 不计入）
- **近 7 天销售**：按北京时间近 7 个自然日聚合已支付订单（含待取货与已取货）
- **低库存预警**：`quantity <= lowThreshold` 的柜机商品条目（含售罄），默认预警线 5 件
- **补货建议**：`max(0, 10 - quantity)`，运营台默认填入补货数量
- **热销商品**：按已支付订单的销量降序，取前 6 名

## 初始试点数据规模

| 项目 | 数量 |
|---|---|
| 账号 | 4（1 运营 + 3 学生） |
| 楼栋 / 柜机 | 3 栋 / 4 台 |
| 商品 / 库存记录 | 20 个 / 63 条 |
| 历史订单（近 7 天） | 15 条（含 1 条待取货、1 条已取消） |
| 反馈 | 3 条（2 待处理、1 已处理） |
| 补货记录 | 4 条 |
