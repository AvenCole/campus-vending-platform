<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import {
  ArrowRight,
  Check,
  Clock3,
  MessageSquareWarning,
  PackageOpen,
  RefreshCw,
  Store,
  TriangleAlert,
  Wallet,
  Wrench,
} from "@lucide/vue";
import { api } from "../services/api";
import { formatTime, notify, statusLabel, user, yuan } from "../stores/state";
import type {
  Feedback,
  InventoryItem,
  LowStockItem,
  OperatorInventory,
  OperatorOverview,
} from "../types";

type TabKey = "overview" | "inventory" | "feedback";

const tab = ref<TabKey>("overview");
const overview = ref<OperatorOverview | null>(null);
const inventory = ref<OperatorInventory | null>(null);
const feedback = ref<Feedback[]>([]);
const loading = ref(true);
const error = ref("");
const refreshing = ref(false);
const restockInputs = reactive<Record<number, string>>({});
const restockingId = ref<number | null>(null);
const resolvingId = ref<number | null>(null);
const statusBusy = ref(false);

const tabs = computed<{ key: TabKey; label: string; badge: number | null }[]>(() => [
  { key: "overview", label: "概览", badge: null },
  { key: "inventory", label: "库存与补货", badge: overview.value?.lowStockCount ?? 0 },
  { key: "feedback", label: "反馈处理", badge: overview.value?.openFeedbackCount ?? 0 },
]);

const maxRevenue = computed(() =>
  Math.max(1, ...(overview.value?.last7Days.map((day) => day.revenueCents) || [1])),
);
const weekTotalCents = computed(() =>
  (overview.value?.last7Days || []).reduce((sum, day) => sum + day.revenueCents, 0),
);
const weekOrders = computed(() =>
  (overview.value?.last7Days || []).reduce((sum, day) => sum + day.orders, 0),
);
const maxTopQty = computed(() =>
  Math.max(1, ...(overview.value?.topProducts.map((p) => p.quantity) || [1])),
);

function barHeight(cents: number) {
  return `${Math.max(3, Math.round((cents / maxRevenue.value) * 100))}%`;
}

function topWidth(quantity: number) {
  return `${Math.max(8, Math.round((quantity / maxTopQty.value) * 100))}%`;
}

function orderChipClass(status: string) {
  if (status === "pending") return "chip-lime";
  if (status === "picked_up") return "chip-ok";
  return "chip-muted";
}

function feedbackTypeClass(type: string) {
  if (type === "out_of_stock") return "chip-coral";
  if (type === "jam") return "chip-warn";
  return "chip-soft";
}

function clearRestockInputs() {
  const record = restockInputs as Record<string, string>;
  for (const key of Object.keys(record)) delete record[key];
}

async function loadInventory(machineId?: number, silent = false) {
  if (!silent && inventory.value) {
    // 切换柜机时不清空旧表，避免页面闪烁；重载时再用新数据覆盖
  }
  try {
    const query = machineId ? `?machineId=${machineId}` : "";
    const data = await api.get<OperatorInventory>(`/api/operator/inventory${query}`);
    inventory.value = data;
    clearRestockInputs();
    for (const item of data.items) {
      restockInputs[item.productId] = item.suggestedRestock > 0 ? String(item.suggestedRestock) : "";
    }
  } catch (e) {
    notify(e instanceof Error ? e.message : "库存加载失败", "error");
  }
}

async function refreshOverview() {
  overview.value = await api.get<OperatorOverview>("/api/operator/overview");
}

async function loadFeedback() {
  const data = await api.get<{ feedback: Feedback[] }>("/api/operator/feedback");
  feedback.value = data.feedback;
}

async function loadAll() {
  error.value = "";
  loading.value = true;
  try {
    const [ov, fb] = await Promise.all([
      api.get<OperatorOverview>("/api/operator/overview"),
      api.get<{ feedback: Feedback[] }>("/api/operator/feedback"),
    ]);
    overview.value = ov;
    feedback.value = fb.feedback;
    await loadInventory(ov.recentOrders[0] ? undefined : undefined, true);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "运营台加载失败";
  } finally {
    loading.value = false;
  }
}

async function refreshAll() {
  if (refreshing.value) return;
  refreshing.value = true;
  try {
    await Promise.all([refreshOverview(), loadFeedback(), loadInventory(inventory.value?.selectedMachineId, true)]);
    notify("数据已刷新");
  } catch (e) {
    notify(e instanceof Error ? e.message : "刷新失败", "error");
  } finally {
    refreshing.value = false;
  }
}

function selectMachine(id: number) {
  if (!inventory.value || inventory.value.selectedMachineId === id) return;
  void loadInventory(id);
}

async function toggleStatus() {
  const machine = inventory.value?.machine;
  if (!machine || statusBusy.value) return;
  const next = machine.status === "online" ? "maintenance" : "online";
  if (next === "maintenance" && !window.confirm("设为维护中后，学生端暂时不能在「" + machine.name + "」下单，确定吗？")) {
    return;
  }
  statusBusy.value = true;
  try {
    const data = await api.post<{ notice: string }>(`/api/operator/machines/${machine.id}/status`, { status: next });
    notify(data.notice || "柜机状态已更新");
    await Promise.all([loadInventory(machine.id), refreshOverview()]);
  } catch (e) {
    notify(e instanceof Error ? e.message : "状态更新失败", "error");
  } finally {
    statusBusy.value = false;
  }
}

async function restock(item: InventoryItem) {
  if (!inventory.value || restockingId.value) return;
  const raw = restockInputs[item.productId];
  const quantity = Number(raw);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
    notify("补货数量需为 1—999 的整数", "error");
    return;
  }
  restockingId.value = item.productId;
  try {
    const data = await api.post<{ notice: string }>("/api/operator/restock", {
      machineId: inventory.value.selectedMachineId,
      productId: item.productId,
      quantity,
      note: "运营台补货",
    });
    notify(data.notice || "补货成功");
    await Promise.all([loadInventory(inventory.value.selectedMachineId, true), refreshOverview()]);
  } catch (e) {
    notify(e instanceof Error ? e.message : "补货失败，请重试", "error");
  } finally {
    restockingId.value = null;
  }
}

function goRestock(low: LowStockItem) {
  tab.value = "inventory";
  void loadInventory(low.machineId);
}

async function resolveFeedback(item: Feedback) {
  if (resolvingId.value) return;
  resolvingId.value = item.id;
  try {
    await api.post(`/api/operator/feedback/${item.id}/resolve`);
    notify("反馈已标记为已处理");
    await Promise.all([loadFeedback(), refreshOverview()]);
  } catch (e) {
    notify(e instanceof Error ? e.message : "处理失败，请重试", "error");
  } finally {
    resolvingId.value = null;
  }
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <div>
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="display text-3xl sm:text-4xl">补货，不再靠巡楼。</h1>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <span class="chip chip-violet">{{ user?.displayName }} · 运营账号</span>
        <button type="button" class="btn btn-paper btn-sm" :disabled="refreshing || loading" @click="refreshAll">
          <RefreshCw :size="14" :class="{ 'animate-spin': refreshing }" aria-hidden="true" />
          刷新数据
        </button>
      </div>
    </div>

    <div v-if="loading && !overview" class="card mt-6 p-10 text-center text-sm text-[var(--muted)]">
      正在核对 7 天订单、库存和反馈…
    </div>

    <div v-else-if="error && !overview" class="card mt-6 flex flex-wrap items-center justify-between gap-3 p-5">
      <span class="text-sm font-bold text-[#9d1f17]">{{ error }}</span>
      <button type="button" class="btn btn-paper btn-sm" @click="loadAll">重试</button>
    </div>

    <div v-else-if="overview">
      <!-- KPI -->
      <section class="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5" aria-label="运营概览指标">
        <div class="kpi-card">
          <div class="flex items-center justify-between gap-2">
            <span class="kpi-label">今日销售额</span>
            <span class="kpi-icon"><Wallet :size="15" aria-hidden="true" /></span>
          </div>
          <p class="font-num mt-2 text-2xl font-black">{{ yuan(overview.todayRevenueCents) }}</p>
        </div>
        <div class="kpi-card">
          <div class="flex items-center justify-between gap-2">
            <span class="kpi-label">待取货</span>
            <span class="kpi-icon"><Clock3 :size="15" aria-hidden="true" /></span>
          </div>
          <p class="font-num mt-2 text-2xl font-black">{{ overview.pendingCount }}</p>
        </div>
        <div class="kpi-card">
          <div class="flex items-center justify-between gap-2">
            <span class="kpi-label">低库存预警</span>
            <span class="kpi-icon kpi-icon-warn"><TriangleAlert :size="15" aria-hidden="true" /></span>
          </div>
          <p class="font-num mt-2 text-2xl font-black" :class="overview.lowStockCount > 0 ? 'text-[#9d1f17]' : ''">
            {{ overview.lowStockCount }}
          </p>
        </div>
        <div class="kpi-card">
          <div class="flex items-center justify-between gap-2">
            <span class="kpi-label">待处理反馈</span>
            <span class="kpi-icon kpi-icon-violet"><MessageSquareWarning :size="15" aria-hidden="true" /></span>
          </div>
          <p class="font-num mt-2 text-2xl font-black">{{ overview.openFeedbackCount }}</p>
        </div>
        <div class="kpi-card">
          <div class="flex items-center justify-between gap-2">
            <span class="kpi-label">在线柜机</span>
            <span class="kpi-icon"><Store :size="15" aria-hidden="true" /></span>
          </div>
          <p class="font-num mt-2 text-2xl font-black">
            {{ overview.machines.online }}<small class="text-sm font-bold text-[var(--muted)]">/{{ overview.machines.total }}</small>
          </p>
        </div>
      </section>

      <!-- Tabs -->
      <div class="tabs-row mt-5" role="tablist" aria-label="运营台分区">
        <button
          v-for="t in tabs"
          :key="t.key"
          type="button"
          role="tab"
          class="tab-pill"
          :class="{ 'is-active': tab === t.key }"
          :aria-selected="tab === t.key"
          @click="tab = t.key"
        >
          {{ t.label }}
          <small v-if="t.badge !== null" class="font-num" :class="{ '!bg-[var(--coral)] !text-white': t.key !== 'overview' && t.badge > 0 }">
            {{ t.badge }}
          </small>
        </button>
      </div>

      <!-- ============ 概览 ============ -->
      <section v-if="tab === 'overview'" class="mt-4 space-y-4">
        <div class="grid gap-4 xl:grid-cols-12">
          <!-- 7 日销售 -->
          <div class="card p-4 sm:p-5 xl:col-span-7">
            <div class="flex flex-wrap items-end justify-between gap-2">
              <h2 class="text-lg font-black">近 7 天销售</h2>
              <p class="text-xs text-[var(--muted)]">
                合计 <span class="font-num font-extrabold text-[var(--ink)]">{{ yuan(weekTotalCents) }}</span> · {{ weekOrders }} 单
              </p>
            </div>
            <div class="chart mt-5" role="img" aria-label="近 7 天销售额柱状图">
              <div v-for="(day, index) in overview.last7Days" :key="day.date" class="chart-col">
                <span class="chart-val font-num">{{ day.revenueCents > 0 ? yuan(day.revenueCents) : "—" }}</span>
                <div class="chart-track">
                  <div
                    class="chart-bar"
                    :class="{ 'is-today': index === overview.last7Days.length - 1 }"
                    :style="{ height: barHeight(day.revenueCents) }"
                    :title="`${day.date}：${yuan(day.revenueCents)} / ${day.orders} 单`"
                  ></div>
                </div>
                <span class="chart-date font-num">{{ day.label }}</span>
                <span class="chart-orders font-num">{{ day.orders }} 单</span>
              </div>
            </div>
          </div>

          <!-- 热销 -->
          <div class="card p-4 sm:p-5 xl:col-span-5">
            <h2 class="text-lg font-black">热销商品</h2>
            <ol v-if="overview.topProducts.length" class="mt-3.5 space-y-3">
              <li v-for="(product, index) in overview.topProducts" :key="product.productId" class="flex items-center gap-2.5">
                <span class="rank font-num">{{ String(index + 1).padStart(2, "0") }}</span>
                <span class="emoji-box size-8 shrink-0 !rounded-lg text-base" aria-hidden="true">{{ product.emoji }}</span>
                <div class="min-w-0 flex-1">
                  <div class="flex justify-between gap-2 text-xs font-bold">
                    <span class="truncate">{{ product.name }}</span>
                    <span class="font-num shrink-0">{{ product.quantity }} 件</span>
                  </div>
                  <div class="mt-1 h-2 overflow-hidden rounded-full border border-[var(--ink)]/20 bg-[var(--lav)]">
                    <div class="h-full rounded-full bg-[var(--violet)]" :style="{ width: topWidth(product.quantity) }"></div>
                  </div>
                </div>
                <span class="font-num w-16 shrink-0 text-right text-[11px] text-[var(--muted)]">{{ yuan(product.revenueCents) }}</span>
              </li>
            </ol>
            <p v-else class="mt-4 text-sm text-[var(--muted)]">还没有足够的订单数据。</p>
          </div>
        </div>

        <div class="grid gap-4 xl:grid-cols-12">
          <!-- 低库存 -->
          <div class="card p-4 sm:p-5 xl:col-span-6">
            <div class="flex items-end justify-between gap-2">
              <h2 class="text-lg font-black">低库存预警 <span class="font-num text-sm text-[var(--muted)]">({{ overview.lowStockCount }})</span></h2>
              <button type="button" class="text-xs font-bold text-[var(--violet)] underline" @click="tab = 'inventory'">
                去库存页
              </button>
            </div>
            <ul v-if="overview.lowStockList.length" class="mt-3 divide-y-2 divide-dashed divide-[var(--ink)]/12">
              <li v-for="low in overview.lowStockList" :key="`${low.machineId}-${low.productId}`" class="flex flex-wrap items-center gap-2 py-2.5">
                <span class="emoji-box size-9 shrink-0 !rounded-lg text-lg" aria-hidden="true">{{ low.emoji }}</span>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-bold">{{ low.productName }}</p>
                  <p class="text-[11px] text-[var(--muted)]">{{ low.buildingName }} · {{ low.machineName }}</p>
                </div>
                <p class="font-num text-xs font-extrabold" :class="low.quantity <= 0 ? 'text-[#9d1f17]' : 'text-[#7a4b00]'">
                  余 {{ low.quantity }}<span class="font-normal text-[var(--muted)]"> / 预警 {{ low.lowThreshold }}</span>
                </p>
                <button type="button" class="btn btn-paper btn-sm" @click="goRestock(low)">
                  +{{ low.suggestedRestock }}
                  <ArrowRight :size="13" aria-hidden="true" />
                </button>
              </li>
            </ul>
            <p v-else class="mt-4 text-sm text-[var(--muted)]">库存都在预警线以上，今晚可以安心睡觉。</p>
          </div>

          <!-- 最新订单 -->
          <div class="card p-4 sm:p-5 xl:col-span-6">
            <h2 class="text-lg font-black">最新订单</h2>
            <ul v-if="overview.recentOrders.length" class="mt-3 divide-y-2 divide-dashed divide-[var(--ink)]/12">
              <li v-for="order in overview.recentOrders" :key="order.id" class="flex items-center gap-2 py-2.5">
                <div class="min-w-0 flex-1">
                  <p class="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                    <span class="font-num">{{ order.orderNo }}</span>
                    <span class="chip !py-0 !text-[10px]" :class="orderChipClass(order.status)">{{ statusLabel(order.status) }}</span>
                  </p>
                  <p class="mt-0.5 truncate text-[11px] text-[var(--muted)]">
                    {{ order.userName }} · {{ order.machineName }} · {{ order.summary }}
                  </p>
                </div>
                <span class="font-num shrink-0 text-sm font-black">{{ yuan(order.totalCents) }}</span>
              </li>
            </ul>
            <p v-else class="mt-4 text-sm text-[var(--muted)]">还没有订单。</p>
          </div>
        </div>
      </section>

      <!-- ============ 库存与补货 ============ -->
      <section v-else-if="tab === 'inventory'" class="mt-4 space-y-4">
        <div class="flex flex-wrap gap-2" role="tablist" aria-label="选择柜机">
          <button
            v-for="machine in inventory?.machines || []"
            :key="machine.id"
            type="button"
            class="machine-pill"
            :class="{ 'is-active': inventory?.selectedMachineId === machine.id }"
            @click="selectMachine(machine.id)"
          >
            <span class="live-dot" :class="machine.status === 'online' ? '' : '!bg-[#e18b1a] !shadow-none'" aria-hidden="true"></span>
            <span class="font-bold">{{ machine.name }}</span>
            <span class="opacity-65">· {{ machine.buildingName }}</span>
          </button>
        </div>

        <div v-if="inventory?.machine" class="card p-4 sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0">
              <h2 class="text-xl font-black">
                {{ inventory.machine.name }}
                <span class="text-xs font-semibold text-[var(--muted)]">
                  · {{ inventory.machine.buildingName }} {{ inventory.machine.location }}
                </span>
              </h2>
              <p class="mt-1 text-xs leading-5 text-[var(--muted)]">
                最近补货 {{ formatTime(inventory.machine.lastRestockAt) }} · 在售 {{ inventory.stats.skuCount }} 种 ·
                库存 {{ inventory.stats.totalUnits }} 件 · 偏低 {{ inventory.stats.lowCount }} · 售罄 {{ inventory.stats.outCount }}
              </p>
            </div>
            <button type="button" class="btn btn-paper btn-sm" :disabled="statusBusy" @click="toggleStatus">
              <Wrench :size="14" aria-hidden="true" />
              {{ inventory.machine.status === "online" ? "设为维护中" : "恢复营业" }}
            </button>
          </div>
        </div>

        <div class="card overflow-hidden">
          <div class="shelf-head">
            <span class="text-sm font-extrabold">柜内库存</span>
          </div>
          <ul v-if="inventory && inventory.items.length" class="divide-y-2 divide-dashed divide-[var(--ink)]/12">
            <li
              v-for="item in inventory.items"
              :key="item.productId"
              class="inv-row"
              :class="{ 'is-low': item.low }"
            >
              <div class="flex min-w-0 flex-1 basis-[13rem] items-center gap-2.5">
                <span class="emoji-box size-10 shrink-0 text-xl" aria-hidden="true">{{ item.emoji }}</span>
                <div class="min-w-0">
                  <p class="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                    <span class="truncate">{{ item.name }}</span>
                    <span v-if="item.discountLabel" class="chip chip-coral !py-0 !text-[10px]">{{ item.discountLabel }}</span>
                  </p>
                  <p class="truncate text-[11px] text-[var(--muted)]">{{ item.category }} · {{ item.spec }}</p>
                </div>
              </div>

              <div class="w-[4.8rem] shrink-0 text-left sm:text-right">
                <p class="font-num text-sm font-black">{{ yuan(item.effectivePriceCents) }}</p>
                <p v-if="item.discountPriceCents !== null" class="font-num text-[10px] text-[var(--muted)] line-through">
                  {{ yuan(item.priceCents) }}
                </p>
              </div>

              <div class="w-[4.3rem] shrink-0">
                <p class="text-[10px] text-[var(--muted)]">当前库存</p>
                <p class="font-num text-lg font-black" :class="item.out ? 'text-[#9d1f17]' : item.low ? 'text-[#7a4b00]' : 'text-[#116a44]'">
                  {{ item.quantity }}
                </p>
              </div>

              <span class="chip !py-0.5 !text-[10px]" :class="item.out ? 'chip-danger' : item.low ? 'chip-warn' : 'chip-ok'">
                {{ item.out ? "已售罄" : item.low ? `偏低 · 预警 ${item.lowThreshold}` : "充足" }}
              </span>

              <div class="flex shrink-0 items-center gap-1.5">
                <input
                  v-model="restockInputs[item.productId]"
                  type="number"
                  min="1"
                  max="999"
                  inputmode="numeric"
                  class="field !h-9 !w-[4.8rem] !px-2 text-center font-num !text-xs"
                  :aria-label="`${item.name} 补货数量`"
                  placeholder="数量"
                />
                <button
                  type="button"
                  class="btn btn-lime btn-sm"
                  :disabled="restockingId === item.productId"
                  @click="restock(item)"
                >
                  <PackageOpen :size="14" aria-hidden="true" />
                  {{ restockingId === item.productId ? "补货中…" : "补货" }}
                </button>
              </div>
            </li>
          </ul>
          <div v-else class="p-6 text-center text-sm text-[var(--muted)]">这台柜子暂时没有可售商品。</div>
        </div>

        <div v-if="inventory" class="card p-4 sm:p-5">
          <div class="flex items-end justify-between gap-2">
            <h2 class="text-base font-black">最近补货记录</h2>
          </div>
          <ul v-if="inventory.logs.length" class="mt-3 space-y-2">
            <li v-for="log in inventory.logs" :key="log.id" class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span class="font-num text-[var(--muted)]">{{ formatTime(log.createdAt) }}</span>
              <span class="font-bold">{{ log.machineName }}</span>
              <span>{{ log.emoji }} {{ log.productName }}</span>
              <span class="chip chip-lime !py-0 !text-[10px] font-num">+{{ log.quantity }}</span>
              <span class="text-[var(--muted)]">{{ log.operatorName }}{{ log.note ? ` · ${log.note}` : "" }}</span>
            </li>
          </ul>
          <p v-else class="mt-2 text-xs text-[var(--muted)]">还没有补货记录。</p>
        </div>
      </section>

      <!-- ============ 反馈处理 ============ -->
      <section v-else class="mt-4">
        <div v-if="feedback.length === 0" class="card p-8 text-center text-sm text-[var(--muted)]">
          还没有收到反馈。学生可在柜机页点「缺货 / 卡货反馈」。
        </div>
        <div v-else class="grid gap-4 lg:grid-cols-2">
          <article
            v-for="item in feedback"
            :key="item.id"
            class="feedback-card card p-4"
            :class="`fb-${item.status}`"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="chip !py-0.5 !text-[10px]" :class="feedbackTypeClass(item.type)">{{ item.typeLabel }}</span>
                <span class="chip !py-0.5 !text-[10px]" :class="item.status === 'open' ? 'chip-warn' : 'chip-ok'">
                  {{ item.status === "open" ? "待处理" : "已处理" }}
                </span>
              </div>
              <span class="font-num text-[10px] text-[var(--muted)]">{{ formatTime(item.createdAt) }}</span>
            </div>

            <p class="mt-2 text-xs font-bold">
              {{ item.user?.displayName || "同学" }} · {{ item.machine?.name }}
              <template v-if="item.product">· {{ item.product.emoji }} {{ item.product.name }}</template>
            </p>
            <p class="quote mt-2">“{{ item.note }}”</p>

            <div class="mt-3 flex justify-end">
              <button
                v-if="item.status === 'open'"
                type="button"
                class="btn btn-lime btn-sm"
                :disabled="resolvingId === item.id"
                @click="resolveFeedback(item)"
              >
                <Check :size="14" aria-hidden="true" />
                {{ resolvingId === item.id ? "处理中…" : "标记已处理" }}
              </button>
            </div>
          </article>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.kpi-card {
  padding: 0.9rem 1rem;
  background: #fff;
  border: 2px solid var(--ink);
  border-radius: 0.95rem;
  box-shadow: 3px 3px 0 0 var(--ink);
}

.kpi-label {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--muted);
}

.kpi-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.8rem;
  height: 1.8rem;
  flex-shrink: 0;
  border: 1.5px solid var(--ink);
  border-radius: 0.6rem;
  background: var(--lime);
  color: var(--ink);
}

.kpi-icon-warn {
  background: #ffe0da;
}

.kpi-icon-violet {
  background: var(--violet-soft);
}

.kpi-note {
  margin-top: 0.15rem;
  font-size: 0.66rem;
  line-height: 1.35;
  color: var(--muted);
}

.tabs-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.tab-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.5rem 0.85rem;
  border: 2px solid var(--ink);
  border-radius: 999px;
  background: #fff;
  color: var(--ink);
  font-size: 0.82rem;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.12s ease, box-shadow 0.12s ease, background 0.15s ease;
}

.tab-pill small {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.3rem;
  padding: 0.04rem 0.32rem;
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

.chart {
  display: flex;
  align-items: stretch;
  gap: 0.5rem;
  height: 14rem;
}

.chart-col {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  min-width: 0;
}

.chart-val {
  font-size: 0.6rem;
  font-weight: 700;
  color: var(--muted);
  white-space: nowrap;
}

.chart-track {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  width: 100%;
  flex: 1;
  min-height: 3rem;
  margin-top: 0.3rem;
  border-bottom: 2px solid var(--ink);
}

.chart-bar {
  width: 58%;
  max-width: 2.7rem;
  min-height: 4px;
  border: 2px solid var(--ink);
  border-bottom: 0;
  border-radius: 0.45rem 0.45rem 0 0;
  background: linear-gradient(180deg, #6a5be0, #4f3fd0);
  transition: height 0.3s ease;
}

.chart-bar.is-today {
  background: linear-gradient(180deg, #d9fb85, var(--lime));
}

.chart-date {
  margin-top: 0.35rem;
  font-size: 0.62rem;
  font-weight: 700;
  color: var(--ink);
}

.chart-orders {
  font-size: 0.58rem;
  color: var(--muted);
}

.rank {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  flex-shrink: 0;
  border: 1.5px solid var(--ink);
  border-radius: 0.5rem;
  background: var(--lime-soft);
  font-size: 0.66rem;
  font-weight: 800;
}

.emoji-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--ink);
  border-radius: 0.7rem;
  background: var(--lav);
}

.machine-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.5rem 0.8rem;
  border: 2px solid var(--ink);
  border-radius: 999px;
  background: #fff;
  color: var(--ink);
  font-size: 0.78rem;
  cursor: pointer;
  transition: transform 0.12s ease, box-shadow 0.12s ease, background 0.15s ease;
}

.machine-pill:hover {
  transform: translate(-1px, -1px);
  box-shadow: 2px 2px 0 0 var(--ink);
}

.machine-pill.is-active {
  background: var(--night);
  color: #fff;
  box-shadow: 2px 2px 0 0 var(--ink);
}

.machine-pill.is-active .opacity-65 {
  color: #d8d0f4;
}

.shelf-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.7rem 1rem;
  background: var(--violet-soft);
  border-bottom: 2px dashed rgba(26, 19, 51, 0.2);
}

.inv-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 0.9rem;
  padding: 0.8rem 1rem;
}

.inv-row.is-low {
  background: #fffbef;
}

.quote {
  padding: 0.65rem 0.8rem;
  border-left: 4px solid var(--violet);
  border-radius: 0.35rem 0.7rem 0.7rem 0.35rem;
  background: var(--lav);
  font-size: 0.82rem;
  line-height: 1.65;
  color: var(--ink);
}

.feedback-card {
  border-left-width: 8px;
}

.feedback-card.fb-open {
  border-left-color: var(--coral);
}

.feedback-card.fb-resolved {
  border-left-color: #2f9e6e;
}
</style>
