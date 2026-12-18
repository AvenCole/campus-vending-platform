<script setup lang="ts">
import AppNav from "./components/AppNav.vue";
import { message, messageType } from "./stores/state";
</script>

<template>
  <div class="min-h-dvh">
    <a class="skip-link" href="#main-content">跳到主要内容</a>
    <AppNav />
    <div class="app-main">
      <main
        id="main-content"
        tabindex="-1"
        class="mx-auto w-full max-w-[1260px] px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-9"
      >
        <RouterView v-slot="{ Component }">
          <Transition name="page" mode="out-in">
            <component :is="Component" />
          </Transition>
        </RouterView>      </main>
    </div>
    <div v-if="message" class="toast-wrap" role="status" aria-live="polite">
      <div class="toast-card" :class="messageType === 'error' ? 'toast-error' : 'toast-ok'">
        {{ message }}
      </div>
    </div>
  </div>
</template>
