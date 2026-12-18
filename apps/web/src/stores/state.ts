import { computed, ref } from "vue";
import { api } from "../services/api";
import type { Meta, Stats, User } from "../types";

export const user = ref<User | null>(null);
export const meta = ref<Meta>({
  appName: "宿夜柜",
  demo: {
    student: { username: "zhouyuan", displayName: "学生账号", password: "" },
    operator: { username: "hejia", displayName: "运营账号", password: "" },
    password: "",
  },
  categories: [],
  feedbackTypes: [],
  lowStockDefault: 5,
  restockTarget: 10,
  orderTtlMinutes: 120,
  signupBalanceCents: 3000,
});
export const stats = ref<Stats | null>(null);
export const ready = ref(false);
export const message = ref("");
export const messageType = ref<"success" | "error">("success");

export const isLoggedIn = computed(() => Boolean(user.value));
export const isOperator = computed(() => user.value?.role === "operator");

let toastTimer: number | undefined;

export function notify(text: string, type: "success" | "error" = "success") {
  message.value = text;
  messageType.value = type;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    if (message.value === text) message.value = "";
  }, 4200);
}

export async function refreshStats() {
  try {
    stats.value = await api.get<Stats>("/api/stats");
  } catch {
    // 统计失败不阻断页面
  }
}

export async function initialize() {
  try {
    const metaRes = await api.get<Meta>("/api/meta");
    meta.value = metaRes;
  } catch (error) {
    notify(error instanceof Error ? error.message : "初始化失败", "error");
  }
  try {
    const me = await api.get<{ user: User | null }>("/api/auth/me");
    user.value = me.user;
  } catch {
    user.value = null;
  }
  await refreshStats();
  ready.value = true;
}

export function setUser(next: User | null) {
  user.value = next;
  void refreshStats();
}

export function updateBalance(balanceCents: number) {
  if (user.value) user.value = { ...user.value, balanceCents };
}

export function yuan(cents: number | null | undefined) {
  const value = Number(cents || 0) / 100;
  return `¥${value.toFixed(2)}`;
}

export function formatTime(iso: string | null | undefined, withYear = false) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const beijing = new Date(date.getTime() + 8 * 3600 * 1000);
  const isoStr = beijing.toISOString();
  const month = isoStr.slice(5, 7);
  const day = isoStr.slice(8, 10);
  const hh = isoStr.slice(11, 13);
  const mm = isoStr.slice(14, 16);
  return withYear ? `${isoStr.slice(0, 4)}-${month}-${day} ${hh}:${mm}` : `${month}-${day} ${hh}:${mm}`;
}

export function formatClock(iso: string | null | undefined) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const beijing = new Date(date.getTime() + 8 * 3600 * 1000);
  const isoStr = beijing.toISOString();
  return `${isoStr.slice(11, 16)}`;
}

export function statusLabel(status: string) {
  const map: Record<string, string> = {
    pending: "待取货",
    picked_up: "已取货",
    cancelled: "已取消",
    expired: "已过期",
    online: "营业中",
    maintenance: "维护中",
    open: "待处理",
    resolved: "已处理",
    ok: "库存充足",
    low: "库存偏低",
    out: "已售罄",
  };
  return map[status] || status;
}
