import {
  buildClearSessionCookie,
  buildSessionCookie,
  parseCookies,
} from "./auth.js";
import { SESSION_COOKIE } from "./constants.js";
import { AppError, forbidden, notFound, unauthorized } from "./errors.js";

const ok = (data, status = 200, headers = {}) => ({
  status,
  body: { ok: true, data },
  headers,
});

const fail = (error, status = 400) => ({
  status,
  body: { ok: false, error },
  headers: {},
});

const LOGIN_HINT = "请先登录后再操作（可在登录页一键填入体验账号）";

export function createApi({ store, secureCookies = false }) {
  async function handle({ method = "GET", path = "/", query = {}, body = {}, cookieHeader = "" } = {}) {
    const verb = String(method || "GET").toUpperCase();
    const pathname = String(path || "/").replace(/\/+$/, "") || "/";
    const q = query && typeof query === "object" ? query : {};
    const payload = body && typeof body === "object" && !Array.isArray(body) ? body : {};
    const cookies = parseCookies(cookieHeader || "");
    const token = cookies[SESSION_COOKIE] || "";
    const currentUser = store.getSessionUser(token);

    const requireUser = () => {
      if (!currentUser) throw unauthorized(LOGIN_HINT);
      return currentUser;
    };
    const requireOperator = () => {
      const user = requireUser();
      if (user.role !== "operator") {
        throw forbidden("运营后台仅运营账号可用，请使用运营账号登录");
      }
      return user;
    };

    try {
      if (verb === "GET" && pathname === "/api/health") return ok(store.getHealth());
      if (verb === "GET" && pathname === "/api/meta") return ok(store.getMeta());
      if (verb === "GET" && pathname === "/api/stats") return ok(store.getStats());

      // ---------------- auth ----------------
      if (verb === "POST" && pathname === "/api/auth/register") {
        const user = store.register(payload);
        const session = store.createSession(user.id);
        return ok(
          { user },
          201,
          { "Set-Cookie": buildSessionCookie(session.token, { secure: secureCookies }) },
        );
      }
      if (verb === "POST" && pathname === "/api/auth/login") {
        const user = store.login(payload);
        const session = store.createSession(user.id);
        return ok(
          { user },
          200,
          { "Set-Cookie": buildSessionCookie(session.token, { secure: secureCookies }) },
        );
      }
      if (verb === "POST" && pathname === "/api/auth/logout") {
        store.deleteSession(token);
        return ok({ ok: true }, 200, { "Set-Cookie": buildClearSessionCookie({ secure: secureCookies }) });
      }
      if (verb === "GET" && pathname === "/api/auth/me") {
        return ok({ user: currentUser || null });
      }

      // ---------------- public catalog ----------------
      if (verb === "GET" && pathname === "/api/buildings") {
        return ok({ buildings: store.listBuildings() });
      }
      if (verb === "GET" && pathname === "/api/machines") {
        const buildingId = q.buildingId ? Number(q.buildingId) : undefined;
        return ok({ machines: store.listMachines(buildingId) });
      }
      const machineMatch = pathname.match(/^\/api\/machines\/(\d+)$/);
      if (verb === "GET" && machineMatch) {
        return ok(store.getMachineDetail(Number(machineMatch[1]), { category: q.category, q: q.q }));
      }
      if (verb === "GET" && pathname === "/api/search") {
        return ok(store.searchProducts(q.q ?? q.query ?? ""));
      }

      // ---------------- student orders ----------------
      if (verb === "GET" && pathname === "/api/orders/mine") {
        const user = requireUser();
        return ok(store.listMyOrders(user.id));
      }
      if (verb === "POST" && pathname === "/api/orders") {
        const user = requireUser();
        return ok(store.createOrder(user.id, payload.machineId, payload.items), 201);
      }
      const cancelMatch = pathname.match(/^\/api\/orders\/(\d+)\/cancel$/);
      if (verb === "POST" && cancelMatch) {
        const user = requireUser();
        return ok(store.cancelOrder(user.id, Number(cancelMatch[1])));
      }

      // ---------------- terminal (kiosk simulation) ----------------
      if (verb === "POST" && pathname === "/api/terminal/pickup") {
        return ok(store.pickup({ machineId: payload.machineId, code: payload.code }));
      }

      // ---------------- feedback ----------------
      if (verb === "POST" && pathname === "/api/feedback") {
        const user = requireUser();
        return ok(store.createFeedback(user.id, payload), 201);
      }

      // ---------------- operator ----------------
      if (verb === "GET" && pathname === "/api/operator/overview") {
        requireOperator();
        return ok(store.getOperatorOverview());
      }
      if (verb === "GET" && pathname === "/api/operator/inventory") {
        requireOperator();
        return ok(store.getOperatorInventory(q.machineId));
      }
      if (verb === "POST" && pathname === "/api/operator/restock") {
        const user = requireOperator();
        return ok(store.restock({ operatorId: user.id, ...payload }));
      }
      if (verb === "POST" && pathname === "/api/operator/inventory/discount") {
        const user = requireOperator();
        return ok(store.setDiscount({ operatorId: user.id, ...payload }));
      }
      const machineStatusMatch = pathname.match(/^\/api\/operator\/machines\/(\d+)\/status$/);
      if (verb === "POST" && machineStatusMatch) {
        requireOperator();
        return ok(store.updateMachineStatus(Number(machineStatusMatch[1]), payload.status));
      }
      if (verb === "GET" && pathname === "/api/operator/feedback") {
        requireOperator();
        return ok({ feedback: store.listFeedback() });
      }
      const resolveMatch = pathname.match(/^\/api\/operator\/feedback\/(\d+)\/resolve$/);
      if (verb === "POST" && resolveMatch) {
        const user = requireOperator();
        return ok(store.resolveFeedback(user.id, Number(resolveMatch[1])));
      }

      throw notFound("接口不存在");
    } catch (error) {
      if (error instanceof AppError) return fail(error.message, error.status);
      console.error("[api] unexpected error", error);
      return fail("服务器开小差了，请稍后重试", 500);
    }
  }

  return { handle };
}
