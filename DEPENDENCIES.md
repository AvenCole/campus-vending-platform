# 依赖与环境说明（DEPENDENCIES）

## 运行环境

- Node.js 26.13.1（最低要求 Node.js ≥ 22.5；后端全部为纯 JS 依赖，无原生编译模块）
- npm 12.2.2
- 操作系统：Windows 11 验证通过；Linux / macOS 同样适用

## 后端依赖

| 依赖 | 版本 | 用途 |
|---|---|---|
| express | ^5.3.0 | 本机 HTTP API 与前端静态资源服务 |
| node:crypto | 内置 | scrypt 密码哈希、会话令牌生成与哈希 |
| node:fs / node:path | 内置 | 本机数据文件读写（`data/store.json`） |

线上版不依赖 Node 运行时：Worker 入口使用 Cloudflare Workers + Durable Object（`worker/index.js`），通过 `ctx.storage` 保存状态。

## 前端依赖（apps/web）

| 依赖 | 版本 | 用途 |
|---|---|---|
| vue | ^3.5.47 | 前端框架 |
| vue-router | ^5.6.1 | 哈希路由与登录 / 角色守卫 |
| @lucide/vue | ^1.89.0 | 图标 |
| vite | ^8.4.2 | 开发服务器与构建 |
| typescript | ^6 | 类型检查 |
| vue-tsc | ^3.4.1 | 单文件组件类型检查 |
| tailwindcss | ^4.3.5 | 样式工具 |
| @tailwindcss/vite | ^4.3.5 | Tailwind Vite 插件 |
| daisyui | ^5.8.3 | 主题与基础样式变量 |
| @vitejs/plugin-vue | ^6.1.1 | Vue 插件 |

## 数据初始化

- 首批试点数据定义在 `server/seed-data.js`（3 栋宿舍楼、4 台柜机、20 个商品、63 条库存、15 条订单记录、3 条反馈、4 条补货记录）。
- 本机首次启动自动创建 `data/store.json`；`npm run seed` 可重置为初始数据。
- 数据结构见 `docs/data-model.md`，接口说明见 `docs/API.md`。

## 启动顺序

1. `npm install`
2. `npm run seed`（可选，重置本地数据）
3. `npm run build`
4. `npm start` → <http://127.0.0.1:3011>

## 测试与构建命令

```bash
npm test
npm run build
```

## 常见故障

| 现象 | 处理 |
|---|---|
| 端口 3011 被占用 | 设置 `PORT` 环境变量，例如 PowerShell：`$env:PORT=3012; npm start` |
| 前端页面旧内容 | 重新执行 `npm run build` 后再 `npm start` |
| 想重置演示数据 | `npm run seed` 会重写 `data/store.json`（使用初始试点数据） |
| 登录后刷新变成未登录 | 本机 http 下检查是否清除了 Cookie；生产 HTTPS 需设置 `COOKIE_SECURE=true` 或经 Workers 部署 |
| 线上重新部署 | `npx wrangler login` 后执行 `npx wrangler deploy`（配置见 `wrangler.jsonc`） |

## 第三方许可

- 图标来自 `@lucide/vue`（ISC License）。
- 前端基础样式与主题令牌来自 Tailwind CSS（MIT）与 daisyUI（MIT）。
- 本项目源码为校园创业实践项目代码，供学习、展示与试点使用。
