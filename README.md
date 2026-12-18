# 宿夜柜 · 宿舍楼 24 小时无人售货机线上服务与补货平台

> 下楼前先看一眼柜里还剩什么。

「宿夜柜」是面向高校宿舍楼无人售货机的线上服务与补货运营平台。学生打开网页就能查看本楼柜机的实时库存、临期特价，线上下单锁定库存并生成 6 位取货码，到柜机取货台输入取货码取走商品；运营同学在一个后台里处理低库存预警、补货入库、缺货 / 卡货反馈和 7 天销售数据。

- **在线访问**：<https://vending.alexai.work/>
- **源码仓库**：<https://github.com/AvenCole/campus-vending-platform>
- **Release 下载**：<https://github.com/AvenCole/campus-vending-platform/releases/latest>

![主界面](docs/screenshots/online-home.png)

## 是什么

- **学生端**：按楼栋找到柜机，查看每台柜机在售商品、实时库存与临期特价；搜索商品可直接定位到有货的柜机。
- **下单取货**：选好商品提交订单，系统扣减账户余额与库存并生成 6 位取货码（2 小时内有效，取货前可取消）；到对应柜机的「取货台」输入取货码，校验通过后出货并完成订单。
- **运营端**：今日销售额、待取货、低库存预警、待处理反馈、在线柜机一屏总览；按柜机查看库存、输入数量补货入库、查看补货记录；处理学生提交的缺货 / 卡货反馈；可把柜机设为维护中。
- **反馈闭环**：学生遇到缺货、卡货或其它问题，可直接在柜机页提交反馈，运营台按待处理 / 已处理管理。

## 给谁用

- 住在宿舍楼、夜间有饮料 / 零食 / 速食 / 日用品需求的高校学生；
- 负责宿舍楼无人售货机点位的校园创业团队、勤工助学运营同学；
- 想把宿舍楼零售点位管理从「巡楼 + 微信群报缺货」搬到线上的校园运营方。

## 怎么用

### 在线体验

1. 打开 <https://vending.alexai.work/>；
2. 右上或侧栏进入「登录 / 注册」，在体验账号区点击「一键填入学生账号」后登录，可体验查库存、下单取码、取消订单、提交反馈；
3. 在首页或「今晚去哪台柜子」里点开一台柜机，把商品加入右侧「我的取货单」，点「提交订单 · 生成取货码」；
4. 点「去取货台取货」，取货台会自动填入柜机和取货码，点「确认取货」即可看到取货成功与订单完成；
5. 退出后用「一键填入运营账号」登录，进入「运营台」查看概览、库存补货与反馈处理。

### 本机运行

环境要求：Node.js ≥ 22.5（使用内置 `node:sqlite` 之外的纯 Node 能力，无原生依赖）、npm。

```bash
npm install
npm run seed      # 初始化 data/store.json（首批试点数据：3 栋楼、4 台柜机、20 个商品）
npm run build     # 构建前端到 apps/web/dist
npm start         # 启动 http://127.0.0.1:3011
```

开发模式（后端热重载 + Vite 前端热更新）：

```bash
npm run dev       # 前端 http://127.0.0.1:5173，API 代理到 3011
```

测试：

```bash
npm test          # 8 个接口集成测试
```

## 体验账号

登录页「体验账号」区可一键填入，两个账号共用体验密码 `suye2026`（学生演示账号预置 1 条待取货订单与 ¥50.00 余额，运营账号可进入运营台）。

| 角色 | 用户名 | 说明 |
|---|---|---|
| 学生 | `zhouyuan` | 查库存、下单取码、取消订单、提交反馈 |
| 运营 | `hejia` | 7 天销售、库存预警、补货入库、反馈处理、柜机状态 |

> 姓名与联系方式均为化名；体验账号仅用于评审体验，不用于真实交易。

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | Vue 3.5 + Vue Router 5 + Vite 8 + TypeScript 6 + Tailwind CSS 4 + daisyUI 5 + `@lucide/vue` |
| 后端（本机） | Node.js 26 + Express 5（统一 API 处理器 `server/api.js`） |
| 后端（线上） | Cloudflare Workers + Durable Object（`VendingState`，Hono 兼容的 fetch 入口） |
| 数据 | 首批试点数据在代码中定义（`server/seed-data.js`）；本机持久化为 `data/store.json`，线上持久化为 Durable Object 存储 |
| 测试 | Node.js 内置测试运行器（`node --test`）覆盖 8 组接口集成用例 |
| 部署 | `wrangler deploy`，自定义域名 `vending.alexai.work` |

## 目录结构

```text
campus-vending-platform/
├── server/
│   ├── api.js            # 与框架无关的 API 路由处理器（Express / Worker 共用）
│   ├── app.js            # 本机 Express 适配器与静态资源服务
│   ├── index.js          # 本机启动入口（PORT / HOST / STORE_PATH）
│   ├── store.js          # 业务规则（账户、库存、订单、取货码、反馈、补货、统计）
│   ├── seed-data.js      # 首批试点数据（3 栋楼 / 4 台柜机 / 20 个商品 / 7 天订单）
│   ├── seed-cli.js       # npm run seed 重置本地数据文件
│   ├── auth.js           # 密码哈希、会话令牌与 Cookie
│   ├── constants.js      # 业务常量
│   └── errors.js         # 统一业务错误
├── worker/index.js       # Cloudflare Worker + Durable Object 入口
├── apps/web/             # Vue 3 前端（首页、柜机页、取货台、订单、登录、运营台）
├── tests/api.test.js     # 8 组接口集成测试
├── docs/                 # 截图、API 文档、数据模型
├── tools/                # 文档与报告构建脚本
├── wrangler.jsonc        # Cloudflare Workers 部署配置
└── package.json
```

## 数据与业务规则

- **商品与柜机**：3 栋宿舍楼、4 台柜机、20 个商品（饮料 / 零食 / 速食 / 日用品），63 条柜机库存记录；低库存预警线默认 5 件，部分商品设置临期特价。
- **订单**：下单即扣减库存与账户余额，取货码为 6 位数字且全局唯一；2 小时内未取货自动过期并退回余额与库存；待取货订单可取消。
- **取货**：取货台校验取货码是否存在、是否属于当前柜机、是否已取货 / 取消 / 过期；成功后将订单置为已取货并记录出货时间。
- **运营**：补货数量累加到当前库存并记录操作人；运营台可以看到 7 天销售柱状图、热销商品、低库存清单和最新订单；柜机可切换营业中 / 维护中。
- **权限**：学生只能看自己的订单、取消自己的待取货订单、提交反馈；运营接口仅运营账号可用。

## 去哪下载

- **Release 附件直链**：<https://github.com/AvenCole/campus-vending-platform/releases/download/v1.0.0/campus-vending-platform-v1.0.0-source.zip>
- **Release 页面**：<https://github.com/AvenCole/campus-vending-platform/releases/tag/v1.0.0>

下载的压缩包为完整可部署源码（含本机运行步骤与 `/api` 文档），解压后按「本机运行」步骤启动即可。

## 已知限制

- 当前为校内试点版本：支付使用平台账户余额，不接真实支付与校园卡；取货台由网页端提供，暂未控制真实柜机主板与柜门。
- 线上版数据持久化在 Durable Object 存储中，长期正式运营需迁移到正式数据库与定时备份。
- 不提供站内即时聊天与文件上传；不收集学号、身份证等敏感信息。
- 当前不接跨校扩张与配送；先验证单校宿舍楼点位的服务与补货闭环。

## 许可

课程与校园创业实践项目，仅用于学习、展示与试点；第三方组件许可见 `DEPENDENCIES.md`。
