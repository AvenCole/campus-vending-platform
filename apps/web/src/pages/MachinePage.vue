<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import {
  Check,
  MessageSquareWarning,
  Plus,
  ScanLine,
  Search,
  X,
} from "@lucide/vue";
import { api } from "../services/api";
import {
  formatClock,
  meta,
  notify,
  updateBalance,
  user,
  yuan,
} from "../stores/state";
import type { MachineDetail, MachineItem, Order } from "../types";

const route = useRoute();
const router = useRouter();

const detail = ref<MachineDetail | null>(null);
const loading = ref(true);
const loadError = ref("");

const activeCategory = ref("全部");
const keyword = ref("");
const cart = ref<Record<number, number>>({});
const submitting = ref(false);
const placedOrder = ref<Order | null>(null);
const remainingBalance = ref<number | null>(null);

const feedbackOpen = ref(false);
const feedbackBusy = ref(false);
const feedbackError = ref("");
const feedbackForm = reactive({ type: "out_of_stock", productId: "", note: "" });

const machineId = computed(() => Number(route.params.id));
const machine = computed(() => detail.value?.machine || null);

const categoryTabs = computed(() => {
  const cats = detail.value?.categories || [];
  return ["全部", ...cats];
});

function countByCategory(cat: string) {
  const items = detail.value?.items || [];
  if (cat === "全部") return items.length;
  return items.filter((item) => item.category === cat).length;
}

const filteredItems = computed(() => {
  const items = detail.value?.items || [];
  const kw = keyword.value.trim().toLowerCase();
  return items.filter((item) => {
    if (activeCategory.value !== "全部" && item.category !== activeCategory.value) return false;
    if (kw) {
      const hay = `${item.name} ${item.spec} ${item.description}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
});

const discountCount = computed(
  () => (detail.value?.items || []).filter((item) => item.discountPriceCents !== null && item.quantity > 0).length,
);

const cartLines = computed(() => {
  const items = detail.value?.items || [];
  return Object.entries(cart.value)
    .map(([pid, qty]) => {
      const item = items.find((it) => it.productId === Number(pid));
      return item && qty > 0 ? { item, qty } : null;
    })
    .filter((line): line is { item: MachineItem; qty: number } => Boolean(line));
});

const totalCents = computed(() =>
  cartLines.value.reduce((sum, line) => sum + line.item.effectivePriceCents * line.qty, 0),
);
const totalQuantity = computed(() => cartLines.value.reduce((sum, line) => sum + line.qty, 0));

function stockLabel(item: MachineItem) {
  if (item.stockState === "out") return "已售罄";
  if (item.stockState === "low") return `仅剩 ${item.quantity} 件`;
  return `余 ${item.quantity} 件`;
}

function stockChip(item: MachineItem) {
  if (item.stockState === "out") return "chip-muted";
  if (item.stockState === "low") return "chip-warn";
  return "chip-ok";
}

function categoryClass(cat: string) {
  return (
    {
      饮料: "emoji-drink",
      零食: "emoji-snack",
      速食: "emoji-meal",
      日用品: "emoji-daily",
    }[cat] || "emoji-drink"
  );
}

async function fetchDetail(silent = false) {
  if (!silent) {
    loading.value = true;
    loadError.value = "";
  }
  try {
    const data = await api.get<MachineDetail>(`/api/machines/${machineId.value}`);
    detail.value = data;
    document.title = `${data.machine.name} · 宿夜柜`;
  } catch (error) {
    if (!silent) loadError.value = error instanceof Error ? error.message : "柜机加载失败";
  } finally {
    if (!silent) loading.value = false;
  }
}

function addToCart(item: MachineItem) {
  if (item.stockState === "out") return;
  const current = cart.value[item.productId] || 0;
  if (current >= item.quantity) {
    notify(`${item.name} 当前只剩 ${item.quantity} 件`, "error");
    return;
  }
  cart.value = { ...cart.value, [item.productId]: current + 1 };
}

function decFromCart(productId: number) {
  const current = cart.value[productId] || 0;
  const next = { ...cart.value };
  if (current <= 1) delete next[productId];
  else next[productId] = current - 1;
  cart.value = next;
}

function removeFromCart(productId: number) {
  const next = { ...cart.value };
  delete next[productId];
  cart.value = next;
}

function goLogin() {
  void router.push({ path: "/login", query: { redirect: route.fullPath } });
}

async function submitOrder() {
  if (!user.value) {
    goLogin();
    return;
  }
  if (!detail.value || cartLines.value.length === 0 || submitting.value) return;
  submitting.value = true;
  try {
    const data = await api.post<{ order: Order; balanceCents: number; notice: string }>("/api/orders", {
      machineId: machineId.value,
      items: cartLines.value.map((line) => ({
        productId: line.item.productId,
        quantity: line.qty,
      })),
    });
    placedOrder.value = data.order;
    remainingBalance.value = data.balanceCents;
    updateBalance(data.balanceCents);
    cart.value = {};
    notify(data.notice || "下单成功，取货码已生成");
    await fetchDetail(true);
  } catch (error) {
    notify(error instanceof Error ? error.message : "下单失败，请稍后再试", "error");
  } finally {
    submitting.value = false;
  }
}

function continueShopping() {
  placedOrder.value = null;
  activeCategory.value = "全部";
  keyword.value = "";
  void fetchDetail(true);
}

function openFeedback(productId?: number) {
  if (!user.value) {
    goLogin();
    return;
  }
  feedbackForm.type = productId ? "out_of_stock" : "other";
  feedbackForm.productId = productId ? String(productId) : "";
  feedbackForm.note = "";
  feedbackError.value = "";
  feedbackOpen.value = true;
}

async function submitFeedback() {
  if (!detail.value) return;
  const note = feedbackForm.note.trim();
  if (note.length < 2) {
    feedbackError.value = "请用至少 2 个字描述遇到的问题";
    return;
  }
  feedbackBusy.value = true;
  feedbackError.value = "";
  try {
    await api.post("/api/feedback", {
      machineId: detail.value.machine.id,
      productId: feedbackForm.productId ? Number(feedbackForm.productId) : null,
      type: feedbackForm.type,
      note,
    });
    feedbackOpen.value = false;
    notify("反馈已提交，运营同学会在运营台看到");
  } catch (error) {
    feedbackError.value = error instanceof Error ? error.message : "提交失败，请稍后再试";
  } finally {
    feedbackBusy.value = false;
  }
}

watch(
  () => route.params.id,
  () => {
    placedOrder.value = null;
    remainingBalance.value = null;
    cart.value = {};
    activeCategory.value = "全部";
    keyword.value = "";
    feedbackOpen.value = false;
    void fetchDetail();
  },
);

onMounted(() => {
  void fetchDetail();
});
</script>

<template>
  <div>
    <div v-if="loading" class="card p-8 text-center text-sm text-[var(--muted)]">
      正在打开柜门，看看里面有什么…
    </div>

    <div v-else-if="loadError || !detail || !machine" class="card p-8 text-center">
      <p class="text-sm font-bold">{{ loadError || "这台柜机不存在" }}</p>
      <div class="mt-4 flex justify-center gap-2">
        <button type="button" class="btn btn-paper btn-sm" @click="fetchDetail()">重试</button>
        <RouterLink to="/" class="btn btn-violet btn-sm">回首页找柜机</RouterLink>
      </div>
    </div>

    <div v-else>
      <nav class="breadcrumb" aria-label="面包屑">
        <RouterLink to="/">首页</RouterLink>
        <span aria-hidden="true">/</span>
        <span>{{ machine.buildingName }}</span>
        <span aria-hidden="true">/</span>
        <span class="text-[var(--ink)]">{{ machine.name }}</span>
      </nav>

      <!-- 柜机头部 -->
      <header class="cabinet-head panel-dark mt-3 overflow-hidden">
        <div class="relative z-[1] min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="display text-3xl text-white sm:text-4xl">{{ machine.name }}</h1>
            <span class="chip" :class="machine.status === 'online' ? 'chip-lime' : 'chip-warn'">
              {{ machine.status === "online" ? "营业中" : "维护中" }}
            </span>
          </div>
        </div>
        <div class="cabinet-stats">
          <div class="cabinet-stat">
            <span class="font-num text-2xl font-black text-white">{{ detail.stats.inStockSkuCount }}</span>
            <span>种在售</span>
          </div>
          <div class="cabinet-stat">
            <span class="font-num text-2xl font-black text-white">{{ detail.stats.totalUnits }}</span>
            <span>件库存</span>
          </div>
          <div class="cabinet-stat">
            <span class="font-num text-2xl font-black text-[var(--lime)]">{{ discountCount }}</span>
            <span>款临期特价</span>
          </div>
        </div>
        <div v-if="machine.status !== 'online'" class="cabinet-warning">
          这台柜机正在补货 / 维护，暂时不能下单；可以先看看库存，恢复后就能买。
        </div>
      </header>

      <div class="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section class="min-w-0">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="tabs-row" role="tablist" aria-label="商品分类">
              <button
                v-for="cat in categoryTabs"
                :key="cat"
                type="button"
                role="tab"
                class="tab-pill"
                :class="{ 'is-active': activeCategory === cat }"
                :aria-selected="activeCategory === cat"
                @click="activeCategory = cat"
              >
                {{ cat }}
                <small class="font-num">{{ countByCategory(cat) }}</small>
              </button>
            </div>
            <button type="button" class="btn btn-paper btn-sm" @click="openFeedback()">
              <MessageSquareWarning :size="15" aria-hidden="true" />
              缺货 / 卡货反馈
            </button>
          </div>

          <div class="mt-3.5 flex flex-wrap items-center gap-3">
            <label class="search-mini">
              <Search :size="15" class="shrink-0 text-[var(--muted)]" aria-hidden="true" />
              <span class="sr-only">在这台柜子里搜索</span>
              <input v-model="keyword" type="search" placeholder="在这台柜子里搜，如「牛奶」「泡面」" />
            </label>
          </div>

          <div class="card mt-4 overflow-hidden">
            <ul v-if="filteredItems.length" class="divide-y-2 divide-dashed divide-[var(--ink)]/15">
              <li
                v-for="item in filteredItems"
                :key="item.productId"
                class="product-row"
                :class="{ 'is-out': item.stockState === 'out' }"
              >
                <span class="product-emoji" :class="categoryClass(item.category)" aria-hidden="true">{{ item.emoji }}</span>
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <h3 class="text-[0.95rem] font-extrabold leading-snug">{{ item.name }}</h3>
                    <span class="chip chip-soft !py-0.5 !text-[10px]">{{ item.category }}</span>
                    <span v-if="item.discountLabel" class="chip chip-coral !py-0.5 !text-[10px]">{{ item.discountLabel }}</span>
                    <span class="chip !py-0.5 !text-[10px]" :class="stockChip(item)">{{ stockLabel(item) }}</span>
                  </div>
                  <p class="mt-0.5 text-xs leading-5 text-[var(--muted)]">
                    {{ item.spec }} · {{ item.description }}
                  </p>
                </div>
                <div class="w-[4.6rem] shrink-0 text-right">
                  <span class="font-num block text-[1.05rem] font-black leading-tight">{{ yuan(item.effectivePriceCents) }}</span>
                  <span v-if="item.discountPriceCents !== null" class="font-num text-[11px] text-[var(--muted)] line-through">
                    {{ yuan(item.priceCents) }}
                  </span>
                </div>
                <div class="flex w-[5.4rem] shrink-0 justify-end">
                  <template v-if="item.stockState !== 'out'">
                    <div v-if="cart[item.productId]" class="stepper" role="group" :aria-label="`${item.name} 数量`">
                      <button type="button" class="step-btn" aria-label="减少一件" @click="decFromCart(item.productId)">−</button>
                      <span class="font-num step-num">{{ cart[item.productId] }}</span>
                      <button type="button" class="step-btn" aria-label="增加一件" @click="addToCart(item)">+</button>
                    </div>
                    <button v-else type="button" class="btn btn-lime btn-sm" @click="addToCart(item)">
                      <Plus :size="14" aria-hidden="true" />
                      加入
                    </button>
                  </template>
                  <span v-else class="out-tag">售罄</span>
                </div>
              </li>
            </ul>
            <div v-else class="px-6 py-10 text-center text-sm text-[var(--muted)]">
              没有符合条件的商品。
              <button type="button" class="font-bold text-[var(--violet)] underline" @click="activeCategory = '全部'; keyword = ''">
                清空筛选
              </button>
            </div>
          </div>
        </section>

        <!-- 右侧取货单 / 成功小票 -->
        <aside class="space-y-4 lg:sticky lg:top-6">
          <div class="card receipt overflow-hidden">
            <!-- 未下单：取货单 -->
            <template v-if="!placedOrder">
              <div class="receipt-head">
                <h2 class="text-lg font-black text-white">我的取货单</h2>
              </div>
              <div class="p-4">
                <div v-if="cartLines.length === 0" class="empty-receipt">
                  <p class="font-bold">还没选东西</p>
                </div>
                <ul v-else class="space-y-2.5">
                  <li v-for="line in cartLines" :key="line.item.productId" class="receipt-line">
                    <span class="font-num w-6 shrink-0 font-bold text-[var(--violet)]">{{ line.qty }}×</span>
                    <span class="min-w-0 flex-1 truncate">{{ line.item.emoji }} {{ line.item.name }}</span>
                    <span class="font-num shrink-0">{{ yuan(line.item.effectivePriceCents * line.qty) }}</span>
                    <button type="button" class="line-x" :aria-label="`移除 ${line.item.name}`" @click="removeFromCart(line.item.productId)">×</button>
                  </li>
                </ul>

                <div class="dashed-line my-3.5"></div>
                <div class="flex items-baseline justify-between">
                  <span class="text-xs font-bold text-[var(--muted)]">共 {{ totalQuantity }} 件 · 合计</span>
                  <span class="font-num text-2xl font-black">{{ yuan(totalCents) }}</span>
                </div>

                <div class="mt-2.5 space-y-1 text-xs leading-5 text-[var(--muted)]">
                  <p v-if="user">
                    账户余额 <span class="font-num font-bold text-[var(--ink)]">{{ yuan(user.balanceCents) }}</span>
                    <template v-if="totalCents > 0">
                      ，支付后余
                      <span class="font-num font-bold" :class="user.balanceCents - totalCents < 0 ? 'text-[#9d1f17]' : 'text-[var(--ink)]'">
                        {{ yuan(Math.max(0, user.balanceCents - totalCents)) }}
                      </span>
                    </template>
                  </p>
                  <p v-else>登录后用账户余额支付。</p>
                  <p v-if="machine.status !== 'online'" class="font-bold text-[#9d1f17]">柜机维护中，恢复营业后才能下单。</p>
                </div>

                <button v-if="!user" type="button" class="btn btn-violet mt-4 w-full" @click="goLogin">
                  登录后下单
                </button>
                <button
                  v-else
                  type="button"
                  class="btn btn-violet mt-4 w-full"
                  :disabled="cartLines.length === 0 || submitting || machine.status !== 'online'"
                  @click="submitOrder"
                >
                  {{ submitting ? "正在锁定库存…" : "提交订单 · 生成取货码" }}
                </button>
              </div>
            </template>

            <!-- 已下单：成功小票 -->
            <template v-else>
              <div class="receipt-head">
                <h2 class="text-lg font-black text-white">取货码已生成</h2>
              </div>
              <div class="p-4 text-center">
                <span class="check-badge" aria-hidden="true"><Check :size="24" :stroke-width="3" /></span>
                <p class="mt-2 text-sm font-extrabold">{{ placedOrder.machine?.name }} · {{ placedOrder.machine?.location }}</p>
                <p class="mt-0.5 text-xs text-[var(--muted)]">
                  请在 <span class="font-num font-bold text-[var(--ink)]">{{ formatClock(placedOrder.expiresAt) }}</span> 前到柜输入取货码
                </p>
                <div class="mt-3.5 grid grid-cols-6 gap-1.5" aria-label="取货码">
                  <span v-for="(digit, index) in placedOrder.pickupCode.split('')" :key="index" class="code-digit">{{ digit }}</span>
                </div>

                <div class="mt-3.5 rounded-xl border-2 border-dashed border-[var(--ink)]/20 bg-white/70 p-3 text-left">
                  <p v-for="it in placedOrder.items" :key="it.productId" class="flex justify-between gap-2 py-0.5 text-xs">
                    <span class="truncate">{{ it.emoji }} {{ it.productName }} × {{ it.quantity }}</span>
                    <span class="font-num shrink-0">{{ yuan(it.lineTotalCents) }}</span>
                  </p>
                  <div class="dashed-line my-2"></div>
                  <p class="flex justify-between text-xs font-bold">
                    <span>实付（账户余额）</span><span class="font-num">{{ yuan(placedOrder.totalCents) }}</span>
                  </p>
                  <p v-if="remainingBalance !== null" class="flex justify-between text-xs text-[var(--muted)]">
                    <span>支付后余额</span><span class="font-num">{{ yuan(remainingBalance) }}</span>
                  </p>
                </div>

                <div class="mt-4 grid gap-2">
                  <RouterLink
                    :to="{ path: '/terminal', query: { machine: machine.id, code: placedOrder.pickupCode } }"
                    class="btn btn-lime w-full"
                  >
                    <ScanLine :size="16" aria-hidden="true" />
                    去取货台取货
                  </RouterLink>
                  <RouterLink to="/orders" class="btn btn-paper w-full">查看我的订单</RouterLink>
                  <button type="button" class="btn btn-ghost w-full" @click="continueShopping">再买一点</button>
                </div>
              </div>
            </template>
          </div>
        </aside>
      </div>

      <!-- 反馈弹窗 -->
      <div v-if="feedbackOpen" class="modal-mask" @click.self="feedbackOpen = false">
        <div class="card w-full max-w-md p-5 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="fb-title">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 id="fb-title" class="text-xl font-black">给运营同学留个话</h2>
            </div>
            <button type="button" class="btn btn-ghost btn-sm !p-1.5" aria-label="关闭" @click="feedbackOpen = false">
              <X :size="18" aria-hidden="true" />
            </button>
          </div>
          <form class="mt-4 space-y-3" @submit.prevent="submitFeedback">
            <label class="block">
              <span class="mb-1 block text-xs font-bold">这是什么问题？</span>
              <select v-model="feedbackForm.type" class="field" required>
                <option v-for="t in meta.feedbackTypes" :key="t.value" :value="t.value">{{ t.label }}</option>
              </select>
            </label>
            <label class="block">
              <span class="mb-1 block text-xs font-bold">涉及哪件商品？（可选）</span>
              <select v-model="feedbackForm.productId" class="field">
                <option value="">不确定 / 整台柜子的问题</option>
                <option v-for="it in detail.items" :key="it.productId" :value="String(it.productId)">
                  {{ it.emoji }} {{ it.name }}
                </option>
              </select>
            </label>
            <label class="block">
              <span class="mb-1 block text-xs font-bold">具体说说</span>
              <textarea
                v-model="feedbackForm.note"
                class="field"
                rows="3"
                maxlength="200"
                placeholder="例如：2号楼三层柜的白桃气泡水空了，麻烦补一下"
                required
              ></textarea>
            </label>
            <p v-if="feedbackError" class="rounded-lg border-2 border-[#b3261e] bg-[#ffe0da] px-3 py-2 text-xs font-bold text-[#9d1f17]">
              {{ feedbackError }}
            </p>
            <div class="flex justify-end gap-2 pt-1">
              <button type="button" class="btn btn-ghost btn-sm" @click="feedbackOpen = false">取消</button>
              <button type="submit" class="btn btn-violet btn-sm" :disabled="feedbackBusy">
                {{ feedbackBusy ? "提交中…" : "提交反馈" }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.breadcrumb {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--muted);
}

.breadcrumb a {
  color: var(--violet);
  text-decoration: none;
}

.breadcrumb a:hover {
  text-decoration: underline;
}

.cabinet-head {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1.1rem;
  padding: 1.35rem 1.35rem 1.25rem;
  overflow: hidden;
}

@media (min-width: 640px) {
  .cabinet-head {
    padding: 1.6rem 1.7rem 1.5rem;
    align-items: center;
  }
}

.cabinet-head::after {
  content: "";
  position: absolute;
  top: -4.5rem;
  right: -3rem;
  width: 15rem;
  height: 15rem;
  border-radius: 999px;
  background: radial-gradient(circle, rgba(201, 242, 95, 0.25), transparent 67%);
  pointer-events: none;
}

.cabinet-stats {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.6rem;
}

.cabinet-stat {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 5.4rem;
  padding: 0.55rem 0.75rem;
  border: 1.5px solid rgba(255, 255, 255, 0.16);
  border-radius: 0.75rem;
  background: rgba(255, 255, 255, 0.05);
  font-size: 0.66rem;
  font-weight: 600;
  color: #b7a9e5;
}

.cabinet-warning {
  position: relative;
  z-index: 1;
  flex-basis: 100%;
  padding: 0.55rem 0.85rem;
  border: 1.5px solid #9a5f00;
  border-radius: 0.7rem;
  background: #fff0c7;
  color: #7a4b00;
  font-size: 0.78rem;
  font-weight: 700;
}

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
  transition: background 0.15s ease, transform 0.12s ease, box-shadow 0.12s ease;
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

.search-mini {
  display: flex;
  flex: 1 1 15rem;
  align-items: center;
  gap: 0.5rem;
  max-width: 25rem;
  height: 2.5rem;
  padding: 0 0.8rem;
  border: 2px solid var(--ink);
  border-radius: 0.75rem;
  background: #fff;
}

.search-mini:focus-within {
  box-shadow: 0 0 0 3px var(--lime);
}

.search-mini input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  font-size: 0.82rem;
  color: var(--ink);
}

.shelf-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  padding: 0.65rem 1rem;
  background: var(--violet-soft);
  border-bottom: 2px dashed rgba(26, 19, 51, 0.22);
}

.product-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.65rem 0.8rem;
  padding: 0.8rem 1rem;
  transition: background 0.15s ease;
}

@media (min-width: 640px) {
  .product-row {
    gap: 0.85rem;
    padding: 0.85rem 1.1rem;
  }
}

.product-row:hover {
  background: #fdfbf5;
}

.product-row.is-out {
  opacity: 0.58;
}

.product-emoji {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  flex-shrink: 0;
  border: 2px solid var(--ink);
  border-radius: 0.85rem;
  font-size: 1.55rem;
}

.emoji-drink {
  background: #d8ebff;
}

.emoji-snack {
  background: #ffeec9;
}

.emoji-meal {
  background: #ffdccf;
}

.emoji-daily {
  background: #dff5e2;
}

.stepper {
  display: inline-flex;
  align-items: center;
  border: 2px solid var(--ink);
  border-radius: 0.7rem;
  background: #fff;
  overflow: hidden;
}

.step-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.85rem;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-size: 1rem;
  font-weight: 800;
  cursor: pointer;
}

.step-btn:hover {
  background: var(--lime);
}

.step-num {
  min-width: 1.25rem;
  text-align: center;
  font-size: 0.82rem;
  font-weight: 800;
}

.out-tag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.32rem 0.55rem;
  border: 1.5px dashed rgba(26, 19, 51, 0.35);
  border-radius: 0.6rem;
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--muted);
}

.receipt {
  background: #fff;
}

.receipt-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.95rem 1rem;
  background: var(--night);
  border-bottom: 2px dashed rgba(255, 255, 255, 0.28);
}

.empty-receipt {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 1.4rem 0.5rem;
  border: 2px dashed rgba(26, 19, 51, 0.22);
  border-radius: 0.85rem;
  font-size: 0.8rem;
  text-align: center;
}

.receipt-line {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.8rem;
  font-weight: 600;
}

.line-x {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.15rem;
  height: 1.15rem;
  flex-shrink: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--muted);
  font-size: 0.95rem;
  line-height: 1;
  cursor: pointer;
}

.line-x:hover {
  background: #ffe0da;
  color: #9d1f17;
}

.check-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  border: 2px solid var(--ink);
  border-radius: 999px;
  background: var(--lime);
  color: var(--ink);
  box-shadow: 3px 3px 0 0 var(--ink);
}

.code-digit {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 2.7rem;
  border: 2px solid var(--ink);
  border-radius: 0.6rem;
  background: var(--lime-soft);
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
  font-size: 1.3rem;
  font-weight: 900;
}

@media (min-width: 1024px) {
  .code-digit {
    height: 2.9rem;
    font-size: 1.45rem;
  }
}
</style>
