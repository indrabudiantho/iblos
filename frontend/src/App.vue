<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useAuthStore } from './stores/auth.store';
import DynamicSidebar from './components/DynamicSidebar.vue';

const auth = useAuthStore();
const router = useRouter();

function handleLogout(): void {
  auth.logout();
  void router.push({ name: 'login' });
}
</script>

<template>
  <div v-if="auth.isAuthenticated" class="flex min-h-screen bg-slate-50">
    <aside class="flex w-64 flex-col bg-slate-900 text-slate-100">
      <div class="border-b border-slate-800 px-5 py-4">
        <h1 class="text-lg font-bold tracking-tight text-white">IBLOS</h1>
        <p class="text-xs text-slate-400">Pre-Departure Loan Originating System</p>
      </div>

      <nav class="flex-1 overflow-y-auto px-3 py-4">
        <DynamicSidebar :nodes="auth.menus" />
      </nav>

      <div class="border-t border-slate-800 p-4 text-xs">
        <p class="font-medium text-white">{{ auth.profile?.user.fullName }}</p>
        <p class="truncate text-slate-400">{{ auth.profile?.user.email }}</p>
        <button
          type="button"
          class="mt-3 w-full rounded-md bg-slate-800 px-3 py-1.5 text-center font-medium text-slate-200 hover:bg-slate-700"
          @click="handleLogout"
        >
          Sign Out
        </button>
      </div>
    </aside>

    <main class="flex-1 overflow-y-auto p-6">
      <RouterView />
    </main>
  </div>

  <RouterView v-else />
</template>
