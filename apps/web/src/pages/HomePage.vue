<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import {
  ArrowRight,
  ChevronRight,
  LayoutDashboard,
  Search,
  Store,
} from "@lucide/vue";
import { api } from "../services/api";
import { stats, yuan } from "../stores/state";
import type { Building, MachineDetail, MachineItem, SearchResult } from "../types";

const buildings = ref<Building[]>([]);
const loadingBuildings = ref(true);
const loadError = ref("");

const searchQuery = ref("");
const searchResults = ref<SearchResult[]>([]);
const searching = ref(false);
const searched = ref(false);
const searchError = ref("");
let searchTimer: number | undefined;

const heroDetail = ref<MachineDetail | null>(null);

const fallbackHeroItems: MachineItem[] = [
  {
    productId: 5,
    name: "伊利纯牛奶",
    category: "饮料",
    spec: "250ml",
    emoji: "🥛",
    description: "宿舍常备，睡前来一盒",
    priceCents: 350,
    effectivePriceCents: 350,
    discountPriceCents: null,
    discountLabel: null,
    quantity: 5,
    lowThreshold: 5,
    stockState: "low",
    updatedAt: null,
  },
  {
    productId: 12,
    name: "汤达人日式豚骨拉面",
    category: "速食",
    spec: "125g",
    emoji: "🍥",
    description: "浓郁豚骨汤底",
    priceCents: 700,
    effectivePriceCents: 500,
    discountPriceCents: 500,
    discountLabel: "临期特价",
    quantity: 4,
    lowThreshold: 5,
    stockState: "low",
    updatedAt: null,
  },
  {
    productId: 1,
    name: "农夫山泉 饮用天然水",
    category: "饮料",
    spec: "550ml",
    emoji: "💧",
    description: "常温饮用水",
    priceCents: 200,
    effectivePriceCents: 200,
    discountPriceCents: null,
    discountLabel: null,
    quantity: 30,
    lowThreshold: 5,
    stockState: "ok",
    updatedAt: null,
  },
];

const heroItems = computed<MachineItem[]>(() => {
  if (!heroDetail.value) return fallbackHeroItems;
  const wanted = [5, 12, 1];
  const found = wanted
    .map((id) => heroDetail.value?.items.find((item) => item.productId === id))
    .filter((item): item is MachineItem => Boolean(item));
  return found.length ? found : fallbackHeroItems;
});

const quickSearches = ["牛奶", "气泡水", "泡面", "抽纸", "暖宝宝"];

const steps = ["看库存，选柜机", "下单，拿取货码", "到柜输码，取走"];

async function loadBuildings() {
  loadingBuildings.value = true;
  loadError.value = "";
  try {
    const data = await api.get<{ buildings: Building[] }>("/api/buildings");
    buildings.value = data.buildings;
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : "楼栋加载失败";
  } finally {
    loadingBuildings.value = false;
  }
}

async function loadHeroMachine() {
  try {
    heroDetail.value = await api.get<MachineDetail>("/api/machines/2");
  } catch {
    heroDetail.value = null;
  }
}

async function runSearch(keyword?: string) {
  if (typeof keyword === "string") searchQuery.value = keyword;
  const query = searchQuery.value.trim();
  searchError.value = "";
  if (!query) {
    searched.value = false;
    searchResults.value = [];
    return;
  }
  searching.value = true;
  try {
    const data = await api.get<{ query: string; results: SearchResult[] }>(
      `/api/search?q=${encodeURIComponent(query)}`,
    );
    searchResults.value = data.results;
    searched.value = true;
  } catch (error) {
    searchError.value = error instanceof Error ? error.message : "搜索失败，请稍后再试";
    searchResults.value = [];
    searched.value = true;
  } finally {
    searching.value = false;
  }
}

function onQueryInput() {
  if (!searchQuery.value.trim()) {
    searched.value = false;
    searchResults.value = [];
    return;
  }
  if (searchTimer) window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => void runSearch(), 320);
}

function clearSearch() {
  searchQuery.value = "";
  searched.value = false;
  searchResults.value = [];
  searchError.value = "";
}

onMounted(() => {
  void loadBuildings();
  void loadHeroMachine();
});

onBeforeUnmount(() => {
  if (searchTimer) window.clearTimeout(searchTimer);
});
</script>

<template>
  <div>
    <!-- ============ HERO ============ -->
    <section class="hero-grid">
      <div class="hero-copy">
        <span class="chip chip-lime">24 小时宿舍无人售货机</span>

        <h1 class="display mt-5 text-[2.7rem] sm:text-6xl xl:text-[4.15rem]">
          下楼前，<br />
          先看一眼柜里<br />
          <span class="hl-marker">还剩什么</span>。
        </h1>

        <form class="search-row" role="search" @submit.prevent="runSearch()">
          <label class="search-box">
            <Search :size="19" class="shrink-0 text-[var(--violet)]" aria-hidden="true" />
            <span class="sr-only">搜索商品</span>
            <input
              v-model="searchQuery"
              type="search"
              class="search-input"
              placeholder="想喝什么？输入商品名，如「牛奶」「气泡水」"
              autocomplete="off"
              @input="onQueryInput"
            />
            <button v-if="searchQuery" type="button" class="search-clear" @click="clearSearch">清除</button>
          </label>
          <button class="btn btn-violet btn-lg" type="submit" :disabled="searching">
            {{ searching ? "查找中…" : "找商品" }}
          </button>
        </form>

        <div class="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted)]">
          <span class="mr-1 font-semibold">试试：</span>
          <button
            v-for="word in quickSearches"
            :key="word"
            type="button"
            class="quick-chip"
            @click="runSearch(word)"
          >
            {{ word }}
          </button>
        </div>

        <!-- 搜索结果 -->
        <div v-if="searched || searching" class="card mt-4 overflow-hidden">
          <div class="flex items-center justify-between gap-2 border-b-2 border-dashed border-[var(--ink)]/20 px-4 py-2.5">
            <p class="text-xs font-bold">
              <span class="font-num text-[var(--violet)]">“{{ searchQuery }}”</span>
              <span class="text-[var(--muted)]">的搜索结果</span>
            </p>
            <button type="button" class="text-xs font-bold text-[var(--muted)] hover:text-[var(--ink)]" @click="clearSearch">
              收起
            </button>
          </div>
          <p v-if="searching" class="px-4 py-4 text-sm text-[var(--muted)]">正在翻柜子…</p>
          <p v-else-if="searchError" class="px-4 py-4 text-sm font-semibold text-[var(--violet)]">{{ searchError }}</p>
          <p v-else-if="searchResults.length === 0" class="px-4 py-4 text-sm text-[var(--muted)]">
            柜子里暂时没找到「{{ searchQuery }}」，换个词试试，或者去楼栋里翻翻。
          </p>
          <ul v-else class="divide-y-2 divide-dashed divide-[var(--ink)]/15">
            <li v-for="item in searchResults" :key="item.product.id" class="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
              <div class="flex min-w-0 flex-1 items-center gap-3">
                <span class="emoji-box size-11 shrink-0 text-2xl">{{ item.product.emoji }}</span>
                <div class="min-w-0">
                  <p class="truncate text-sm font-extrabold">{{ item.product.name }}</p>
                  <p class="text-xs text-[var(--muted)]">
                    {{ item.product.category }} · {{ item.product.spec }} ·
                    <span class="font-num font-bold text-[var(--ink)]">{{ yuan(item.product.priceCents) }}</span>
                  </p>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <template v-if="item.machines.length">
                  <RouterLink
                    v-for="m in item.machines"
                    :key="m.machineId"
                    :to="`/machines/${m.machineId}`"
                    class="chip chip-soft hover:bg-[var(--lime)]"
                  >
                    {{ m.buildingName }} · {{ m.machineName }} · 余 {{ m.quantity }}
                  </RouterLink>
                </template>
                <span v-else class="chip chip-muted">当前各柜均无货</span>
              </div>
            </li>
          </ul>
        </div>

        <div class="mt-6 flex flex-wrap gap-3">
          <a href="#buildings" class="btn btn-lime btn-lg">
            看本楼柜机
            <ChevronRight :size="17" class="rotate-90" aria-hidden="true" />
          </a>
          <RouterLink to="/terminal" class="btn btn-paper btn-lg">
            去取货台
            <ArrowRight :size="17" aria-hidden="true" />
          </RouterLink>
        </div>
      </div>

      <!-- 右侧：深夜柜机卡片 -->
      <aside class="hero-panel panel-dark" aria-label="柜机实时示例">
        <div class="hero-glow" aria-hidden="true"></div>
        <div class="relative z-[1] flex items-center justify-between gap-2">
          <div>
            <RouterLink to="/machines/2" class="block text-xl font-extrabold text-white hover:text-[var(--lime)]">
              2号楼大厅柜
            </RouterLink>
            <p class="mt-0.5 flex items-center gap-1 text-xs text-[#b7a9e5]">
              <Store :size="13" aria-hidden="true" />
              2号宿舍楼 · 一层门厅
            </p>
          </div>
          <span class="chip chip-lime"><span class="live-dot !bg-[var(--ink)] !shadow-none"></span>营业中</span>
        </div>

        <div class="relative z-[1] mt-5 space-y-2.5">
          <div v-for="item in heroItems" :key="item.productId" class="hero-item">
            <span class="hero-emoji">{{ item.emoji }}</span>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <p class="truncate text-sm font-bold text-white">{{ item.name }}</p>
                <span v-if="item.discountLabel" class="chip chip-coral !border-[#ff7a59] !py-0 !text-[10px]">
                  {{ item.discountLabel }}
                </span>
              </div>
              <p class="truncate text-[11px] text-[#a99dce]">{{ item.spec }} · 柜内余 {{ item.quantity }} 件</p>
            </div>
            <div class="text-right">
              <p class="font-num text-sm font-extrabold text-[var(--lime)]">{{ yuan(item.effectivePriceCents) }}</p>
              <p v-if="item.discountPriceCents !== null" class="font-num text-[10px] text-[#8f83b8] line-through">
                {{ yuan(item.priceCents) }}
              </p>
            </div>
          </div>
        </div>

        <div class="relative z-[1] mt-5 border-t-2 border-dashed border-white/20 pt-4">
          <p class="text-xs font-semibold text-[#c9bfee]">下单后到这里输取货码</p>
          <div class="mt-2.5 grid grid-cols-6 gap-1.5" aria-hidden="true">
            <span v-for="d in ['4', '8', '2', '6', '1', '5']" :key="d" class="code-box">{{ d }}</span>
          </div>
          <RouterLink to="/machines/2" class="hero-link">
            看这台柜子的全部商品
            <ArrowRight :size="14" aria-hidden="true" />
          </RouterLink>
        </div>
      </aside>
    </section>

    <!-- ============ 数据条 ============ -->
    <section class="stats-strip hard-sm mt-8 grid grid-cols-2 sm:grid-cols-4" aria-label="平台数据">
      <div class="stat-cell">
        <span class="stat-num">{{ String(stats?.buildings ?? 3).padStart(2, "0") }}</span>
        <span class="stat-label">栋宿舍楼</span>
      </div>
      <div class="stat-cell">
        <span class="stat-num">{{ String(stats?.onlineMachines ?? 4).padStart(2, "0") }}<small>/{{ String(stats?.machines ?? 4).padStart(2, "0") }}</small></span>
        <span class="stat-label">台柜机在线</span>
      </div>
      <div class="stat-cell">
        <span class="stat-num">{{ String(stats?.products ?? 20).padStart(2, "0") }}</span>
        <span class="stat-label">种在售商品</span>
      </div>
      <div class="stat-cell">
        <span class="stat-num">{{ String(stats?.todayOrders ?? 0).padStart(2, "0") }}</span>
        <span class="stat-label">今日已支付订单</span>
      </div>
    </section>

    <!-- ============ 楼栋与柜机 ============ -->
    <section id="buildings" class="mt-12 scroll-mt-20">
      <h2 class="display mb-4 text-2xl sm:text-3xl">今晚去哪台柜子</h2>

      <p v-if="loadingBuildings" class="card px-4 py-6 text-sm text-[var(--muted)]">正在查看楼栋里的柜机…</p>
      <div v-else-if="loadError" class="card flex flex-wrap items-center justify-between gap-3 px-4 py-4 text-sm">
        <span class="font-semibold">{{ loadError }}</span>
        <button type="button" class="btn btn-paper btn-sm" @click="loadBuildings">重试</button>
      </div>
      <div v-else class="space-y-4">
        <article v-for="b in buildings" :key="b.id" class="building-row card lift overflow-hidden">
          <div class="building-side">
            <p class="building-big">{{ b.name.replace("宿舍楼", "") }}<small>宿舍楼</small></p>
            <span class="chip chip-lime mt-2 !text-[10px]">{{ b.area }}</span>
          </div>
          <div class="min-w-0 flex-1 p-3 sm:p-4">
            <div class="grid gap-2.5">
              <RouterLink
                v-for="m in b.machines"
                :key="m.id"
                :to="`/machines/${m.id}`"
                class="machine-link"
              >
                <span class="machine-icon" aria-hidden="true">
                  <Store :size="19" :stroke-width="2.4" />
                </span>
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <p class="text-[0.95rem] font-extrabold">{{ m.name }}</p>
                    <span class="chip" :class="m.status === 'online' ? 'chip-ok' : 'chip-warn'">
                      {{ m.status === "online" ? "营业中" : "维护中" }}
                    </span>
                    <span v-if="m.hasDiscount" class="chip chip-coral !text-[10px]">有临期特价</span>
                  </div>
                  <p class="mt-0.5 truncate text-xs text-[var(--muted)]">
                    {{ m.location }} · 在售 {{ m.inStockSkuCount }} 种 · 柜内余 {{ m.totalUnits }} 件
                  </p>
                  <div class="mt-1.5 flex flex-wrap gap-1">
                    <span v-for="c in m.categories" :key="c" class="chip chip-soft !border-[var(--ink)]/20 !px-2 !py-0.5 !text-[10px]">
                      {{ c }}
                    </span>
                  </div>
                </div>
                <span class="machine-arrow">
                  看库存
                  <ChevronRight :size="15" aria-hidden="true" />
                </span>
              </RouterLink>
            </div>
          </div>
        </article>
      </div>
    </section>

    <!-- ============ 三步 ============ -->
    <section class="panel-dark mt-12 overflow-hidden p-6 sm:p-8">
      <h2 class="display text-2xl text-white sm:text-3xl">从查库存到取走，三步</h2>
      <ol class="steps-grid mt-6">
        <li v-for="(step, index) in steps" :key="step" class="step-item flex items-center gap-3">
          <span class="font-num text-2xl font-black text-[var(--lime)]">0{{ index + 1 }}</span>
          <span class="text-sm font-bold text-white sm:text-base">{{ step }}</span>
        </li>
      </ol>
    </section>

    <!-- ============ 运营入口 ============ -->
    <section class="card mt-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div class="flex items-center gap-3.5">
        <span class="machine-icon !size-11 !rounded-xl !bg-[var(--violet)] !text-white">
          <LayoutDashboard :size="20" aria-hidden="true" />
        </span>
        <h3 class="text-lg font-extrabold">补货，不再靠巡楼</h3>
      </div>
      <RouterLink to="/operator" class="btn btn-ink shrink-0 self-start sm:self-center">
        打开运营台
        <ArrowRight :size="16" aria-hidden="true" />
      </RouterLink>
    </section>
  </div>
</template>

<style scoped>
.hero-grid {
  display: grid;
  gap: 1.5rem;
  align-items: start;
}

@media (min-width: 1024px) {
  .hero-grid {
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
    gap: 2rem;
    padding-top: 0.6rem;
  }
}

.hero-copy {
  padding-top: 0.15rem;
}

.search-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  margin-top: 2rem;
  max-width: 38rem;
}

.search-box {
  display: flex;
  flex: 1 1 15rem;
  align-items: center;
  gap: 0.55rem;
  height: 3.05rem;
  padding: 0 0.9rem;
  background: #fff;
  border: 2px solid var(--ink);
  border-radius: 0.9rem;
  box-shadow: 3px 3px 0 0 var(--ink);
  transition: box-shadow 0.15s ease;
}

.search-box:focus-within {
  box-shadow: 0 0 0 3px var(--lime), 3px 3px 0 0 var(--ink);
}

.search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: none;
  background: transparent;
  font-size: 0.92rem;
  color: var(--ink);
}

.search-input::placeholder {
  color: color-mix(in oklab, var(--muted) 72%, transparent);
}

.search-input::-webkit-search-cancel-button {
  display: none;
}

.search-clear {
  padding: 0.2rem 0.4rem;
  border: 0;
  background: transparent;
  font-size: 0.7rem;
  font-weight: 700;
  color: var(--muted);
  cursor: pointer;
}

.search-clear:hover {
  color: var(--violet);
}

.quick-chip {
  padding: 0.22rem 0.62rem;
  border: 1.5px dashed color-mix(in oklab, var(--ink) 35%, transparent);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.7);
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--ink);
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.quick-chip:hover {
  background: var(--lime);
  border-color: var(--ink);
}

.emoji-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--ink);
  border-radius: 0.7rem;
  background: var(--lav);
}

.hero-panel {
  position: relative;
  overflow: hidden;
  padding: 1.35rem 1.3rem 1.25rem;
}

@media (min-width: 1024px) {
  .hero-panel {
    padding: 1.5rem 1.4rem 1.3rem;
    transform: rotate(0.6deg);
  }
}

.hero-glow {
  position: absolute;
  inset: auto -3rem -4rem auto;
  width: 15rem;
  height: 15rem;
  border-radius: 999px;
  background: radial-gradient(circle, rgba(201, 242, 95, 0.3), transparent 68%);
  pointer-events: none;
}

.hero-sticker {
  position: absolute;
  top: 1rem;
  right: -2.4rem;
  width: 8.4rem;
  padding: 0.2rem 0;
  transform: rotate(35deg);
  background: var(--lime);
  color: var(--ink);
  border-top: 2px solid var(--ink);
  border-bottom: 2px solid var(--ink);
  text-align: center;
  font-size: 0.78rem;
  font-weight: 800;
  letter-spacing: 0.14em;
}

.hero-item {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.55rem 0.6rem;
  border: 1.5px solid rgba(255, 255, 255, 0.14);
  border-radius: 0.8rem;
  background: rgba(255, 255, 255, 0.055);
}

.hero-emoji {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.3rem;
  height: 2.3rem;
  flex-shrink: 0;
  border-radius: 0.65rem;
  background: rgba(255, 255, 255, 0.1);
  font-size: 1.3rem;
}

.code-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 2.1rem;
  border: 1.5px solid var(--lime);
  border-radius: 0.5rem;
  background: rgba(201, 242, 95, 0.12);
  color: var(--lime);
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
  font-size: 1rem;
  font-weight: 800;
}

.hero-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  margin-top: 0.85rem;
  font-size: 0.76rem;
  font-weight: 700;
  color: var(--lime);
  text-decoration: none;
}

.hero-link:hover {
  text-decoration: underline;
}

.stats-strip {
  overflow: hidden;
  border-radius: 1rem;
  background: #fff;
}

.stat-cell {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  padding: 0.95rem 1.05rem;
}

.stat-cell + .stat-cell {
  border-left: 2px dashed rgba(26, 19, 51, 0.18);
}

@media (max-width: 639px) {
  .stat-cell:nth-child(3) {
    border-left: 0;
  }
  .stat-cell:nth-child(n + 3) {
    border-top: 2px dashed rgba(26, 19, 51, 0.18);
  }
}

.stat-num {
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
  font-size: 1.65rem;
  font-weight: 900;
  line-height: 1.1;
  color: var(--ink);
}

.stat-num small {
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--muted);
}

.stat-label {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--muted);
}

.building-row {
  display: flex;
  align-items: stretch;
}

.building-side {
  display: flex;
  flex-direction: column;
  justify-content: center;
  flex-shrink: 0;
  width: 6.4rem;
  padding: 1rem 0.75rem;
  background: var(--night);
  color: #fff;
  border-right: 2px solid var(--ink);
}

@media (min-width: 640px) {
  .building-side {
    width: 9.2rem;
    padding: 1.1rem 1rem;
  }
}

.building-big {
  margin-top: 0.1rem;
  font-size: 1.3rem;
  font-weight: 900;
  line-height: 1.15;
  letter-spacing: -0.02em;
}

.building-big small {
  display: block;
  margin-top: 0.08rem;
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: #b7a9e5;
}

.machine-link {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.8rem 0.85rem;
  border: 2px solid rgba(26, 19, 51, 0.16);
  border-radius: 0.9rem;
  background: #fff;
  color: var(--ink);
  text-decoration: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease, background 0.15s ease;
}

.machine-link:hover {
  border-color: var(--ink);
  background: #fffdf3;
  box-shadow: 3px 3px 0 0 var(--ink);
  transform: translate(-1px, -1px);
}

.machine-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.55rem;
  height: 2.55rem;
  flex-shrink: 0;
  border: 2px solid var(--ink);
  border-radius: 0.75rem;
  background: var(--lime);
  color: var(--ink);
}

.machine-arrow {
  display: none;
  align-items: center;
  gap: 0.15rem;
  flex-shrink: 0;
  font-size: 0.74rem;
  font-weight: 800;
  color: var(--violet);
}

@media (min-width: 640px) {
  .machine-arrow {
    display: inline-flex;
  }
}

.steps-grid {
  display: grid;
  gap: 1rem;
}

@media (min-width: 768px) {
  .steps-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.4rem;
  }
}

.step-item {
  position: relative;
  padding: 1rem 1rem 0.9rem;
  border: 1.5px solid rgba(255, 255, 255, 0.16);
  border-radius: 0.95rem;
  background: rgba(255, 255, 255, 0.045);
}

.step-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.4rem;
  height: 2.4rem;
  border-radius: 0.7rem;
  background: rgba(201, 242, 95, 0.14);
  color: var(--lime);
}
</style>
