<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import {
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  ReceiptText,
  ScanLine,
  Store,
  UserRound,
} from "@lucide/vue";
import { api } from "../services/api";
import { notify, setUser, stats, user } from "../stores/state";

const route = useRoute();
const router = useRouter();

const links = [
  { to: "/", label: "首页", icon: Home },
  { to: "/terminal", label: "取货台", icon: ScanLine },
  { to: "/orders", label: "我的订单", icon: ReceiptText },
  { to: "/operator", label: "运营台", icon: LayoutDashboard },
];

function isActive(to: string) {
  if (to === "/") {
    return route.path === "/" || route.path.startsWith("/machines/");
  }
  return route.path === to;
}

const initial = computed(() => (user.value?.displayName || "宿").slice(0, 1));
const onlineText = computed(() => {
  if (!stats.value) return "柜机在线";
  return `${stats.value.onlineMachines}/${stats.value.machines} 台柜机在线`;
});

async function logout() {
  try {
    await api.post("/api/auth/logout");
    setUser(null);
    notify("已退出登录");
    if (route.meta.requiresAuth || route.meta.requiresOperator) await router.push("/");
  } catch (error) {
    notify(error instanceof Error ? error.message : "退出失败", "error");
  }
}
</script>

<template>
  <aside class="app-side">
    <RouterLink to="/" class="side-brand" aria-label="宿夜柜首页">
      <span class="brand-box">
        <Store :size="20" :stroke-width="2.6" aria-hidden="true" />
      </span>
      <span class="brand-text">
        <span class="brand-name">宿夜柜</span>
      </span>
    </RouterLink>

    <div class="side-status">
      <span class="live-dot" aria-hidden="true"></span>
      <span>{{ onlineText }}</span>
    </div>

    <nav class="side-nav" aria-label="主导航">
      <RouterLink
        v-for="link in links"
        :key="link.to"
        :to="link.to"
        class="side-link"
        :class="{ 'is-active': isActive(link.to) }"
        :aria-current="isActive(link.to) ? 'page' : undefined"
      >
        <component :is="link.icon" :size="18" :stroke-width="2.4" aria-hidden="true" />
        <span>{{ link.label }}</span>
        <span v-if="link.to === '/operator' && user?.role === 'operator'" class="side-link-tag">运营</span>
      </RouterLink>
    </nav>

    <div class="side-bottom">
      <template v-if="user">
        <div class="side-user">
          <span class="user-avatar">{{ initial }}</span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-bold text-white">{{ user.displayName }}</p>
            <p class="font-num text-[11px] text-[#b9aee0]">
              {{ user.role === "operator" ? "运营账号" : `账户余额 ¥${(user.balanceCents / 100).toFixed(2)}` }}
            </p>
          </div>
          <button type="button" class="side-logout" title="退出登录" aria-label="退出登录" @click="logout">
            <LogOut :size="16" aria-hidden="true" />
          </button>
        </div>
      </template>
      <template v-else>
        <RouterLink to="/login" class="btn btn-lime w-full">
          <LogIn :size="16" aria-hidden="true" />
          登录 / 注册
        </RouterLink>
      </template>
    </div>
  </aside>

  <!-- 移动端顶栏 + 底部导航 -->
  <header class="mobile-top">
    <RouterLink to="/" class="flex items-center gap-2.5">
      <span class="brand-box !size-8 !rounded-lg">
        <Store :size="17" :stroke-width="2.6" aria-hidden="true" />
      </span>
      <span class="text-lg font-black tracking-tight text-white">宿夜柜</span>
    </RouterLink>
    <template v-if="user">
      <span class="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold text-white">
        <UserRound :size="14" aria-hidden="true" />
        {{ user.displayName }}
      </span>
    </template>
    <RouterLink v-else to="/login" class="btn btn-lime btn-sm">登录 / 注册</RouterLink>
  </header>

  <nav class="mobile-nav" aria-label="移动端主导航">
    <RouterLink
      v-for="link in links"
      :key="link.to"
      :to="link.to"
      class="mobile-link"
      :class="{ 'is-active': isActive(link.to) }"
      :aria-current="isActive(link.to) ? 'page' : undefined"
    >
      <component :is="link.icon" :size="19" :stroke-width="2.3" aria-hidden="true" />
      <span>{{ link.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.app-side {
  position: fixed;
  inset: 0 auto 0 0;
  z-index: 50;
  display: none;
  width: 252px;
  flex-direction: column;
  padding: 1.35rem 1.1rem 1.15rem;
  overflow-y: auto;
  color: #f4f0ff;
  background:
    radial-gradient(18rem 14rem at 100% 0, rgba(201, 242, 95, 0.16), transparent 65%),
    radial-gradient(16rem 16rem at 0 100%, rgba(79, 63, 208, 0.35), transparent 70%),
    var(--night);
  border-right: 2px solid var(--ink);
}

@media (min-width: 1024px) {
  .app-side {
    display: flex;
  }
}

.side-brand {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  text-decoration: none;
  color: #fff;
}

.brand-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.65rem;
  height: 2.65rem;
  flex-shrink: 0;
  border: 2px solid var(--ink);
  border-radius: 0.85rem;
  background: var(--lime);
  color: var(--ink);
  box-shadow: 2px 2px 0 0 rgba(0, 0, 0, 0.35);
}

.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.1;
}

.brand-name {
  font-size: 1.45rem;
  font-weight: 900;
  letter-spacing: 0.02em;
}

.brand-sub {
  margin-top: 0.2rem;
  font-size: 0.58rem;
  letter-spacing: 0.16em;
  color: var(--lime);
}

.side-status {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  align-self: flex-start;
  margin-top: 1.15rem;
  padding: 0.32rem 0.68rem;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  font-size: 0.7rem;
  font-weight: 600;
  color: #d8d0f4;
}

.side-nav {
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
  margin-top: 1.6rem;
}

.side-label {
  margin: 0 0 0.5rem 0.55rem;
  color: #9c90c8;
  font-size: 0.64rem;
}

.side-link {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.66rem 0.72rem;
  border-radius: 0.75rem;
  color: #cfc6ef;
  font-size: 0.9rem;
  font-weight: 600;
  text-decoration: none;
  transition: background 0.15s ease, color 0.15s ease, transform 0.15s ease;
}

.side-link:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
}

.side-link.is-active {
  background: var(--lime);
  color: var(--ink);
  font-weight: 800;
  box-shadow: 2px 2px 0 0 rgba(0, 0, 0, 0.35);
  transform: translate(-1px, -1px);
}

.side-link-tag {
  margin-left: auto;
  padding: 0.08rem 0.4rem;
  border: 1.5px solid currentColor;
  border-radius: 999px;
  font-family: ui-monospace, Consolas, monospace;
  font-size: 0.58rem;
  letter-spacing: 0.06em;
}

.side-footnote {
  margin-top: auto;
  padding-top: 1.4rem;
}

.foot-card {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
  padding: 0.75rem;
  border: 1px dashed rgba(255, 255, 255, 0.22);
  border-radius: 0.8rem;
  color: #bdb2e3;
  font-size: 0.72rem;
  line-height: 1.55;
}

.foot-card svg {
  margin-top: 0.12rem;
  flex-shrink: 0;
  color: var(--lime);
}

.side-bottom {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
}

.side-user {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.5rem 0.55rem;
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 0.8rem;
  background: rgba(255, 255, 255, 0.06);
}

.user-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  flex-shrink: 0;
  border-radius: 999px;
  background: var(--lime);
  color: var(--ink);
  font-size: 0.85rem;
  font-weight: 800;
}

.side-logout {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.8rem;
  height: 1.8rem;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 0.55rem;
  background: transparent;
  color: #d5cdf2;
  cursor: pointer;
}

.side-logout:hover {
  background: var(--coral);
  border-color: var(--coral);
  color: #fff;
}

.side-login-hint {
  margin: 0.5rem 0 0;
  text-align: center;
  font-size: 0.68rem;
  color: #a99dce;
}

.side-credit {
  margin: 0.85rem 0 0;
  text-align: center;
  font-size: 0.55rem;
  letter-spacing: 0.1em;
  color: #8b7fb5;
}

.mobile-top {
  position: sticky;
  top: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 3.55rem;
  padding: 0 1rem;
  background: var(--night);
  border-bottom: 2px solid var(--ink);
}

@media (min-width: 1024px) {
  .mobile-top {
    display: none;
  }
}

.mobile-nav {
  position: fixed;
  inset: auto 0 0 0;
  z-index: 50;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  background: var(--night);
  border-top: 2px solid var(--ink);
  padding-bottom: env(safe-area-inset-bottom, 0);
}

@media (min-width: 1024px) {
  .mobile-nav {
    display: none;
  }
}

.mobile-link {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
  padding: 0.6rem 0 0.55rem;
  color: #a99dce;
  font-size: 0.66rem;
  font-weight: 600;
  text-decoration: none;
}

.mobile-link.is-active {
  color: var(--lime);
}

.mobile-link.is-active span {
  font-weight: 800;
}
</style>
