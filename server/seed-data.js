import { hashPassword } from "./auth.js";
import {
  CATEGORIES,
  DEMO_PASSWORD,
  LOW_STOCK_DEFAULT,
  STUDENT_SIGNUP_BALANCE_CENTS,
} from "./constants.js";

export const SEED_PRODUCTS = [
  { id: 1, name: "农夫山泉 饮用天然水", category: "饮料", spec: "550ml", priceCents: 200, emoji: "💧", description: "常温饮用水，夜跑或熬夜补水" },
  { id: 2, name: "可口可乐", category: "饮料", spec: "330ml", priceCents: 300, emoji: "🥤", description: "经典气泡，复习到半夜的快乐水" },
  { id: 3, name: "元气森林 白桃味苏打气泡水", category: "饮料", spec: "480ml", priceCents: 550, emoji: "🍑", description: "0 糖 0 脂，白桃香气的清爽选择" },
  { id: 4, name: "东鹏特饮", category: "饮料", spec: "500ml", priceCents: 500, emoji: "⚡", description: "维生素功能饮料，赶论文前来一瓶" },
  { id: 5, name: "伊利纯牛奶", category: "饮料", spec: "250ml", priceCents: 350, emoji: "🥛", description: "宿舍常备，睡前来一盒" },
  { id: 6, name: "康师傅冰红茶", category: "饮料", spec: "500ml", priceCents: 400, emoji: "🧊", description: "柠檬风味冰红茶，解腻解渴" },
  { id: 7, name: "乐事原味薯片", category: "零食", spec: "70g", priceCents: 600, emoji: "🍟", description: "经典原味薯片，追剧夜宵搭子" },
  { id: 8, name: "奥利奥原味夹心饼干", category: "零食", spec: "116g", priceCents: 550, emoji: "🍪", description: "扭一扭泡一泡，甜口小零食" },
  { id: 9, name: "士力架花生夹心巧克力", category: "零食", spec: "51g", priceCents: 450, emoji: "🍫", description: "横扫饥饿，考试周能量补给" },
  { id: 10, name: "好吃点香脆核桃饼", category: "零食", spec: "108g", priceCents: 400, emoji: "🥠", description: "酥脆咸香，随手一包" },
  { id: 11, name: "康师傅红烧牛肉面", category: "速食", spec: "103g", priceCents: 450, emoji: "🍜", description: "宿舍热水冲泡，深夜热乎一碗" },
  { id: 12, name: "汤达人日式豚骨拉面", category: "速食", spec: "125g", priceCents: 700, emoji: "🍥", description: "浓郁豚骨汤底，升级版泡面" },
  { id: 13, name: "自热米饭 香菇滑鸡", category: "速食", spec: "260g", priceCents: 1500, emoji: "🍱", description: "不用开火，15 分钟吃上热饭" },
  { id: 14, name: "乡巴佬卤蛋", category: "速食", spec: "30g", priceCents: 150, emoji: "🥚", description: "泡面加蛋，咸香入味" },
  { id: 15, name: "双汇鸡肉火腿肠", category: "速食", spec: "60g", priceCents: 250, emoji: "🌭", description: "荤素搭配，夜宵加一根" },
  { id: 16, name: "清风原木抽纸", category: "日用品", spec: "3层 100抽", priceCents: 300, emoji: "🧻", description: "宿舍桌面随手抽，纸张柔软" },
  { id: 17, name: "雕牌旅行装牙膏", category: "日用品", spec: "40g", priceCents: 600, emoji: "🪥", description: "小支便携，临时过夜够用" },
  { id: 18, name: "暖宝宝贴", category: "日用品", spec: "1片", priceCents: 200, emoji: "♨️", description: "冬夜保暖，贴衣不贴身" },
  { id: 19, name: "洁柔湿巾", category: "日用品", spec: "10抽", priceCents: 400, emoji: "🧴", description: "饭后擦手，独立小包" },
  { id: 20, name: "一次性雨衣", category: "日用品", spec: "1件", priceCents: 800, emoji: "🌧️", description: "突然下雨时的应急装备" },
];

const STOCK_SEED = {
  1: [[1, 24], [2, 18], [3, 6], [4, 10], [5, 4], [6, 12], [7, 8], [8, 5, 380], [9, 6], [11, 9], [14, 15], [15, 10], [16, 6], [18, 3]],
  2: [[1, 30], [2, 22], [3, 12], [5, 5], [7, 10], [8, 6], [9, 4], [10, 6], [11, 8], [12, 4, 500], [13, 3], [14, 20], [15, 14], [16, 8], [17, 3], [19, 5], [20, 2]],
  3: [[1, 4], [2, 6], [3, 0], [4, 8], [5, 0], [6, 5], [7, 3, 450], [9, 5], [11, 6], [12, 3], [14, 10], [15, 8], [16, 2], [18, 6]],
  4: [[1, 28], [2, 16], [3, 8], [4, 12], [5, 6], [6, 10], [7, 6], [8, 3], [9, 9], [10, 4, 320], [11, 12], [13, 5], [14, 18], [15, 12], [16, 5], [17, 4], [18, 2], [20, 6]],
};

const SEED_ORDERS = [
  { user: 3, machineId: 2, agoMinutes: 260, status: "picked_up", code: "482913", items: [[2, 1], [7, 1], [15, 2]] },
  { user: 4, machineId: 1, agoMinutes: 200, status: "picked_up", code: "519204", items: [[1, 1], [11, 1], [14, 2]] },
  { user: 2, machineId: 2, agoMinutes: 150, status: "picked_up", code: "730118", items: [[5, 1], [8, 1]] },
  { user: 2, machineId: 2, agoMinutes: 12, status: "pending", code: "631204", items: [[12, 1], [16, 1]] },
  { user: 4, machineId: 4, agoMinutes: 190, status: "cancelled", code: "602471", items: [[4, 1], [13, 1]], cancelledAfterMin: 30 },
  { user: 3, machineId: 4, agoMinutes: 1560, status: "picked_up", code: "845023", items: [[1, 2], [16, 1]] },
  { user: 2, machineId: 1, agoMinutes: 1740, status: "picked_up", code: "391756", items: [[7, 1], [9, 1], [15, 1]] },
  { user: 4, machineId: 2, agoMinutes: 2940, status: "picked_up", code: "928340", items: [[11, 2], [14, 2], [15, 1]] },
  { user: 3, machineId: 3, agoMinutes: 3120, status: "picked_up", code: "256118", items: [[2, 1], [6, 1], [14, 1]] },
  { user: 2, machineId: 4, agoMinutes: 4500, status: "picked_up", code: "704592", items: [[3, 1], [10, 1]] },
  { user: 3, machineId: 1, agoMinutes: 5820, status: "picked_up", code: "583201", items: [[5, 2], [9, 1]] },
  { user: 4, machineId: 3, agoMinutes: 6060, status: "picked_up", code: "669430", items: [[12, 1], [15, 2]] },
  { user: 2, machineId: 2, agoMinutes: 7320, status: "picked_up", code: "417285", items: [[1, 2], [8, 1], [16, 1]] },
  { user: 3, machineId: 4, agoMinutes: 8700, status: "picked_up", code: "950361", items: [[2, 2], [13, 1]] },
  { user: 4, machineId: 2, agoMinutes: 8940, status: "picked_up", code: "328604", items: [[7, 1], [9, 2]] },
];

const SEED_FEEDBACK = [
  { userId: 2, machineId: 3, productId: 3, type: "out_of_stock", note: "2号楼三层柜的白桃气泡水空了两天，麻烦补一下", status: "open", agoMinutes: 60 },
  { userId: 3, machineId: 1, productId: null, type: "jam", note: "1号楼大厅柜输入取货码后柜门没弹开，旁边同学帮我看了一下", status: "open", agoMinutes: 180 },
  { userId: 4, machineId: 2, productId: 13, type: "out_of_stock", note: "自热米饭只剩两盒了", status: "resolved", agoMinutes: 1500, resolvedAgoMinutes: 1200 },
];

const SEED_RESTOCK_LOGS = [
  { machineId: 2, productId: 2, quantity: 12, operatorId: 1, note: "周补货", agoMinutes: 1560 },
  { machineId: 1, productId: 1, quantity: 24, operatorId: 1, note: "周补货", agoMinutes: 1560 },
  { machineId: 3, productId: 12, quantity: 6, operatorId: 1, note: "例行补货", agoMinutes: 600 },
  { machineId: 4, productId: 2, quantity: 8, operatorId: 1, note: "例行补货", agoMinutes: 300 },
];

function isoAgo(now, minutes) {
  return new Date(now - minutes * 60 * 1000).toISOString();
}

function yyyymmdd(dateIso) {
  const d = new Date(new Date(dateIso).getTime() + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

export function buildSeedState() {
  const now = Date.now();
  const userPasswords = {};
  const seededPassword = (() => {
    const prevSeed = globalThis.__SUYE_SEEDING__;
    globalThis.__SUYE_SEEDING__ = true;
    try {
      return hashPassword(DEMO_PASSWORD);
    } finally {
      globalThis.__SUYE_SEEDING__ = prevSeed;
    }
  })();

  const users = [
    { id: 1, username: "hejia", displayName: "何嘉", role: "operator", balanceCents: 0, createdAt: isoAgo(now, 60 * 24 * 30) },
    { id: 2, username: "zhouyuan", displayName: "周予安", role: "student", balanceCents: 5000, createdAt: isoAgo(now, 60 * 24 * 20) },
    { id: 3, username: "linxiao", displayName: "林晓", role: "student", balanceCents: 3000, createdAt: isoAgo(now, 60 * 24 * 18) },
    { id: 4, username: "xuyang", displayName: "许阳", role: "student", balanceCents: 2000, createdAt: isoAgo(now, 60 * 24 * 15) },
  ].map((u) => ({ ...u, passwordHash: seededPassword }));

  const productById = new Map(SEED_PRODUCTS.map((p) => [p.id, p]));
  const products = SEED_PRODUCTS.map((p) => ({ ...p, active: true }));

  const buildings = [
    { id: 1, name: "1号宿舍楼", area: "东区", sortOrder: 1, note: "靠近第一食堂" },
    { id: 2, name: "2号宿舍楼", area: "东区", sortOrder: 2, note: "靠近操场" },
    { id: 3, name: "3号宿舍楼", area: "西区", sortOrder: 3, note: "靠近西门" },
  ];

  const machines = [
    { id: 1, code: "1-01", name: "1号楼大厅柜", buildingId: 1, location: "一层大厅东侧", status: "online", lastRestockAt: isoAgo(now, 2880), note: "饮料 + 速食" },
    { id: 2, code: "2-01", name: "2号楼大厅柜", buildingId: 2, location: "一层门厅", status: "online", lastRestockAt: isoAgo(now, 1440), note: "品类最全" },
    { id: 3, code: "2-02", name: "2号楼三层柜", buildingId: 2, location: "三层楼梯口", status: "online", lastRestockAt: isoAgo(now, 4320), note: "夜间补给点" },
    { id: 4, code: "3-01", name: "3号楼大厅柜", buildingId: 3, location: "一层宿管室旁", status: "online", lastRestockAt: isoAgo(now, 1740), note: "日用品较多" },
  ];

  let stockId = 1;
  const stock = [];
  for (const [machineIdText, rows] of Object.entries(STOCK_SEED)) {
    const machineId = Number(machineIdText);
    for (const [productId, quantity, discountPriceCents] of rows) {
      const product = productById.get(productId);
      stock.push({
        id: stockId++,
        machineId,
        productId,
        quantity,
        lowThreshold: LOW_STOCK_DEFAULT,
        discountPriceCents: discountPriceCents ?? null,
        discountLabel: discountPriceCents ? "临期特价" : null,
        updatedAt: isoAgo(now, 120 + ((machineId * 37 + productId * 13) % 600)),
      });
    }
  }

  let orderItemId = 1;
  let orderId = 1;
  const orders = [];
  const orderItems = [];
  for (const spec of SEED_ORDERS) {
    const createdAt = isoAgo(now, spec.agoMinutes);
    const lines = spec.items.map(([productId, quantity]) => {
      const product = productById.get(productId);
      return { product, quantity };
    });
    const totalCents = lines.reduce((sum, l) => sum + l.product.priceCents * l.quantity, 0);
    const isPending = spec.status === "pending";
    const order = {
      id: orderId,
      orderNo: `SY${yyyymmdd(createdAt)}-${String(orderId).padStart(4, "0")}`,
      userId: spec.user,
      machineId: spec.machineId,
      pickupCode: spec.code,
      status: spec.status,
      totalCents,
      createdAt,
      expiresAt: new Date(new Date(createdAt).getTime() + (isPending ? 2 * 60 * 60 * 1000 : 60 * 60 * 1000)).toISOString(),
      pickedUpAt: spec.status === "picked_up" ? isoAgo(now, spec.agoMinutes - 8) : null,
      cancelledAt: spec.status === "cancelled" ? isoAgo(now, spec.agoMinutes - (spec.cancelledAfterMin ?? 20)) : null,
      expiredAt: null,
    };
    orders.push(order);
    for (const line of lines) {
      orderItems.push({
        id: orderItemId++,
        orderId,
        productId: line.product.id,
        productName: line.product.name,
        unitPriceCents: line.product.priceCents,
        quantity: line.quantity,
        lineTotalCents: line.product.priceCents * line.quantity,
        emoji: line.product.emoji,
        spec: line.product.spec,
      });
    }
    orderId += 1;
  }

  const feedback = SEED_FEEDBACK.map((f, index) => ({
    id: index + 1,
    userId: f.userId,
    machineId: f.machineId,
    productId: f.productId ?? null,
    type: f.type,
    note: f.note,
    status: f.status,
    createdAt: isoAgo(now, f.agoMinutes),
    resolvedAt: f.status === "resolved" ? isoAgo(now, f.resolvedAgoMinutes ?? 30) : null,
    resolvedBy: f.status === "resolved" ? 1 : null,
  }));

  const restockLogs = SEED_RESTOCK_LOGS.map((log, index) => ({
    id: index + 1,
    machineId: log.machineId,
    productId: log.productId,
    quantity: log.quantity,
    operatorId: log.operatorId,
    note: log.note,
    createdAt: isoAgo(now, log.agoMinutes),
  }));

  return {
    meta: {
      version: 1,
      seededAt: new Date(now).toISOString(),
      categories: CATEGORIES,
    },
    users,
    sessions: [],
    buildings,
    machines,
    products,
    stock,
    orders,
    orderItems,
    feedback,
    restockLogs,
    nextIds: {
      user: 5,
      order: orders.length + 1,
      orderItem: orderItemId,
      feedback: feedback.length + 1,
      restock: restockLogs.length + 1,
      stock: stockId,
    },
  };
}

export function demoBalanceCents() {
  return STUDENT_SIGNUP_BALANCE_CENTS;
}
