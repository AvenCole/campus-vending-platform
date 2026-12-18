import { createRouter, createWebHashHistory } from "vue-router";
import { notify, user } from "../stores/state";

const router = createRouter({
  history: createWebHashHistory(),
  scrollBehavior(_to, _from, saved) {
    return saved || { top: 0 };
  },
  routes: [
    {
      path: "/",
      name: "home",
      component: () => import("../pages/HomePage.vue"),
      meta: { title: "今晚楼下见" },
    },
    {
      path: "/machines/:id",
      name: "machine",
      component: () => import("../pages/MachinePage.vue"),
      meta: { title: "柜内商品" },
    },
    {
      path: "/terminal",
      name: "terminal",
      component: () => import("../pages/TerminalPage.vue"),
      meta: { title: "取货台" },
    },
    {
      path: "/orders",
      name: "orders",
      component: () => import("../pages/OrdersPage.vue"),
      meta: { title: "我的取货单", requiresAuth: true },
    },
    {
      path: "/operator",
      name: "operator",
      component: () => import("../pages/OperatorPage.vue"),
      meta: { title: "运营台", requiresAuth: true, requiresOperator: true },
    },
    {
      path: "/login",
      name: "login",
      component: () => import("../pages/LoginPage.vue"),
      meta: { title: "登录 / 注册" },
    },
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
});

router.beforeEach((to) => {
  if (to.meta.title) document.title = `${to.meta.title} · 宿夜柜`;
  if (to.meta.requiresAuth && !user.value) {
    return { path: "/login", query: { redirect: to.fullPath } };
  }
  if (to.meta.requiresOperator && user.value?.role !== "operator") {
    if (user.value) {
      notify("运营台需要用运营账号登录", "error");
      return { path: "/" };
    }
    return { path: "/login", query: { redirect: to.fullPath, role: "operator" } };
  }
  return true;
});

export default router;
