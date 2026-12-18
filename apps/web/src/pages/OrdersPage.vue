<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  ReceiptText,
  RefreshCw,
  ScanLine,
} from "@lucide/vue";
import { api } from "../services/api";
import {
  formatClock,
  formatTime,
  notify,
  statusLabel,
  updateBalance,
  user,
  yuan,
} from "../stores/state";
import type { MyOrders, Order, OrderStatus } from "../types";

type FilterKey = "all" | "pending" | "done" | "closed";

const orders = ref<Order[]>([]);
const balanceCents = ref(0);
const loading = ref(true);
const error = ref("");
const filter = ref<FilterKey>("all");
const cancellingId = ref<number | null>(null);

const counts = computed(() => ({
  all: orders.value.length,
  pending: orders.value.filter((o) => o.status === "pending").length,
  done: orders.value.filter((o) => o.status === "picked_up").length,
  closed: orders.value.filter((o) => o.status === "cancelled" || o.status === "expired").length,
}));

const tabs = computed<{ key: FilterKey; label: string; count: number }[]>(() => [
  { key: "all", label: "全部", count: counts.value.all },
  { key: "pending", label: "待取货", count: counts.value.pending },
  { key: "done", label: "已取货", count: counts.value.done },
  { key: "closed", label: "已取消 / 过期", count: counts.value.closed },
]);

const filtered = computed(() => {
  if (filter.value === "all") return orders.value;
  if (filter.value === "pending") return orders.value.filter((o) => o.status === "pending");
  if (filter.value === "done") return orders.value.filter((o) => o.status === "picked_up");
  return orders.value.filter((o) => o.status === "cancelled" || o.status === "expired");
});

function statusChipClass(status: OrderStatus) {
  const map: Record<OrderStatus, string> = {
    pending: "chip-lime",
    picked_up: "chip-ok",
    cancelled: "chip-muted",
    expired: "chip-muted",
  };
  return map[status] || "";
}

async function load() {
  error.value = "";
  loading.value = true;
  try {
    const data = await api.get<MyOrders>("/api/orders/mine");
    orders.value = data.orders;
    balanceCents.value = data.balanceCents;
    updateBalance(data.balanceCents);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "订单加载失败";
  } finally {
    loading.value = false;
  }
}

async function cancelOrder(order: Order) {
  if (cancellingId.value) return;
  if (!window.confirm("取消后账户余额和库存会立即退回。确定取消这单吗？")) return;
  cancellingId.value = order.id;
  try {
    const data = await api.post<{ order: Order; balanceCents: number; notice: string }>(
      `/api/orders/${order.id}/cancel`,
    );
    notify(data.notice || "订单已取消");
    await load();
  } catch (e) {
    notify(e instanceof Error ? e.message : "取消失败，请稍后再试", "error");
  } finally {
    cancellingId.value = null;
  }
}

onMounted(() => {
  void load();
});
</script>

<template>
  <div>
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="display text-3xl sm:text-4xl">我的取货单</h1>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <div v-if="user && user.role === 'student'" class="card flex items-center gap-3 !rounded-xl px-4 py-2.5 !shadow-[3px_3px_0_0_var(--ink)]">
          <span class="text-[11px] font-bold text-[var(--muted)]">账户余额</span>
          <span class="font-num text-xl font-black">{{ yuan(balanceCents) }}</span>
        </div>
        <button type="button" class="btn btn-paper btn-sm" :disabled="loading" @click="load">
          <RefreshCw :size="14" aria-hidden="true" />
          刷新
        </button>
      </div>
    </div>

    <!-- 运营账号提示 -->
    <div v-if="user?.role === 'operator'" class="card mt-6 p-6">
      <p class="text-base font-extrabold">你当前是运营账号，没有个人取货单。</p>
      <p class="mt-1 text-sm text-[var(--muted)]">运营同学可以在运营台看全部订单、补货预警和反馈。</p>
      <RouterLink to="/operator" class="btn btn-ink mt-4">
        去运营台
        <ArrowRight :size="15" aria-hidden="true" />
      </RouterLink>
    </div>

    <template v-else>
      <div class="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div class="tabs-row" role="tablist" aria-label="订单筛选">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            role="tab"
            class="tab-pill"
            :class="{ 'is-active': filter === tab.key }"
            :aria-selected="filter === tab.key"
            @click="filter = tab.key"
          >
            {{ tab.label }}
            <small class="font-num">{{ tab.count }}</small>
          </button>
        </div>
        <RouterLink to="/terminal" class="btn btn-lime btn-sm">
          <ScanLine :size="15" aria-hidden="true" />
          去取货台
        </RouterLink>
      </div>

      <div v-if="loading" class="card mt-4 p-8 text-center text-sm text-[var(--muted)]">正在翻取货单…</div>

      <div v-else-if="error" class="card mt-4 flex flex-wrap items-center justify-between gap-3 p-5 text-sm">
        <span class="inline-flex items-center gap-2 font-bold text-[#9d1f17]">
          <CircleAlert :size="17" aria-hidden="true" />
          {{ error }}
        </span>
        <button type="button" class="btn btn-paper btn-sm" @click="load">重试</button>
      </div>

      <div v-else-if="orders.length === 0" class="card mt-4 p-10 text-center">
        <span class="mx-auto inline-flex size-14 items-center justify-center rounded-2xl border-2 border-[var(--ink)] bg-[var(--lime)]">
          <ReceiptText :size="24" aria-hidden="true" />
        </span>
        <h2 class="mt-3 text-xl font-black">还没有取货单</h2>
        <RouterLink to="/" class="btn btn-lime mt-4">
          去挑点东西
          <ArrowRight :size="15" aria-hidden="true" />
        </RouterLink>
      </div>

      <div v-else-if="filtered.length === 0" class="card mt-4 p-8 text-center text-sm text-[var(--muted)]">
        这个筛选下还没有订单，换一个看看。
      </div>

      <div v-else class="mt-4 grid gap-4 lg:grid-cols-2">
        <article
          v-for="order in filtered"
          :key="order.id"
          class="order-card card overflow-hidden"
          :class="`st-${order.status}`"
        >
          <div class="flex items-center justify-between gap-2 border-b-2 border-dashed border-[var(--ink)]/15 px-4 py-2.5">
            <span class="font-num text-[11px] font-bold tracking-wider text-[var(--muted)]">{{ order.orderNo }}</span>
            <span class="chip !py-0.5 !text-[10px]" :class="statusChipClass(order.status)">
              {{ statusLabel(order.status) }}
            </span>
          </div>

          <div class="p-4">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="text-base font-extrabold">{{ order.machine?.name || "柜机" }}</p>
                <p class="mt-0.5 text-xs text-[var(--muted)]">
                  {{ order.machine?.buildingName }} · {{ order.machine?.location }}
                </p>
              </div>
              <div class="shrink-0 text-right">
                <p class="font-num text-lg font-black">{{ yuan(order.totalCents) }}</p>
                <p class="mt-0.5 text-[11px] text-[var(--muted)]">{{ formatTime(order.createdAt) }}</p>
              </div>
            </div>

            <ul class="mt-3 space-y-1">
              <li v-for="it in order.items" :key="it.productId" class="flex justify-between gap-3 text-xs">
                <span class="truncate">{{ it.emoji }} {{ it.productName }} × {{ it.quantity }}</span>
                <span class="font-num shrink-0">{{ yuan(it.lineTotalCents) }}</span>
              </li>
            </ul>

            <!-- 待取货：取货码 + 操作 -->
            <div v-if="order.status === 'pending'" class="pending-box mt-4">
              <div class="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div class="mt-1.5 flex gap-1.5" :aria-label="`取货码 ${order.pickupCode}`">
                    <span v-for="(digit, index) in order.pickupCode.split('')" :key="index" class="mini-digit">{{ digit }}</span>
                  </div>
                </div>
                <div class="flex flex-col gap-1.5">
                  <RouterLink
                    :to="{ path: '/terminal', query: { machine: order.machine?.id, code: order.pickupCode } }"
                    class="btn btn-lime btn-sm"
                  >
                    <ScanLine :size="14" aria-hidden="true" />
                    去取货台
                  </RouterLink>
                  <button
                    type="button"
                    class="btn btn-paper btn-sm"
                    :disabled="cancellingId === order.id"
                    @click="cancelOrder(order)"
                  >
                    {{ cancellingId === order.id ? "取消中…" : "取消订单" }}
                  </button>
                </div>
              </div>
              <p class="mt-2.5 flex items-center gap-1.5 text-xs text-[var(--muted)]">
                <Clock3 :size="13" class="shrink-0" aria-hidden="true" />
                请在 <span class="font-num font-bold text-[var(--ink)]">{{ formatClock(order.expiresAt) }}</span> 前取货
              </p>
            </div>

            <p v-else-if="order.status === 'picked_up'" class="mt-3.5 flex items-center gap-1.5 text-xs font-bold text-[#116a44]">
              <CircleCheck :size="15" aria-hidden="true" />
              已于 {{ formatTime(order.pickedUpAt) }} 取货
            </p>
            <p v-else-if="order.status === 'cancelled'" class="mt-3.5 text-xs leading-5 text-[var(--muted)]">
              已于 {{ formatTime(order.cancelledAt) }} 取消
            </p>
            <p v-else class="mt-3.5 text-xs leading-5 text-[var(--muted)]">
              已过期（{{ formatTime(order.expiredAt) }}）
            </p>
          </div>
        </article>
      </div>
    </template>
  </div>
</template>

<style scoped>
.tabs-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.tab-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.45rem 0.8rem;
  border: 2px solid var(--ink);
  border-radius: 999px;
  background: #fff;
  color: var(--ink);
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.12s ease, box-shadow 0.12s ease, background 0.15s ease;
}

.tab-pill small {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.25rem;
  padding: 0.05rem 0.3rem;
  border-radius: 999px;
  background: var(--violet-soft);
  font-size: 0.64rem;
  font-weight: 800;
}

.tab-pill:hover {
  transform: translate(-1px, -1px);
  box-shadow: 2px 2px 0 0 var(--ink);
}

.tab-pill.is-active {
  background: var(--lime);
  box-shadow: 2px 2px 0 0 var(--ink);
}

.tab-pill.is-active small {
  background: var(--ink);
  color: var(--lime);
}

.order-card {
  border-left-width: 8px;
}

.order-card.st-pending {
  border-left-color: var(--lime);
}

.order-card.st-picked_up {
  border-left-color: #2f9e6e;
}

.order-card.st-cancelled,
.order-card.st-expired {
  border-left-color: #b9b1d4;
}

.pending-box {
  padding: 0.85rem;
  border: 2px dashed rgba(26, 19, 51, 0.3);
  border-radius: 0.95rem;
  background: color-mix(in oklab, var(--lime-soft) 72%, #fff);
}

.mini-digit {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2.35rem;
  border: 2px solid var(--ink);
  border-radius: 0.55rem;
  background: #fff;
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
  font-size: 1.05rem;
  font-weight: 900;
}
</style>
