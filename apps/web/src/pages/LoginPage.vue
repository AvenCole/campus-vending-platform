<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { ArrowRight, LogIn, UserRound, UserPlus } from "@lucide/vue";
import { api } from "../services/api";
import { meta, notify, setUser, user } from "../stores/state";
import type { User } from "../types";

const route = useRoute();
const router = useRouter();

const mode = ref<"login" | "register">("login");
const busy = ref(false);
const error = ref("");
const loginForm = reactive({ username: "", password: "" });
const registerForm = reactive({ username: "", displayName: "", password: "" });

const redirectTarget = computed(() => {
  const target = typeof route.query.redirect === "string" ? route.query.redirect : "";
  return target.startsWith("/") && !target.startsWith("//") ? target : "";
});

function fillDemo(role: "student" | "operator", silent = false) {
  mode.value = "login";
  error.value = "";
  const account = role === "operator" ? meta.value.demo.operator : meta.value.demo.student;
  loginForm.username = account.username;
  loginForm.password = account.password || meta.value.demo.password;
  if (!silent) {
    notify(role === "operator" ? "已填入运营体验账号，点「登录」进入运营台" : "已填入学生体验账号，点「登录」去挑东西");
  }
}

async function submitLogin() {
  if (busy.value) return;
  error.value = "";
  busy.value = true;
  try {
    const data = await api.post<{ user: User }>("/api/auth/login", loginForm);
    setUser(data.user);
    notify(`欢迎回来，${data.user.displayName}`);
    if (redirectTarget.value) await router.push(redirectTarget.value);
    else await router.push(data.user.role === "operator" ? "/operator" : "/");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "登录失败";
  } finally {
    busy.value = false;
  }
}

async function submitRegister() {
  if (busy.value) return;
  error.value = "";
  if (registerForm.password.length < 6) {
    error.value = "密码至少 6 位";
    return;
  }
  busy.value = true;
  try {
    const data = await api.post<{ user: User }>("/api/auth/register", registerForm);
    setUser(data.user);
    notify(`注册成功，账户余额 ¥${(data.user.balanceCents / 100).toFixed(2)} 已到账`);
    await router.push(redirectTarget.value || "/");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "注册失败";
  } finally {
    busy.value = false;
  }
}

function switchMode(next: "login" | "register") {
  mode.value = next;
  error.value = "";
}

onMounted(() => {
  if (route.query.role === "operator") fillDemo("operator", true);
});
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <div class="text-center">
      <h1 class="display text-3xl sm:text-4xl">登录，拿走今晚的补给。</h1>
    </div>

    <!-- 已登录状态 -->
    <div v-if="user" class="card mt-6 p-5 text-center sm:p-7">
      <span class="mx-auto inline-flex size-12 items-center justify-center rounded-full border-2 border-[var(--ink)] bg-[var(--lime)]">
        <UserRound :size="22" aria-hidden="true" />
      </span>
      <h2 class="mt-3 text-xl font-black">你已登录为 {{ user.displayName }}</h2>
      <p class="mt-1 text-sm text-[var(--muted)]">
        {{ user.role === "operator" ? "运营账号" : `学生账号 · 账户余额 ¥${(user.balanceCents / 100).toFixed(2)}` }}
      </p>
      <div class="mt-5 flex flex-wrap justify-center gap-2">
        <RouterLink to="/" class="btn btn-lime">
          回首页挑东西
          <ArrowRight :size="15" aria-hidden="true" />
        </RouterLink>
        <RouterLink v-if="user.role === 'operator'" to="/operator" class="btn btn-ink">进入运营台</RouterLink>
        <RouterLink v-else to="/orders" class="btn btn-paper">我的取货单</RouterLink>
      </div>
    </div>

    <template v-else>
      <!-- 快捷登录账号区 -->
      <section class="panel-dark mt-6 overflow-hidden p-4 sm:p-5" aria-label="体验账号">
        <h2 class="text-base font-extrabold text-white">体验账号</h2>
        <div class="mt-3 grid gap-3 sm:grid-cols-2">
          <div class="demo-card">
            <span class="chip chip-lime self-start">学生端</span>
            <p class="mt-2.5 text-sm font-extrabold text-white">{{ meta.demo.student.displayName }} · <span class="font-num">{{ meta.demo.student.username }}</span></p>
            <button type="button" class="btn btn-lime btn-sm mt-3 w-full" @click="fillDemo('student')">
              一键填入学生账号
            </button>
          </div>
          <div class="demo-card">
            <span class="chip chip-coral self-start">运营端</span>
            <p class="mt-2.5 text-sm font-extrabold text-white">{{ meta.demo.operator.displayName }} · <span class="font-num">{{ meta.demo.operator.username }}</span></p>
            <button type="button" class="btn btn-paper btn-sm mt-3 w-full" @click="fillDemo('operator')">
              一键填入运营账号
            </button>
          </div>
        </div>
      </section>

      <!-- 登录 / 注册卡片 -->
      <section class="card mt-4 overflow-hidden">
        <div class="seg-wrap" role="tablist" aria-label="登录或注册">
          <button
            type="button"
            role="tab"
            class="seg-btn"
            :class="{ 'is-active': mode === 'login' }"
            :aria-selected="mode === 'login'"
            @click="switchMode('login')"
          >
            <LogIn :size="16" aria-hidden="true" />
            登录
          </button>
          <button
            type="button"
            role="tab"
            class="seg-btn"
            :class="{ 'is-active': mode === 'register' }"
            :aria-selected="mode === 'register'"
            @click="switchMode('register')"
          >
            <UserPlus :size="16" aria-hidden="true" />
            注册新账号
          </button>
        </div>

        <div class="p-5 sm:p-6">

          <form v-if="mode === 'login'" class="space-y-4" @submit.prevent="submitLogin">
            <label class="block">
              <span class="mb-1.5 block text-sm font-bold">用户名</span>
              <input
                v-model="loginForm.username"
                type="text"
                class="field"
                autocomplete="username"
                placeholder="如 zhouyuan / hejia"
                required
              />
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-bold">密码</span>
              <input
                v-model="loginForm.password"
                type="password"
                class="field"
                autocomplete="current-password"
                placeholder="请输入密码"
                required
              />
            </label>
            <p v-if="error" class="rounded-xl border-2 border-[#b3261e] bg-[#ffe0da] px-3 py-2.5 text-sm font-bold text-[#9d1f17]" role="alert">
              {{ error }}
            </p>
            <button type="submit" class="btn btn-violet btn-lg w-full" :disabled="busy">
              <LogIn :size="17" aria-hidden="true" />
              {{ busy ? "登录中…" : "登录" }}
            </button>
          </form>

          <form v-else class="space-y-4" @submit.prevent="submitRegister">
            <label class="block">
              <span class="mb-1.5 block text-sm font-bold">用户名</span>
              <input
                v-model="registerForm.username"
                type="text"
                class="field"
                maxlength="20"
                autocomplete="username"
                placeholder="字母开头，3—20 位字母、数字或下划线"
                required
              />
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-bold">昵称</span>
              <input
                v-model="registerForm.displayName"
                type="text"
                class="field"
                maxlength="20"
                placeholder="同学怎么称呼你"
                required
              />
            </label>
            <label class="block">
              <span class="mb-1.5 block text-sm font-bold">密码</span>
              <input
                v-model="registerForm.password"
                type="password"
                class="field"
                minlength="6"
                maxlength="64"
                autocomplete="new-password"
                placeholder="至少 6 位"
                required
              />
            </label>
            <p v-if="error" class="rounded-xl border-2 border-[#b3261e] bg-[#ffe0da] px-3 py-2.5 text-sm font-bold text-[#9d1f17]" role="alert">
              {{ error }}
            </p>
            <button type="submit" class="btn btn-violet btn-lg w-full" :disabled="busy">
              <UserPlus :size="17" aria-hidden="true" />
              {{ busy ? "注册中…" : "注册" }}
            </button>
          </form>
        </div>
      </section>

      <p class="mt-4 text-center text-xs">
        <RouterLink to="/" class="font-bold text-[var(--violet)] underline">返回首页</RouterLink>
      </p>
    </template>
  </div>
</template>

<style scoped>
.demo-card {
  display: flex;
  flex-direction: column;
  padding: 0.85rem;
  border: 1.5px solid rgba(255, 255, 255, 0.16);
  border-radius: 0.95rem;
  background: rgba(255, 255, 255, 0.05);
}

.seg-wrap {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.4rem;
  padding: 0.55rem;
  background: var(--violet-soft);
  border-bottom: 2px solid var(--ink);
}

.seg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  height: 2.65rem;
  border: 2px solid transparent;
  border-radius: 0.75rem;
  background: transparent;
  color: var(--muted);
  font-size: 0.88rem;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.seg-btn:hover {
  color: var(--ink);
}

.seg-btn.is-active {
  border-color: var(--ink);
  background: #fff;
  color: var(--ink);
  font-weight: 800;
  box-shadow: 2px 2px 0 0 var(--ink);
}
</style>
