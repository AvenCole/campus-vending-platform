import { buildSeedState } from "../server/seed-data.js";
import { VendingStore } from "../server/store.js";
import { createApi } from "../server/api.js";

/**
 * 所有 /api 请求由同一个 Durable Object 实例（VendingState）处理：
 * 内存对象保存会话、订单、库存等状态，并在每次写操作后落盘到 Durable Object 存储，
 * 既保证同一实例内状态一致，也让数据在重启后保留。
 */
export class VendingState {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.ready = this.init();
  }

  async init() {
    globalThis.__SUYE_FAST_HASH__ = true;
    let state = await this.ctx.storage.get("state");
    if (!state || !Array.isArray(state.users)) {
      globalThis.__SUYE_SEEDING__ = true;
      state = buildSeedState();
      globalThis.__SUYE_SEEDING__ = false;
      await this.ctx.storage.put("state", state);
      console.log("[worker] seeded initial state");
    }
    this.store = new VendingStore(state);
    this.api = createApi({ store: this.store, secureCookies: true });
  }

  async fetch(request) {
    await this.ready;
    const url = new URL(request.url);
    let body = {};
    if (!["GET", "HEAD"].includes(request.method.toUpperCase())) {
      try {
        body = await request.json();
      } catch {
        body = {};
      }
    }
    const query = Object.fromEntries(url.searchParams.entries());
    const out = await this.api.handle({
      method: request.method,
      path: url.pathname,
      query,
      body,
      cookieHeader: request.headers.get("cookie") || "",
    });
    if (this.store.dirty) {
      try {
        await this.ctx.storage.put("state", this.store.state);
        this.store.resetDirty();
      } catch (error) {
        console.error("[worker] persist failed", error);
      }
    }
    const headers = new Headers({ "content-type": "application/json; charset=utf-8" });
    if (out.headers) {
      for (const [key, value] of Object.entries(out.headers)) headers.set(key, value);
    }
    return new Response(JSON.stringify(out.body), { status: out.status, headers });
  }
}

export default {
  async fetch(request, env) {
    const id = env.VENDING_ROOM.idFromName("global");
    return env.VENDING_ROOM.get(id).fetch(request);
  },
};
