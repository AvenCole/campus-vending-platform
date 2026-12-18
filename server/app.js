import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApi } from "./api.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDist = path.resolve(__dirname, "..", "apps", "web", "dist");

export function createApp({
  store,
  secureCookies = false,
  persist = null,
  serveStatic = true,
} = {}) {
  if (!store) throw new Error("createApp 需要传入 store");
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "120kb" }));

  const api = createApi({ store, secureCookies });

  app.use(async (req, res, next) => {
    if (!req.path.startsWith("/api")) return next();
    try {
      const out = await api.handle({
        method: req.method,
        path: req.path,
        query: req.query || {},
        body: req.body || {},
        cookieHeader: req.headers.cookie || "",
      });
      if (out.headers) {
        for (const [key, value] of Object.entries(out.headers)) res.setHeader(key, value);
      }
      if (store.dirty && persist) {
        try {
          persist(store.state);
          store.resetDirty();
        } catch (error) {
          console.error("[persist] failed", error);
        }
      }
      return res.status(out.status).json(out.body);
    } catch (error) {
      return next(error);
    }
  });

  if (serveStatic && fs.existsSync(path.join(webDist, "index.html"))) {
    app.use(express.static(webDist, { index: false, maxAge: 0 }));
    app.use((req, res, next) => {
      if (req.method !== "GET") return next();
      return res.sendFile(path.join(webDist, "index.html"));
    });
  }

  app.use((error, _req, res, next) => {
    console.error("[express] unhandled", error);
    if (res.headersSent) return next(error);
    return res.status(500).json({ ok: false, error: "服务器开小差了，请稍后重试" });
  });

  return app;
}
