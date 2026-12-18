import test from "node:test";
import assert from "node:assert/strict";
import { buildSeedState } from "../server/seed-data.js";
import { VendingStore } from "../server/store.js";
import { createApp } from "../server/app.js";
import { DEMO_PASSWORD } from "../server/constants.js";

const TEST_PASSWORD = "test-pass-2026";

async function startServer() {
  const store = new VendingStore(buildSeedState());
  const app = createApp({ store, serveStatic: false });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    store,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function call(base, method, path, { body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookie) headers.cookie = cookie;
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  const raw = setCookies[0] || res.headers.get("set-cookie") || "";
  const sessionCookie = raw.split(";")[0];
  return { status: res.status, json, cookie: sessionCookie };
}

async function login(base, username, password = DEMO_PASSWORD) {
  const res = await call(base, "POST", "/api/auth/login", { body: { username, password } });
  assert.equal(res.status, 200, `login ${username} should succeed: ${JSON.stringify(res.json)}`);
  return res.cookie;
}

test("公开浏览：楼栋、机器、库存状态、临期特价与搜索", async () => {
  const { base, close } = await startServer();
  try {
    const health = await call(base, "GET", "/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.json.data.ok, true);

    const meta = await call(base, "GET", "/api/meta");
    assert.equal(meta.status, 200);
    assert.equal(meta.json.data.demo.student.username, "zhouyuan");
    assert.equal(meta.json.data.demo.operator.username, "hejia");
    assert.deepEqual(meta.json.data.categories, ["饮料", "零食", "速食", "日用品"]);

    const stats = await call(base, "GET", "/api/stats");
    assert.equal(stats.json.data.buildings, 3);
    assert.equal(stats.json.data.machines, 4);
    assert.equal(stats.json.data.products, 20);

    const buildings = await call(base, "GET", "/api/buildings");
    assert.equal(buildings.json.data.buildings.length, 3);
    const b2 = buildings.json.data.buildings.find((b) => b.name === "2号宿舍楼");
    assert.equal(b2.machines.length, 2);

    const detail = await call(base, "GET", "/api/machines/3");
    assert.equal(detail.status, 200);
    const outItem = detail.json.data.items.find((i) => i.productId === 3);
    assert.equal(outItem.quantity, 0);
    assert.equal(outItem.stockState, "out");
    const discountItem = detail.json.data.items.find((i) => i.productId === 7);
    assert.equal(discountItem.priceCents, 600);
    assert.equal(discountItem.effectivePriceCents, 450);
    assert.equal(discountItem.discountLabel, "临期特价");

    const drinks = await call(base, "GET", "/api/machines/1?category=" + encodeURIComponent("饮料"));
    assert.ok(drinks.json.data.items.length > 0);
    assert.ok(drinks.json.data.items.every((i) => i.category === "饮料"));

    const search = await call(base, "GET", "/api/search?q=" + encodeURIComponent("牛奶"));
    assert.equal(search.status, 200);
    const milk = search.json.data.results.find((r) => r.product.name.includes("伊利纯牛奶"));
    assert.ok(milk);
    assert.ok(milk.machines.some((m) => m.machineId === 2));
    assert.ok(milk.machines.some((m) => m.machineId === 4));

    const soda = await call(base, "GET", "/api/search?q=" + encodeURIComponent("气泡水"));
    const peach = soda.json.data.results.find((r) => r.product.name.includes("白桃"));
    assert.ok(peach);
    assert.ok(!peach.machines.some((m) => m.machineId === 3), "售罄机器不应出现在可购买列表");

    const anonymousOrder = await call(base, "GET", "/api/orders/mine");
    assert.equal(anonymousOrder.status, 401);
    const anonymousOperator = await call(base, "GET", "/api/operator/overview");
    assert.equal(anonymousOperator.status, 401);
  } finally {
    await close();
  }
});

test("登录 / 退出 / 角色权限", async () => {
  const { base, close } = await startServer();
  try {
    const wrong = await call(base, "POST", "/api/auth/login", {
      body: { username: "zhouyuan", password: "wrong-pass-123" },
    });
    assert.equal(wrong.status, 401);

    const studentCookie = await login(base, "zhouyuan");
    const me = await call(base, "GET", "/api/auth/me", { cookie: studentCookie });
    assert.equal(me.json.data.user.role, "student");
    assert.equal(me.json.data.user.username, "zhouyuan");
    assert.equal(me.json.data.user.balanceCents, 5000);

    const forbiddenRes = await call(base, "GET", "/api/operator/overview", { cookie: studentCookie });
    assert.equal(forbiddenRes.status, 403);

    const logout = await call(base, "POST", "/api/auth/logout", { cookie: studentCookie });
    assert.equal(logout.status, 200);
    const afterLogout = await call(base, "GET", "/api/auth/me", { cookie: studentCookie });
    assert.equal(afterLogout.json.data.user, null);

    const operatorCookie = await login(base, "hejia");
    const overview = await call(base, "GET", "/api/operator/overview", { cookie: operatorCookie });
    assert.equal(overview.status, 200);
    assert.equal(typeof overview.json.data.todayRevenueCents, "number");
    assert.equal(overview.json.data.last7Days.length, 7);
    assert.equal(overview.json.data.machines.total, 4);
  } finally {
    await close();
  }
});

test("主流程：下单扣库存与余额 → 生成取货码 → 取货台取货 → 重复取货被拒", async () => {
  const { base, close } = await startServer();
  try {
    const cookie = await login(base, "zhouyuan");
    const before = await call(base, "GET", "/api/machines/2");
    const beforeItem1 = before.json.data.items.find((i) => i.productId === 1);
    const beforeItem12 = before.json.data.items.find((i) => i.productId === 12);
    assert.equal(beforeItem1.quantity, 30);
    assert.equal(beforeItem12.effectivePriceCents, 500);

    const created = await call(base, "POST", "/api/orders", {
      cookie,
      body: {
        machineId: 2,
        items: [
          { productId: 1, quantity: 2 },
          { productId: 12, quantity: 1 },
        ],
      },
    });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    const order = created.json.data.order;
    assert.equal(order.status, "pending");
    assert.match(order.pickupCode, /^\d{6}$/);
    assert.equal(order.totalCents, 900);
    assert.equal(created.json.data.balanceCents, 4100);

    const after = await call(base, "GET", "/api/machines/2");
    assert.equal(after.json.data.items.find((i) => i.productId === 1).quantity, 28);
    assert.equal(after.json.data.items.find((i) => i.productId === 12).quantity, 3);

    const mine = await call(base, "GET", "/api/orders/mine", { cookie });
    assert.equal(mine.json.data.balanceCents, 4100);
    assert.ok(mine.json.data.orders.some((o) => o.id === order.id && o.status === "pending"));

    const wrongCode = await call(base, "POST", "/api/terminal/pickup", {
      body: { machineId: 2, code: "000000" },
    });
    assert.equal(wrongCode.status, 404);

    const wrongMachine = await call(base, "POST", "/api/terminal/pickup", {
      body: { machineId: 1, code: order.pickupCode },
    });
    assert.equal(wrongMachine.status, 409);
    assert.match(wrongMachine.json.error, /不属于这台机器/);

    const picked = await call(base, "POST", "/api/terminal/pickup", {
      body: { machineId: 2, code: order.pickupCode },
    });
    assert.equal(picked.status, 200, JSON.stringify(picked.json));
    assert.equal(picked.json.data.order.status, "picked_up");
    assert.ok(picked.json.data.order.pickedUpAt);

    const repeat = await call(base, "POST", "/api/terminal/pickup", {
      body: { machineId: 2, code: order.pickupCode },
    });
    assert.equal(repeat.status, 409);

    const afterPickup = await call(base, "GET", "/api/machines/2");
    assert.equal(afterPickup.json.data.items.find((i) => i.productId === 1).quantity, 28);
    const badCode = await call(base, "POST", "/api/terminal/pickup", {
      body: { machineId: 2, code: "12ab" },
    });
    assert.equal(badCode.status, 400);
  } finally {
    await close();
  }
});

test("库存不足 / 售罄 / 取消订单退回余额与库存", async () => {
  const { base, close } = await startServer();
  try {
    const cookie = await login(base, "zhouyuan");
    const soldOut = await call(base, "POST", "/api/orders", {
      cookie,
      body: { machineId: 3, items: [{ productId: 3, quantity: 1 }] },
    });
    assert.equal(soldOut.status, 409);
    assert.match(soldOut.json.error, /已售罄/);

    const notEnough = await call(base, "POST", "/api/orders", {
      cookie,
      body: { machineId: 1, items: [{ productId: 5, quantity: 5 }] },
    });
    assert.equal(notEnough.status, 409);
    assert.match(notEnough.json.error, /库存不足/);

    const created = await call(base, "POST", "/api/orders", {
      cookie,
      body: { machineId: 2, items: [{ productId: 9, quantity: 4 }] },
    });
    assert.equal(created.status, 201);
    const order = created.json.data.order;
    assert.equal(created.json.data.balanceCents, 5000 - 1800);

    const cancelled = await call(base, "POST", `/api/orders/${order.id}/cancel`, { cookie });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.json.data.order.status, "cancelled");
    assert.equal(cancelled.json.data.balanceCents, 5000);

    const machine = await call(base, "GET", "/api/machines/2");
    assert.equal(machine.json.data.items.find((i) => i.productId === 9).quantity, 4);

    const pickupCancelled = await call(base, "POST", "/api/terminal/pickup", {
      body: { machineId: 2, code: order.pickupCode },
    });
    assert.equal(pickupCancelled.status, 409);
    assert.match(pickupCancelled.json.error, /取消/);

    const twice = await call(base, "POST", `/api/orders/${order.id}/cancel`, { cookie });
    assert.equal(twice.status, 409);
  } finally {
    await close();
  }
});

test("运营端：概览、库存预警、补货入库、机器状态与权限", async () => {
  const { base, close } = await startServer();
  try {
    const opCookie = await login(base, "hejia");
    const overview = await call(base, "GET", "/api/operator/overview", { cookie: opCookie });
    assert.equal(overview.status, 200);
    const ov = overview.json.data;
    assert.ok(ov.lowStockCount > 0);
    assert.ok(ov.todayOrders >= 2);
    assert.ok(ov.topProducts.length > 0);
    assert.ok(ov.recentOrders.length > 0);

    const inv = await call(base, "GET", "/api/operator/inventory?machineId=3", { cookie: opCookie });
    assert.equal(inv.status, 200);
    assert.equal(inv.json.data.selectedMachineId, 3);
    const before = inv.json.data.items.find((i) => i.productId === 3);
    assert.equal(before.quantity, 0);
    assert.equal(before.low, true);
    assert.ok(before.suggestedRestock >= 10);

    const restocked = await call(base, "POST", "/api/operator/restock", {
      cookie: opCookie,
      body: { machineId: 3, productId: 3, quantity: 12, note: "测试补货" },
    });
    assert.equal(restocked.status, 200, JSON.stringify(restocked.json));
    assert.equal(restocked.json.data.item.quantity, 12);
    assert.equal(restocked.json.data.item.low, false);

    const invAfter = await call(base, "GET", "/api/operator/inventory?machineId=3", { cookie: opCookie });
    assert.equal(invAfter.json.data.items.find((i) => i.productId === 3).quantity, 12);
    assert.equal(invAfter.json.data.logs[0].productId, 3);
    assert.equal(invAfter.json.data.logs[0].quantity, 12);

    const badQty = await call(base, "POST", "/api/operator/restock", {
      cookie: opCookie,
      body: { machineId: 3, productId: 3, quantity: 0 },
    });
    assert.equal(badQty.status, 400);

    const notOnMachine = await call(base, "POST", "/api/operator/restock", {
      cookie: opCookie,
      body: { machineId: 3, productId: 13, quantity: 5 },
    });
    assert.equal(notOnMachine.status, 404);

    const maintenance = await call(base, "POST", "/api/operator/machines/3/status", {
      cookie: opCookie,
      body: { status: "maintenance" },
    });
    assert.equal(maintenance.status, 200);
    assert.equal(maintenance.json.data.machine.status, "maintenance");

    const studentCookie = await login(base, "zhouyuan");
    const blocked = await call(base, "POST", "/api/orders", {
      cookie: studentCookie,
      body: { machineId: 3, items: [{ productId: 1, quantity: 1 }] },
    });
    assert.equal(blocked.status, 409);
    assert.match(blocked.json.error, /维护/);

    const restore = await call(base, "POST", "/api/operator/machines/3/status", {
      cookie: opCookie,
      body: { status: "online" },
    });
    assert.equal(restore.json.data.machine.status, "online");

    const studentOnOperator = await call(base, "GET", "/api/operator/inventory", { cookie: studentCookie });
    assert.equal(studentOnOperator.status, 403);
  } finally {
    await close();
  }
});

test("缺货/卡货反馈：学生提交、运营处理", async () => {
  const { base, close } = await startServer();
  try {
    const studentCookie = await login(base, "zhouyuan");
    const bad = await call(base, "POST", "/api/feedback", {
      cookie: studentCookie,
      body: { machineId: 3, type: "other", note: "太" },
    });
    assert.equal(bad.status, 400);

    const created = await call(base, "POST", "/api/feedback", {
      cookie: studentCookie,
      body: { machineId: 3, productId: 3, type: "out_of_stock", note: "白桃气泡水一直售罄，麻烦补货" },
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.data.status, "open");
    assert.equal(created.json.data.typeLabel, "缺货");

    const opCookie = await login(base, "hejia");
    const list = await call(base, "GET", "/api/operator/feedback", { cookie: opCookie });
    assert.equal(list.status, 200);
    const found = list.json.data.feedback.find((f) => f.id === created.json.data.id);
    assert.ok(found);
    assert.equal(found.status, "open");

    const resolved = await call(base, "POST", `/api/operator/feedback/${created.json.data.id}/resolve`, {
      cookie: opCookie,
    });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.json.data.status, "resolved");
    assert.ok(resolved.json.data.resolvedAt);

    const again = await call(base, "POST", `/api/operator/feedback/${created.json.data.id}/resolve`, {
      cookie: opCookie,
    });
    assert.equal(again.status, 409);
  } finally {
    await close();
  }
});

test("注册新学生：账户余额到账；余额不足被拦截", async () => {
  const { base, close } = await startServer();
  try {
    const registered = await call(base, "POST", "/api/auth/register", {
      body: { username: "newbie", displayName: "新同学", password: TEST_PASSWORD },
    });
    assert.equal(registered.status, 201, JSON.stringify(registered.json));
    assert.equal(registered.json.data.user.role, "student");
    assert.equal(registered.json.data.user.balanceCents, 3000);
    assert.ok(registered.cookie.startsWith("suye_session="));

    const me = await call(base, "GET", "/api/auth/me", { cookie: registered.cookie });
    assert.equal(me.json.data.user.username, "newbie");

    const duplicate = await call(base, "POST", "/api/auth/register", {
      body: { username: "newbie", displayName: "又一位", password: TEST_PASSWORD },
    });
    assert.equal(duplicate.status, 409);

    const tooExpensive = await call(base, "POST", "/api/orders", {
      cookie: registered.cookie,
      body: {
        machineId: 2,
        items: [
          { productId: 13, quantity: 2 },
          { productId: 20, quantity: 2 },
        ],
      },
    });
    assert.equal(tooExpensive.status, 402);
    assert.match(tooExpensive.json.error, /余额不足/);
  } finally {
    await close();
  }
});

test("取货码过期：自动退回余额与库存，取货台提示过期", async () => {
  const { base, store, close } = await startServer();
  try {
    const cookie = await login(base, "zhouyuan");
    const created = await call(base, "POST", "/api/orders", {
      cookie,
      body: { machineId: 2, items: [{ productId: 1, quantity: 1 }] },
    });
    assert.equal(created.status, 201);
    const order = created.json.data.order;
    assert.equal(created.json.data.balanceCents, 4800);

    const stored = store.state.orders.find((o) => o.id === order.id);
    stored.expiresAt = new Date(Date.now() - 60 * 1000).toISOString();

    const mine = await call(base, "GET", "/api/orders/mine", { cookie });
    const expired = mine.json.data.orders.find((o) => o.id === order.id);
    assert.equal(expired.status, "expired");
    assert.equal(mine.json.data.balanceCents, 5000);

    const stock = await call(base, "GET", "/api/machines/2");
    assert.equal(stock.json.data.items.find((i) => i.productId === 1).quantity, 30);

    const pickup = await call(base, "POST", "/api/terminal/pickup", {
      body: { machineId: 2, code: order.pickupCode },
    });
    assert.equal(pickup.status, 409);
    assert.match(pickup.json.error, /过期/);
  } finally {
    await close();
  }
});
