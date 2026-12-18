import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildSeedState } from "./seed-data.js";
import { VendingStore } from "./store.js";
import { createApp } from "./app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DATA_FILE = process.env.STORE_PATH || path.resolve(ROOT, "data", "store.json");

function loadState() {
  if (fs.existsSync(DATA_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
      if (parsed && parsed.meta && Array.isArray(parsed.users) && Array.isArray(parsed.stock)) {
        return parsed;
      }
      console.warn("数据文件结构不完整，将使用初始数据重新初始化");
    } catch (error) {
      console.warn("数据文件读取失败，将使用初始数据初始化：", error.message);
    }
  }
  return buildSeedState();
}

function persist(state) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tmp = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), "utf8");
  fs.renameSync(tmp, DATA_FILE);
}

const fresh = !fs.existsSync(DATA_FILE);
const store = new VendingStore(loadState());
if (fresh) persist(store.state);

const app = createApp({
  store,
  secureCookies: process.env.COOKIE_SECURE === "true",
  persist,
});
const port = Number(process.env.PORT || 3011);
const host = process.env.HOST || "127.0.0.1";

app.listen(port, host, () => {
  console.log(`宿夜柜 API 已启动：http://${host}:${port}`);
  console.log(`数据文件：${DATA_FILE}`);
});
