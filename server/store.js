import {
  APP_NAME,
  CATEGORIES,
  DEMO_PASSWORD,
  FEEDBACK_TYPES,
  LOW_STOCK_DEFAULT,
  ORDER_TTL_MS,
  RESTOCK_TARGET,
  SESSION_TTL_MS,
  STUDENT_SIGNUP_BALANCE_CENTS,
} from "./constants.js";
import {
  AppError,
  badRequest,
  conflict,
  forbidden,
  notFound,
  unauthorized,
} from "./errors.js";
import {
  hashPassword,
  randomDigits,
  randomHex,
  sha256,
  verifyPassword,
} from "./auth.js";

const CATEGORY_ORDER = new Map(CATEGORIES.map((name, index) => [name, index]));
const FEEDBACK_TYPE_LABEL = new Map(FEEDBACK_TYPES.map((item) => [item.value, item.label]));

function isoNow() {
  return new Date().toISOString();
}

function beijingDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function formatYuan(cents) {
  return (Number(cents) / 100).toFixed(2);
}

function toPositiveInt(value, field, { min = 1, max = 99 } = {}) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw badRequest(`${field}需为 ${min}—${max} 的整数`);
  }
  return n;
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    username: row.username,
    displayName: row.displayName,
    role: row.role,
    balanceCents: Number(row.balanceCents || 0),
    createdAt: row.createdAt,
  };
}


export class VendingStore {
  constructor(state, { onChange = null } = {}) {
    this.state = state;
    this.onChange = onChange;
    this.dirty = false;
  }

  touch() {
    this.dirty = true;
    if (this.onChange) this.onChange(this);
  }

  resetDirty() {
    this.dirty = false;
  }

  nextId(kind) {
    const ids = (this.state.nextIds ||= {});
    const value = Number(ids[kind] || 1);
    ids[kind] = value + 1;
    return value;
  }

  // ---------------- users & sessions ----------------

  findUserById(id) {
    return this.state.users.find((u) => Number(u.id) === Number(id)) || null;
  }

  findUserByUsername(username) {
    const key = String(username || "").trim().toLowerCase();
    return this.state.users.find((u) => String(u.username).toLowerCase() === key) || null;
  }

  register({ username, displayName, password }) {
    const cleanUsername = String(username || "").trim();
    const cleanName = String(displayName || "").trim();
    const cleanPassword = String(password || "");
    if (!/^[A-Za-z][A-Za-z0-9_]{2,19}$/.test(cleanUsername)) {
      throw badRequest("用户名需以字母开头，由 3—20 位字母、数字或下划线组成");
    }
    if (cleanName.length < 1 || cleanName.length > 20) {
      throw badRequest("昵称需为 1—20 个字");
    }
    if (cleanPassword.length < 6 || cleanPassword.length > 64) {
      throw badRequest("密码需为 6—64 位");
    }
    if (this.findUserByUsername(cleanUsername)) {
      throw conflict("这个用户名已被使用，换一个试试");
    }
    const user = {
      id: this.nextId("user"),
      username: cleanUsername,
      displayName: cleanName,
      role: "student",
      balanceCents: STUDENT_SIGNUP_BALANCE_CENTS,
      passwordHash: hashPassword(cleanPassword),
      createdAt: isoNow(),
    };
    this.state.users.push(user);
    this.touch();
    return publicUser(user);
  }

  login({ username, password }) {
    const user = this.findUserByUsername(username);
    if (!user || !verifyPassword(String(password || ""), user.passwordHash)) {
      throw new AppError(401, "用户名或密码不正确");
    }
    return publicUser(user);
  }

  createSession(userId) {
    const token = randomHex(32);
    const now = Date.now();
    this.state.sessions = this.state.sessions.filter((s) => Number(s.expiresAt) > now);
    const expiresAt = now + SESSION_TTL_MS;
    this.state.sessions.push({ tokenHash: sha256(token), userId: Number(userId), expiresAt });
    this.touch();
    return { token, expiresAt };
  }

  getSessionUser(token) {
    if (!token) return null;
    const tokenHash = sha256(token);
    const session = this.state.sessions.find((s) => s.tokenHash === tokenHash);
    if (!session) return null;
    if (Number(session.expiresAt) < Date.now()) return null;
    const user = this.findUserById(session.userId);
    return user ? publicUser(user) : null;
  }

  deleteSession(token) {
    if (!token) return;
    const tokenHash = sha256(token);
    const before = this.state.sessions.length;
    this.state.sessions = this.state.sessions.filter((s) => s.tokenHash !== tokenHash);
    if (before !== this.state.sessions.length) this.touch();
  }

  // ---------------- catalog ----------------

  getMeta() {
    const studentDemo = this.findUserByUsername("zhouyuan") || this.state.users.find((u) => u.role === "student");
    const operatorDemo = this.findUserByUsername("hejia") || this.state.users.find((u) => u.role === "operator");
    return {
      appName: APP_NAME,
      demo: {
        student: {
          username: studentDemo?.username || "zhouyuan",
          displayName: studentDemo?.displayName || "学生账号",
          password: DEMO_PASSWORD,
        },
        operator: {
          username: operatorDemo?.username || "hejia",
          displayName: operatorDemo?.displayName || "运营账号",
          password: DEMO_PASSWORD,
        },
        password: DEMO_PASSWORD,
      },
      categories: CATEGORIES,
      feedbackTypes: FEEDBACK_TYPES,
      lowStockDefault: LOW_STOCK_DEFAULT,
      restockTarget: RESTOCK_TARGET,
      orderTtlMinutes: Math.round(ORDER_TTL_MS / 60000),
      signupBalanceCents: STUDENT_SIGNUP_BALANCE_CENTS,
    };
  }

  getStats() {
    const activeProducts = this.state.products.filter((p) => p.active !== false);
    const todayKey = beijingDateKey(Date.now());
    const todayPaid = this.state.orders.filter(
      (o) => ["pending", "picked_up"].includes(o.status) && beijingDateKey(o.createdAt) === todayKey,
    );
    const todayPickedUp = this.state.orders.filter(
      (o) => o.status === "picked_up" && o.pickedUpAt && beijingDateKey(o.pickedUpAt) === todayKey,
    );
    const categoryCounts = {};
    for (const name of CATEGORIES) categoryCounts[name] = 0;
    for (const product of activeProducts) {
      categoryCounts[product.category] = (categoryCounts[product.category] || 0) + 1;
    }
    return {
      buildings: this.state.buildings.length,
      machines: this.state.machines.length,
      onlineMachines: this.state.machines.filter((m) => m.status === "online").length,
      products: activeProducts.length,
      stockUnits: this.state.stock.reduce((sum, row) => sum + Number(row.quantity || 0), 0),
      inStockSkuCount: this.state.stock.filter((row) => Number(row.quantity) > 0).length,
      todayOrders: todayPaid.length,
      todayPickedUp: todayPickedUp.length,
      categoryCounts,
    };
  }

  productById(productId) {
    return this.state.products.find((p) => Number(p.id) === Number(productId)) || null;
  }

  buildingById(buildingId) {
    return this.state.buildings.find((b) => Number(b.id) === Number(buildingId)) || null;
  }

  machineById(machineId) {
    return this.state.machines.find((m) => Number(m.id) === Number(machineId)) || null;
  }

  stockRow(machineId, productId) {
    return (
      this.state.stock.find(
        (row) => Number(row.machineId) === Number(machineId) && Number(row.productId) === Number(productId),
      ) || null
    );
  }

  stockStateOf(row) {
    if (Number(row.quantity) <= 0) return "out";
    if (Number(row.quantity) <= Number(row.lowThreshold || LOW_STOCK_DEFAULT)) return "low";
    return "ok";
  }

  effectivePriceCents(product, row) {
    if (row && row.discountPriceCents !== null && row.discountPriceCents !== undefined) {
      return Number(row.discountPriceCents);
    }
    return Number(product.priceCents);
  }

  machineSummary(machine) {
    const building = this.buildingById(machine.buildingId);
    const rows = this.state.stock.filter((row) => Number(row.machineId) === Number(machine.id));
    const withProduct = rows
      .map((row) => ({ row, product: this.productById(row.productId) }))
      .filter((item) => item.product && item.product.active !== false);
    const inStock = withProduct.filter((item) => Number(item.row.quantity) > 0);
    const categories = [...new Set(withProduct.map((item) => item.product.category))];
    return {
      id: Number(machine.id),
      code: machine.code,
      name: machine.name,
      buildingId: Number(machine.buildingId),
      buildingName: building?.name || "",
      buildingArea: building?.area || "",
      location: machine.location,
      status: machine.status,
      note: machine.note || "",
      lastRestockAt: machine.lastRestockAt || null,
      skuCount: withProduct.length,
      inStockSkuCount: inStock.length,
      totalUnits: withProduct.reduce((sum, item) => sum + Number(item.row.quantity || 0), 0),
      lowCount: withProduct.filter((item) => this.stockStateOf(item.row) === "low").length,
      outCount: withProduct.filter((item) => this.stockStateOf(item.row) === "out").length,
      hasDiscount: withProduct.some(
        (item) => item.row.discountPriceCents !== null && item.row.discountPriceCents !== undefined && Number(item.row.quantity) > 0,
      ),
      categories,
    };
  }

  listBuildings() {
    const buildings = [...this.state.buildings].sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder));
    return buildings.map((building) => {
      const machines = this.state.machines
        .filter((m) => Number(m.buildingId) === Number(building.id))
        .sort((a, b) => Number(a.id) - Number(b.id))
        .map((m) => this.machineSummary(m));
      return {
        id: Number(building.id),
        name: building.name,
        area: building.area || "",
        note: building.note || "",
        machineCount: machines.length,
        onlineCount: machines.filter((m) => m.status === "online").length,
        inStockSkuCount: machines.reduce((sum, m) => sum + m.inStockSkuCount, 0),
        totalUnits: machines.reduce((sum, m) => sum + m.totalUnits, 0),
        machines,
      };
    });
  }

  listMachines(buildingId) {
    const list = buildingId
      ? this.state.machines.filter((m) => Number(m.buildingId) === Number(buildingId))
      : this.state.machines;
    return [...list]
      .sort((a, b) => Number(a.buildingId) - Number(b.buildingId) || Number(a.id) - Number(b.id))
      .map((m) => this.machineSummary(m));
  }

  getMachineDetail(machineId, { category, q } = {}) {
    const machine = this.machineById(machineId);
    if (!machine) throw notFound("这台机器不存在或已下线");
    const building = this.buildingById(machine.buildingId);
    const keyword = String(q || "").trim().toLowerCase();
    const categoryFilter = category && category !== "全部" ? String(category) : "";
    const allRows = this.state.stock.filter((row) => Number(row.machineId) === Number(machine.id));
    const items = allRows
      .map((row) => ({ row, product: this.productById(row.productId) }))
      .filter((item) => item.product && item.product.active !== false)
      .map(({ row, product }) => ({
        productId: Number(product.id),
        name: product.name,
        category: product.category,
        spec: product.spec || "",
        emoji: product.emoji || "📦",
        description: product.description || "",
        priceCents: Number(product.priceCents),
        effectivePriceCents: this.effectivePriceCents(product, row),
        discountPriceCents:
          row.discountPriceCents !== null && row.discountPriceCents !== undefined
            ? Number(row.discountPriceCents)
            : null,
        discountLabel: row.discountLabel || null,
        quantity: Number(row.quantity || 0),
        lowThreshold: Number(row.lowThreshold || LOW_STOCK_DEFAULT),
        stockState: this.stockStateOf(row),
        updatedAt: row.updatedAt || null,
      }))
      .filter((item) => {
        if (categoryFilter && item.category !== categoryFilter) return false;
        if (keyword) {
          const hay = `${item.name} ${item.category} ${item.spec} ${item.description}`.toLowerCase();
          if (!hay.includes(keyword)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ca = CATEGORY_ORDER.get(a.category) ?? 99;
        const cb = CATEGORY_ORDER.get(b.category) ?? 99;
        return ca - cb || a.productId - b.productId;
      });
    const categories = [...new Set(
      allRows
        .map((row) => this.productById(row.productId))
        .filter((p) => p && p.active !== false)
        .map((p) => p.category),
    )].sort((a, b) => (CATEGORY_ORDER.get(a) ?? 99) - (CATEGORY_ORDER.get(b) ?? 99));
    const summary = this.machineSummary(machine);
    return {
      machine: {
        ...summary,
        building: building ? { id: Number(building.id), name: building.name, area: building.area || "" } : null,
      },
      building: building ? { id: Number(building.id), name: building.name, area: building.area || "" } : null,
      items,
      itemCount: items.length,
      categories,
      stats: {
        skuCount: summary.skuCount,
        inStockSkuCount: summary.inStockSkuCount,
        totalUnits: summary.totalUnits,
        lowCount: summary.lowCount,
        outCount: summary.outCount,
      },
    };
  }

  searchProducts(q) {
    const keyword = String(q || "").trim().toLowerCase();
    if (!keyword) return { query: "", results: [] };
    const matches = this.state.products
      .filter((p) => p.active !== false)
      .filter((p) =>
        `${p.name} ${p.category} ${p.spec || ""} ${p.description || ""}`.toLowerCase().includes(keyword),
      )
      .slice(0, 12);
    const results = matches.map((product) => {
      const machines = this.state.stock
        .filter((row) => Number(row.productId) === Number(product.id) && Number(row.quantity) > 0)
        .map((row) => {
          const machine = this.machineById(row.machineId);
          if (!machine) return null;
          const building = this.buildingById(machine.buildingId);
          const summary = this.machineSummary(machine);
          return {
            machineId: Number(machine.id),
            machineName: summary.name,
            location: summary.location,
            status: summary.status,
            buildingId: summary.buildingId,
            buildingName: building?.name || "",
            quantity: Number(row.quantity),
            priceCents: Number(product.priceCents),
            effectivePriceCents: this.effectivePriceCents(product, row),
          };
        })
        .filter(Boolean)
        .sort((a, b) => b.quantity - a.quantity);
      return {
        product: {
          id: Number(product.id),
          name: product.name,
          category: product.category,
          spec: product.spec || "",
          emoji: product.emoji || "📦",
          description: product.description || "",
          priceCents: Number(product.priceCents),
        },
        machines,
      };
    });
    return { query: String(q || "").trim(), results };
  }

  // ---------------- orders ----------------

  orderItemsFor(orderId) {
    return this.state.orderItems.filter((item) => Number(item.orderId) === Number(orderId));
  }

  orderDetail(order) {
    const machine = this.machineById(order.machineId);
    const building = machine ? this.buildingById(machine.buildingId) : null;
    const owner = this.findUserById(order.userId);
    const machineSummary = machine
      ? {
          id: Number(machine.id),
          code: machine.code,
          name: machine.name,
          location: machine.location,
          status: machine.status,
          buildingId: Number(machine.buildingId),
          buildingName: building?.name || "",
        }
      : null;
    return {
      id: Number(order.id),
      orderNo: order.orderNo,
      pickupCode: order.pickupCode,
      status: order.status,
      totalCents: Number(order.totalCents),
      createdAt: order.createdAt,
      expiresAt: order.expiresAt,
      pickedUpAt: order.pickedUpAt || null,
      cancelledAt: order.cancelledAt || null,
      expiredAt: order.expiredAt || null,
      machine: machineSummary,
      building: building ? { id: Number(building.id), name: building.name, area: building.area || "" } : null,
      user: owner ? { id: Number(owner.id), displayName: owner.displayName } : null,
      items: this.orderItemsFor(order.id).map((item) => ({
        productId: Number(item.productId),
        productName: item.productName,
        unitPriceCents: Number(item.unitPriceCents),
        quantity: Number(item.quantity),
        lineTotalCents: Number(item.lineTotalCents),
        emoji: item.emoji || "📦",
        spec: item.spec || "",
      })),
    };
  }

  expireStaleOrders(nowMs = Date.now()) {
    let changed = false;
    for (const order of this.state.orders) {
      if (order.status !== "pending") continue;
      const expiresAtMs = new Date(order.expiresAt).getTime();
      if (Number.isNaN(expiresAtMs) || expiresAtMs >= nowMs) continue;
      order.status = "expired";
      order.expiredAt = new Date(nowMs).toISOString();
      const owner = this.findUserById(order.userId);
      if (owner) owner.balanceCents = Number(owner.balanceCents || 0) + Number(order.totalCents || 0);
      for (const item of this.orderItemsFor(order.id)) {
        const stock = this.stockRow(order.machineId, item.productId);
        if (stock) {
          stock.quantity = Number(stock.quantity || 0) + Number(item.quantity || 0);
          stock.updatedAt = new Date(nowMs).toISOString();
        }
      }
      changed = true;
    }
    if (changed) this.touch();
    return changed;
  }

  createOrder(userId, machineId, rawItems) {
    this.expireStaleOrders();
    const user = this.findUserById(userId);
    if (!user) throw unauthorized();
    if (user.role !== "student") {
      throw forbidden("运营账号不参与下单，请使用学生账号");
    }
    const machine = this.machineById(machineId);
    if (!machine) throw notFound("这台机器不存在或已下线");
    if (machine.status !== "online") {
      throw conflict("这台机器正在维护中，暂时不能下单");
    }
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      throw badRequest("请先选择要购买的商品");
    }
    const aggregated = new Map();
    for (const raw of rawItems) {
      const productId = Number(raw?.productId);
      if (!Number.isInteger(productId) || productId <= 0) throw badRequest("商品参数不正确");
      const quantity = toPositiveInt(raw?.quantity, "商品数量");
      aggregated.set(productId, (aggregated.get(productId) || 0) + quantity);
    }
    const lines = [];
    let totalCents = 0;
    for (const [productId, quantity] of aggregated) {
      if (quantity > 99) throw badRequest("单件商品一次最多购买 99 件");
      const product = this.productById(productId);
      if (!product || product.active === false) throw notFound("商品不存在或已下架");
      const stock = this.stockRow(machine.id, productId);
      if (!stock) throw notFound(`${product.name} 不在这台机器上售卖`);
      const available = Number(stock.quantity || 0);
      if (available <= 0) throw conflict(`${product.name} 已售罄，换一件试试`);
      if (available < quantity) throw conflict(`${product.name} 库存不足，当前仅剩 ${available} 件`);
      const unitPriceCents = this.effectivePriceCents(product, stock);
      totalCents += unitPriceCents * quantity;
      lines.push({ product, stock, quantity, unitPriceCents, discount: stock.discountPriceCents != null });
    }
    if (Number(user.balanceCents || 0) < totalCents) {
      const diff = totalCents - Number(user.balanceCents || 0);
      throw new AppError(402, `账户余额不足，还差 ¥${formatYuan(diff)}；可减少数量或先取消未取货订单`);
    }
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    user.balanceCents = Number(user.balanceCents) - totalCents;
    for (const line of lines) {
      line.stock.quantity = Number(line.stock.quantity) - line.quantity;
      line.stock.updatedAt = now;
    }
    let pickupCode = "";
    let guard = 0;
    do {
      pickupCode = randomDigits(6);
      guard += 1;
    } while (guard < 500 && this.state.orders.some((o) => o.pickupCode === pickupCode));
    const orderId = this.nextId("order");
    const dateKey = beijingDateKey(nowMs).replace(/-/g, "");
    const order = {
      id: orderId,
      orderNo: `SY${dateKey}-${String(orderId).padStart(4, "0")}`,
      userId: Number(user.id),
      machineId: Number(machine.id),
      pickupCode,
      status: "pending",
      totalCents,
      createdAt: now,
      expiresAt: new Date(nowMs + ORDER_TTL_MS).toISOString(),
      pickedUpAt: null,
      cancelledAt: null,
      expiredAt: null,
    };
    this.state.orders.push(order);
    for (const line of lines) {
      this.state.orderItems.push({
        id: this.nextId("orderItem"),
        orderId,
        productId: Number(line.product.id),
        productName: line.product.name,
        unitPriceCents: line.unitPriceCents,
        quantity: line.quantity,
        lineTotalCents: line.unitPriceCents * line.quantity,
        emoji: line.product.emoji || "📦",
        spec: line.product.spec || "",
      });
    }
    this.touch();
    return {
      order: this.orderDetail(order),
      balanceCents: Number(user.balanceCents),
      notice: `取货码 ${pickupCode}，请在 2 小时内到 ${machine.name} 的取货台取货`,
    };
  }

  listMyOrders(userId) {
    this.expireStaleOrders();
    const user = this.findUserById(userId);
    if (!user) throw unauthorized();
    const orders = this.state.orders
      .filter((o) => Number(o.userId) === Number(userId))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map((o) => this.orderDetail(o));
    return { orders, balanceCents: Number(user.balanceCents || 0) };
  }

  cancelOrder(userId, orderId) {
    this.expireStaleOrders();
    const order = this.state.orders.find((o) => Number(o.id) === Number(orderId));
    if (!order || Number(order.userId) !== Number(userId)) throw notFound("订单不存在");
    if (order.status !== "pending") {
      const map = {
        picked_up: "订单已取货，不能取消",
        cancelled: "订单已经取消过了",
        expired: "订单已过期，余额已自动退回",
      };
      throw conflict(map[order.status] || "当前订单状态不能取消");
    }
    const now = isoNow();
    order.status = "cancelled";
    order.cancelledAt = now;
    const user = this.findUserById(userId);
    if (user) user.balanceCents = Number(user.balanceCents || 0) + Number(order.totalCents || 0);
    for (const item of this.orderItemsFor(order.id)) {
      const stock = this.stockRow(order.machineId, item.productId);
      if (stock) {
        stock.quantity = Number(stock.quantity || 0) + Number(item.quantity || 0);
        stock.updatedAt = now;
      }
    }
    this.touch();
    return {
      order: this.orderDetail(order),
      balanceCents: Number(user?.balanceCents || 0),
      notice: "订单已取消，账户余额与库存已退回",
    };
  }

  pickup({ machineId, code }) {
    this.expireStaleOrders();
    const machine = this.machineById(machineId);
    if (!machine) throw notFound("这台机器不存在或已下线");
    const cleanCode = String(code ?? "").replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleanCode)) throw badRequest("请输入 6 位数字取货码");
    const candidates = this.state.orders
      .filter((o) => o.pickupCode === cleanCode)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    if (candidates.length === 0) throw notFound("取货码不存在，请核对后重试");
    const order = candidates.find((o) => o.status === "pending") || candidates[0];
    if (order.status === "picked_up") throw conflict("该取货码已取货，请勿重复操作");
    if (order.status === "cancelled") throw conflict("该订单已取消，取货码已失效");
    if (order.status === "expired") throw conflict("取货码已过期，余额已自动退回");
    if (Number(order.machineId) !== Number(machine.id)) {
      const target = this.machineById(order.machineId);
      throw conflict(`取货码不属于这台机器，请到「${target?.name || "对应机器"}」取货`);
    }
    order.status = "picked_up";
    order.pickedUpAt = isoNow();
    this.touch();
    return { message: "取货成功，请取走商品", order: this.orderDetail(order) };
  }

  // ---------------- feedback ----------------

  feedbackView(feedback) {
    const user = this.findUserById(feedback.userId);
    const machine = this.machineById(feedback.machineId);
    const building = machine ? this.buildingById(machine.buildingId) : null;
    const product = feedback.productId ? this.productById(feedback.productId) : null;
    return {
      id: Number(feedback.id),
      type: feedback.type,
      typeLabel: FEEDBACK_TYPE_LABEL.get(feedback.type) || feedback.type,
      note: feedback.note,
      status: feedback.status,
      createdAt: feedback.createdAt,
      resolvedAt: feedback.resolvedAt || null,
      resolvedBy: feedback.resolvedBy || null,
      user: user ? { id: Number(user.id), displayName: user.displayName } : null,
      machine: machine
        ? {
            id: Number(machine.id),
            name: machine.name,
            location: machine.location,
            buildingId: Number(machine.buildingId),
            buildingName: building?.name || "",
          }
        : null,
      product: product
        ? { id: Number(product.id), name: product.name, emoji: product.emoji || "📦" }
        : null,
    };
  }

  createFeedback(userId, { machineId, productId, type, note }) {
    const user = this.findUserById(userId);
    if (!user) throw unauthorized();
    if (user.role !== "student") throw forbidden("请使用学生账号提交反馈");
    const machine = this.machineById(machineId);
    if (!machine) throw notFound("这台机器不存在或已下线");
    const typeValue = String(type || "");
    if (!FEEDBACK_TYPE_LABEL.has(typeValue)) throw badRequest("请选择反馈类型");
    const cleanNote = String(note || "").trim();
    if (cleanNote.length < 2 || cleanNote.length > 200) {
      throw badRequest("请用 2—200 字描述遇到的问题");
    }
    let cleanProductId = null;
    if (productId !== null && productId !== undefined && productId !== "") {
      const product = this.productById(productId);
      if (!product) throw badRequest("反馈的商品不存在");
      cleanProductId = Number(product.id);
    }
    const feedback = {
      id: this.nextId("feedback"),
      userId: Number(user.id),
      machineId: Number(machine.id),
      productId: cleanProductId,
      type: typeValue,
      note: cleanNote,
      status: "open",
      createdAt: isoNow(),
      resolvedAt: null,
      resolvedBy: null,
    };
    this.state.feedback.push(feedback);
    this.touch();
    return this.feedbackView(feedback);
  }

  listFeedback() {
    return [...this.state.feedback]
      .sort((a, b) => {
        const sa = a.status === "open" ? 0 : 1;
        const sb = b.status === "open" ? 0 : 1;
        return sa - sb || String(b.createdAt).localeCompare(String(a.createdAt));
      })
      .map((f) => this.feedbackView(f));
  }

  resolveFeedback(operatorId, feedbackId) {
    const feedback = this.state.feedback.find((f) => Number(f.id) === Number(feedbackId));
    if (!feedback) throw notFound("反馈不存在");
    if (feedback.status === "resolved") throw conflict("这条反馈已经处理过了");
    feedback.status = "resolved";
    feedback.resolvedAt = isoNow();
    feedback.resolvedBy = Number(operatorId);
    this.touch();
    return this.feedbackView(feedback);
  }

  // ---------------- operator ----------------

  lowStockViews() {
    return this.state.stock
      .filter((row) => this.stockStateOf(row) !== "ok")
      .map((row) => {
        const product = this.productById(row.productId);
        const machine = this.machineById(row.machineId);
        const building = machine ? this.buildingById(machine.buildingId) : null;
        if (!product || !machine) return null;
        const quantity = Number(row.quantity || 0);
        return {
          machineId: Number(machine.id),
          machineName: machine.name,
          buildingId: Number(machine.buildingId),
          buildingName: building?.name || "",
          productId: Number(product.id),
          productName: product.name,
          emoji: product.emoji || "📦",
          category: product.category,
          quantity,
          lowThreshold: Number(row.lowThreshold || LOW_STOCK_DEFAULT),
          stockState: this.stockStateOf(row),
          suggestedRestock: Math.max(0, RESTOCK_TARGET - quantity),
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.quantity - b.quantity || a.machineId - b.machineId || a.productId - b.productId);
  }

  getOperatorOverview() {
    this.expireStaleOrders();
    const nowMs = Date.now();
    const todayKey = beijingDateKey(nowMs);
    const paidStatuses = new Set(["pending", "picked_up"]);
    const paidOrders = this.state.orders.filter((o) => paidStatuses.has(o.status));
    const todayPaid = paidOrders.filter((o) => beijingDateKey(o.createdAt) === todayKey);
    const todayRevenueCents = todayPaid.reduce((sum, o) => sum + Number(o.totalCents || 0), 0);
    const pendingCount = this.state.orders.filter((o) => o.status === "pending").length;
    const todayPicked = this.state.orders.filter(
      (o) => o.status === "picked_up" && o.pickedUpAt && beijingDateKey(o.pickedUpAt) === todayKey,
    ).length;
    const lowList = this.lowStockViews();
    const openFeedback = this.listFeedback().filter((f) => f.status === "open");
    const last7Days = [];
    for (let i = 6; i >= 0; i -= 1) {
      const key = beijingDateKey(nowMs - i * 24 * 60 * 60 * 1000);
      const dayOrders = paidOrders.filter((o) => beijingDateKey(o.createdAt) === key);
      last7Days.push({
        date: key,
        label: key.slice(5),
        orders: dayOrders.length,
        revenueCents: dayOrders.reduce((sum, o) => sum + Number(o.totalCents || 0), 0),
      });
    }
    const paidOrderIds = new Set(paidOrders.map((o) => Number(o.id)));
    const productAgg = new Map();
    for (const item of this.state.orderItems) {
      if (!paidOrderIds.has(Number(item.orderId))) continue;
      const key = Number(item.productId);
      const current = productAgg.get(key) || {
        productId: key,
        name: item.productName,
        emoji: item.emoji || "📦",
        quantity: 0,
        revenueCents: 0,
      };
      current.quantity += Number(item.quantity || 0);
      current.revenueCents += Number(item.lineTotalCents || 0);
      productAgg.set(key, current);
    }
    const topProducts = [...productAgg.values()].sort((a, b) => b.quantity - a.quantity || b.revenueCents - a.revenueCents).slice(0, 6);
    const recentOrders = [...this.state.orders]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 8)
      .map((order) => {
        const detail = this.orderDetail(order);
        const itemCount = detail.items.reduce((sum, item) => sum + item.quantity, 0);
        const first = detail.items[0];
        return {
          id: detail.id,
          orderNo: detail.orderNo,
          pickupCode: detail.pickupCode,
          status: detail.status,
          totalCents: detail.totalCents,
          createdAt: detail.createdAt,
          pickedUpAt: detail.pickedUpAt,
          machineName: detail.machine?.name || "",
          buildingName: detail.machine?.buildingName || "",
          userName: detail.user?.displayName || "",
          itemCount,
          summary: first
            ? `${first.productName}${detail.items.length > 1 ? ` 等 ${detail.items.length} 种` : ""} × ${itemCount}`
            : "",
        };
      });
    return {
      generatedAt: new Date(nowMs).toISOString(),
      todayRevenueCents,
      todayOrders: todayPaid.length,
      todayPicked,
      pendingCount,
      lowStockCount: lowList.length,
      outOfStockCount: lowList.filter((item) => item.quantity <= 0).length,
      openFeedbackCount: openFeedback.length,
      machines: {
        total: this.state.machines.length,
        online: this.state.machines.filter((m) => m.status === "online").length,
        maintenance: this.state.machines.filter((m) => m.status !== "online").length,
      },
      last7Days,
      topProducts,
      lowStockList: lowList.slice(0, 8),
      openFeedbackList: openFeedback.slice(0, 4),
      recentOrders,
    };
  }

  inventoryItemView(stock, product) {
    const quantity = Number(stock.quantity || 0);
    return {
      productId: Number(product.id),
      name: product.name,
      category: product.category,
      spec: product.spec || "",
      emoji: product.emoji || "📦",
      priceCents: Number(product.priceCents),
      effectivePriceCents: this.effectivePriceCents(product, stock),
      discountPriceCents:
        stock.discountPriceCents !== null && stock.discountPriceCents !== undefined
          ? Number(stock.discountPriceCents)
          : null,
      discountLabel: stock.discountLabel || null,
      quantity,
      lowThreshold: Number(stock.lowThreshold || LOW_STOCK_DEFAULT),
      stockState: this.stockStateOf(stock),
      low: quantity <= Number(stock.lowThreshold || LOW_STOCK_DEFAULT),
      out: quantity <= 0,
      updatedAt: stock.updatedAt || null,
      suggestedRestock: Math.max(0, RESTOCK_TARGET - Math.max(0, quantity)),
    };
  }

  getOperatorInventory(machineId) {
    const machines = this.listMachines();
    if (machines.length === 0) {
      return { machines: [], selectedMachineId: null, items: [], stats: { skuCount: 0, lowCount: 0, outCount: 0, totalUnits: 0 }, logs: [], lowStockList: [], restockTarget: RESTOCK_TARGET };
    }
    const requested = Number(machineId);
    const selectedMachineId = machines.some((m) => m.id === requested) ? requested : machines[0].id;
    const machine = this.machineById(selectedMachineId);
    const rows = this.state.stock.filter((row) => Number(row.machineId) === Number(selectedMachineId));
    const items = rows
      .map((row) => {
        const product = this.productById(row.productId);
        return product && product.active !== false ? this.inventoryItemView(row, product) : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.quantity - b.quantity || a.productId - b.productId);
    const stats = {
      skuCount: items.length,
      lowCount: items.filter((item) => item.low).length,
      outCount: items.filter((item) => item.out).length,
      totalUnits: items.reduce((sum, item) => sum + item.quantity, 0),
    };
    const logs = [...this.state.restockLogs]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 10)
      .map((log) => {
        const product = this.productById(log.productId);
        const m = this.machineById(log.machineId);
        const operator = this.findUserById(log.operatorId);
        return {
          id: Number(log.id),
          machineId: Number(log.machineId),
          machineName: m?.name || "",
          productId: Number(log.productId),
          productName: product?.name || "",
          emoji: product?.emoji || "📦",
          quantity: Number(log.quantity),
          operatorName: operator?.displayName || "运营者",
          note: log.note || "",
          createdAt: log.createdAt,
        };
      });
    return {
      machines,
      selectedMachineId,
      machine: machine ? this.machineSummary(machine) : null,
      items,
      stats,
      logs,
      lowStockList: this.lowStockViews(),
      restockTarget: RESTOCK_TARGET,
    };
  }

  restock({ operatorId, machineId, productId, quantity, note }) {
    const cleanQuantity = toPositiveInt(quantity, "补货数量", { min: 1, max: 999 });
    const machine = this.machineById(machineId);
    if (!machine) throw notFound("这台机器不存在或已下线");
    const product = this.productById(productId);
    if (!product) throw notFound("商品不存在");
    const stock = this.stockRow(machine.id, product.id);
    if (!stock) throw notFound("这台机器没有这件商品，无法补货");
    const now = isoNow();
    stock.quantity = Number(stock.quantity || 0) + cleanQuantity;
    stock.updatedAt = now;
    machine.lastRestockAt = now;
    const log = {
      id: this.nextId("restock"),
      machineId: Number(machine.id),
      productId: Number(product.id),
      quantity: cleanQuantity,
      operatorId: Number(operatorId),
      note: String(note || "").trim().slice(0, 80),
      createdAt: now,
    };
    this.state.restockLogs.push(log);
    this.touch();
    return {
      item: this.inventoryItemView(stock, product),
      log: { ...log, machineName: machine.name, productName: product.name },
      notice: `已为「${machine.name}」补货 ${product.name} +${cleanQuantity} 件，当前库存 ${stock.quantity} 件`,
    };
  }

  setDiscount({ operatorId, machineId, productId, discountPriceCents }) {
    const product = this.productById(productId);
    if (!product) throw notFound("商品不存在");
    const stock = this.stockRow(machineId, productId);
    if (!stock) throw notFound("这台机器没有这件商品");
    let value = null;
    if (discountPriceCents !== null && discountPriceCents !== undefined && discountPriceCents !== "") {
      const cents = Number(discountPriceCents);
      if (!Number.isInteger(cents) || cents < 0 || cents >= Number(product.priceCents)) {
        throw badRequest("特价需为不小于 0 且低于原价的整数（分）");
      }
      value = cents;
    }
    stock.discountPriceCents = value;
    stock.discountLabel = value === null ? null : "临期特价";
    stock.updatedAt = isoNow();
    this.touch();
    return { item: this.inventoryItemView(stock, product), notice: value === null ? "已取消临期特价" : "已设置临期特价" };
  }

  updateMachineStatus(machineId, status) {
    const allowed = ["online", "maintenance"];
    if (!allowed.includes(status)) throw badRequest("机器状态只能是营业中或维护中");
    const machine = this.machineById(machineId);
    if (!machine) throw notFound("这台机器不存在或已下线");
    machine.status = status;
    this.touch();
    return { machine: this.machineSummary(machine), notice: status === "online" ? "已恢复营业" : "已设为维护中，学生端暂时不能下单" };
  }

  getHealth() {
    return {
      ok: true,
      app: APP_NAME,
      time: isoNow(),
      users: this.state.users.length,
      machines: this.state.machines.length,
    };
  }
}

export { CATEGORIES, formatYuan, beijingDateKey };
