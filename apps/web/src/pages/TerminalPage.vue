<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Delete,
  KeyRound,
  RotateCcw,
  ScanLine,
} from "@lucide/vue";
import { api } from "../services/api";
import { formatTime, yuan } from "../stores/state";
import type { MachineSummary, Order } from "../types";

const route = useRoute();

const machines = ref<MachineSummary[]>([]);
const selectedMachineId = ref<number>(2);
const code = ref("");
const error = ref("");
const busy = ref(false);
const result = ref<{ message: string; order: Order } | null>(null);
const hiddenInput = ref<HTMLInputElement | null>(null);

const selectedMachine = computed(
  () => machines.value.find((m) => m.id === selectedMachineId.value) || machines.value[0] || null,
);

const digits = computed(() => {
  const chars = code.value.split("");
  return Array.from({ length: 6 }, (_, i) => chars[i] || "");
});

function focusInput() {
  void nextTick(() => hiddenInput.value?.focus());
}

function appendDigit(digit: string) {
  if (result.value || code.value.length >= 6) return;
  code.value += digit;
  error.value = "";
  focusInput();
}

function backspace() {
  if (result.value) return;
  code.value = code.value.slice(0, -1);
  error.value = "";
  focusInput();
}

function clearCode() {
  if (result.value) return;
  code.value = "";
  error.value = "";
  focusInput();
}

function onInput(event: Event) {
  const target = event.target as HTMLInputElement;
  const clean = target.value.replace(/\D/g, "").slice(0, 6);
  code.value = clean;
  target.value = clean;
  error.value = "";
}

async function submitPickup() {
  if (busy.value || result.value) return;
  if (!selectedMachine.value) {
    error.value = "请先选择要取货的柜机";
    return;
  }
  if (!/^\d{6}$/.test(code.value)) {
    error.value = "请输入完整的 6 位取货码";
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    const data = await api.post<{ message: string; order: Order }>("/api/terminal/pickup", {
      machineId: selectedMachine.value.id,
      code: code.value,
    });
    result.value = data;
  } catch (err) {
    error.value = err instanceof Error ? err.message : "取货失败，请稍后再试";
  } finally {
    busy.value = false;
  }
}

async function resetTerminal() {
  result.value = null;
  code.value = "";
  error.value = "";
  focusInput();
}

async function loadMachines() {
  try {
    const data = await api.get<{ machines: MachineSummary[] }>("/api/machines");
    machines.value = data.machines;
    const queryMachine = Number(route.query.machine);
    if (Number.isInteger(queryMachine) && machines.value.some((m) => m.id === queryMachine)) {
      selectedMachineId.value = queryMachine;
    } else if (machines.value.length && !machines.value.some((m) => m.id === selectedMachineId.value)) {
      selectedMachineId.value = machines.value[0].id;
    }
    if (typeof route.query.code === "string" && /^\d{1,6}$/.test(route.query.code)) {
      code.value = route.query.code;
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : "柜机列表加载失败";
  }
}

watch(selectedMachineId, () => {
  if (!result.value) {
    error.value = "";
  }
});

onMounted(() => {
  void loadMachines();
});
</script>

<template>
  <div class="mx-auto max-w-[1020px]">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <h1 class="display text-3xl sm:text-4xl">到柜输码，30 秒取走。</h1>
      <RouterLink to="/orders" class="btn btn-paper btn-sm">
        看我的取货码
        <ArrowRight :size="15" aria-hidden="true" />
      </RouterLink>
    </div>

    <!-- 柜机外框 -->
    <section class="kiosk mt-6" aria-label="售货机取货台">
      <div class="kiosk-top">
        <div class="flex items-center gap-2">
          <span class="kiosk-led" aria-hidden="true"></span>
          <span class="text-xs font-bold text-[var(--lime)]">取货台</span>
        </div>
      </div>

      <div class="kiosk-body">
        <!-- 柜机选择 -->
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-[11px] font-bold text-[#b7a9e5]">选择柜机</span>
          <button
            v-for="m in machines"
            :key="m.id"
            type="button"
            class="kiosk-machine"
            :class="{ 'is-active': selectedMachineId === m.id }"
            @click="selectedMachineId = m.id; result = null; error = ''"
          >
            {{ m.name }}
            <span class="opacity-60">· {{ m.buildingName }}</span>
          </button>
        </div>

        <div class="kiosk-screen mt-4">
          <div v-if="selectedMachine" class="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p class="text-xs font-bold text-white">
              {{ selectedMachine.name }}
              <span class="font-normal text-[#a99dce]">· {{ selectedMachine.buildingName }} {{ selectedMachine.location }}</span>
            </p>
            <span class="chip !py-0.5 !text-[10px]" :class="selectedMachine.status === 'online' ? 'chip-lime' : 'chip-warn'">
              {{ selectedMachine.status === "online" ? "营业中" : "维护中 · 可取待取货订单" }}
            </span>
          </div>

          <!-- 成功 -->
          <div v-if="result" class="py-4 text-center sm:py-8">
            <span class="success-ring" aria-hidden="true"><CircleCheck :size="44" :stroke-width="2.2" /></span>
            <h2 class="mt-4 text-2xl font-black text-white">{{ result.order.status === "picked_up" ? "取货成功" : result.message }}</h2>
            <p class="mt-1 text-sm text-[#b7a9e5]">请取走商品（柜门已弹开）。</p>

            <div class="mx-auto mt-5 max-w-md rounded-2xl border border-white/15 bg-white/[0.04] p-4 text-left">
              <p class="flex justify-between text-xs text-[#b7a9e5]">
                <span>{{ result.order.machine?.name }} · {{ result.order.machine?.location }}</span>
                <span class="font-num">{{ result.order.orderNo }}</span>
              </p>
              <div class="my-3 border-t border-dashed border-white/15"></div>
              <p v-for="it in result.order.items" :key="it.productId" class="flex items-center justify-between gap-2 py-1 text-sm text-white">
                <span class="truncate">{{ it.emoji }} {{ it.productName }} × {{ it.quantity }}</span>
                <span class="font-num text-[#c9f25f]">{{ yuan(it.lineTotalCents) }}</span>
              </p>
              <div class="mt-3 border-t border-dashed border-white/15 pt-2 text-xs text-[#b7a9e5]">
                <p class="flex justify-between">
                  <span>出货时间</span>
                  <span class="font-num">{{ formatTime(result.order.pickedUpAt, true) }}</span>
                </p>
                <p class="mt-1 flex justify-between">
                  <span>合计</span>
                  <span class="font-num font-bold text-white">{{ yuan(result.order.totalCents) }}</span>
                </p>
              </div>
            </div>

            <div class="mx-auto mt-5 flex max-w-md flex-col gap-2 sm:flex-row">
              <button type="button" class="btn btn-lime flex-1" @click="resetTerminal">
                <RotateCcw :size="16" aria-hidden="true" />
                再取一单
              </button>
              <RouterLink to="/orders" class="btn flex-1 !border-white/25 !bg-transparent !text-white !shadow-[3px_3px_0_rgba(255,255,255,0.2)]">
                查看我的订单
              </RouterLink>
            </div>
          </div>

          <!-- 输入取货码 -->
          <div v-else>
            <div class="text-center">
              <p class="inline-flex items-center gap-1.5 text-xs font-bold text-[#b7a9e5]">
                <KeyRound :size="14" aria-hidden="true" />
                请输入 6 位取货码
              </p>
            </div>

            <!-- 6 位码盒 + 隐藏输入 -->
            <div class="code-row mt-4" @click="focusInput">
              <input
                ref="hiddenInput"
                class="code-capture"
                :value="code"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                maxlength="6"
                autocomplete="one-time-code"
                aria-label="取货码（6 位数字）"
                @input="onInput"
                @keydown.enter.prevent="submitPickup"
              />
              <span
                v-for="(digit, index) in digits"
                :key="index"
                class="code-slot"
                :class="{
                  'is-filled': digit !== '',
                  'is-current': index === code.length && code.length < 6,
                }"
              >
                {{ digit || "·" }}
              </span>
            </div>

            <!-- 错误提示 -->
            <p v-if="error" class="kiosk-error" role="alert">
              <CircleAlert :size="16" class="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{{ error }}</span>
            </p>

            <!-- 数字键盘 -->
            <div class="keypad mt-5" role="group" aria-label="数字键盘">
              <button
                v-for="key in ['1', '2', '3', '4', '5', '6', '7', '8', '9']"
                :key="key"
                type="button"
                class="key-btn"
                @click="appendDigit(key)"
              >
                {{ key }}
              </button>
              <button type="button" class="key-btn key-fn" @click="clearCode">清空</button>
              <button type="button" class="key-btn" @click="appendDigit('0')">0</button>
              <button type="button" class="key-btn key-fn" aria-label="退格" @click="backspace">
                <Delete :size="20" aria-hidden="true" />
              </button>
            </div>

            <button type="button" class="btn btn-lime btn-lg mt-4 w-full !text-base" :disabled="busy" @click="submitPickup">
              <ScanLine :size="19" aria-hidden="true" />
              {{ busy ? "正在校验取货码…" : "确认取货" }}
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.kiosk {
  overflow: hidden;
  color: #f4f0ff;
  background: var(--night);
  border: 2px solid var(--ink);
  border-radius: 1.5rem;
  box-shadow: 6px 6px 0 0 var(--ink);
}

.kiosk-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.8rem 1.1rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.kiosk-led {
  display: inline-block;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 999px;
  background: var(--lime);
  box-shadow: 0 0 12px rgba(201, 242, 95, 0.8);
}

.kiosk-body {
  padding: 1rem;
}

@media (min-width: 640px) {
  .kiosk-body {
    padding: 1.35rem 1.5rem 1.25rem;
  }
}

.kiosk-machine {
  padding: 0.38rem 0.7rem;
  border: 1.5px solid rgba(255, 255, 255, 0.2);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.05);
  color: #d8d0f4;
  font-size: 0.74rem;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.kiosk-machine:hover {
  border-color: var(--lime);
}

.kiosk-machine.is-active {
  background: var(--lime);
  border-color: var(--lime);
  color: var(--ink);
}

.kiosk-screen {
  position: relative;
  overflow: hidden;
  padding: 1rem;
  border: 1.5px solid rgba(201, 242, 95, 0.28);
  border-radius: 1.15rem;
  background:
    repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.018) 0 1px, transparent 1px 4px),
    radial-gradient(30rem 18rem at 50% 0, rgba(201, 242, 95, 0.12), transparent 65%),
    #0f0b22;
  box-shadow: inset 0 0 40px rgba(0, 0, 0, 0.55);
}

@media (min-width: 640px) {
  .kiosk-screen {
    padding: 1.35rem 1.6rem 1.45rem;
  }
}

.code-row {
  position: relative;
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 0.45rem;
  max-width: 34rem;
  margin-inline: auto;
  cursor: text;
}

.code-slot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 3.3rem;
  border: 2px solid rgba(201, 242, 95, 0.3);
  border-radius: 0.8rem;
  background: rgba(201, 242, 95, 0.05);
  color: rgba(201, 242, 95, 0.35);
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
  font-size: 1.65rem;
  font-weight: 900;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
}

@media (min-width: 640px) {
  .code-slot {
    height: 4rem;
    font-size: 2.1rem;
  }
}

.code-slot.is-current {
  border-color: var(--lime);
  box-shadow: 0 0 0 3px rgba(201, 242, 95, 0.18);
  transform: translateY(-1px);
}

.code-slot.is-filled {
  border-color: var(--lime);
  background: rgba(201, 242, 95, 0.16);
  color: var(--lime);
}

.code-capture {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: text;
}

.kiosk-error {
  display: flex;
  align-items: flex-start;
  gap: 0.45rem;
  max-width: 34rem;
  margin: 0.9rem auto 0;
  padding: 0.55rem 0.75rem;
  border: 1.5px solid var(--coral);
  border-radius: 0.75rem;
  background: rgba(255, 122, 89, 0.14);
  color: #ffd6cc;
  font-size: 0.8rem;
  font-weight: 700;
}

.keypad {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
  max-width: 22rem;
  margin-inline: auto;
}

@media (min-width: 640px) {
  .keypad {
    gap: 0.6rem;
  }
}

.key-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 3.05rem;
  border: 1.5px solid rgba(255, 255, 255, 0.18);
  border-radius: 0.85rem;
  background: rgba(255, 255, 255, 0.055);
  color: #fff;
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
  font-size: 1.35rem;
  font-weight: 800;
  cursor: pointer;
  transition: background 0.12s ease, border-color 0.12s ease, transform 0.08s ease;
}

.key-btn:hover {
  border-color: var(--lime);
  background: rgba(201, 242, 95, 0.12);
}

.key-btn:active {
  transform: translateY(1px);
}

.key-fn {
  font-family: inherit;
  font-size: 0.82rem;
  font-weight: 700;
  color: #cfc6ef;
}

.success-ring {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 5.2rem;
  height: 5.2rem;
  border-radius: 999px;
  background: rgba(201, 242, 95, 0.14);
  border: 2px solid var(--lime);
  color: var(--lime);
  box-shadow: 0 0 0 10px rgba(201, 242, 95, 0.06);
}

.kiosk-foot {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  margin-top: 0.95rem;
  padding-top: 0.85rem;
  border-top: 1px dashed rgba(255, 255, 255, 0.15);
  font-size: 0.7rem;
  line-height: 1.6;
  color: #a99dce;
}
</style>
