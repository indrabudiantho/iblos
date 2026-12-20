<script setup lang="ts">
import { onMounted, ref } from 'vue';
import type { ApprovalRequestDto } from '@iblos/shared';
import { apiFetch } from '../../lib/api';
import { formatWibTimestamp } from '../../lib/formatters';
import { useAuthStore } from '../../stores/auth.store';
import JsonDiffViewer from '../../components/JsonDiffViewer.vue';

interface ApprovalRequestItem extends ApprovalRequestDto {
  maker?: { id: string; fullName: string; email: string };
  checker?: { id: string; fullName: string; email: string } | null;
}

const auth = useAuthStore();
const requests = ref<ApprovalRequestItem[]>([]);
const loading = ref(false);
const errorMessage = ref<string | null>(null);

async function loadInbox(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const res = await apiFetch<{ requests: ApprovalRequestItem[] }>('/api/approvals');
    requests.value = res.requests;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load approval inbox';
  } finally {
    loading.value = false;
  }
}

async function handleDecision(id: string, action: 'approve' | 'reject'): Promise<void> {
  errorMessage.value = null;
  try {
    await apiFetch(`/api/approvals/${id}/${action}`, {
      method: 'POST',
      body: JSON.stringify({ remarks: `${action.toUpperCase()} via Back-Office Inbox` }),
    });
    await loadInbox();
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : `Failed to ${action} request`;
  }
}

onMounted(() => {
  void loadInbox();
});
</script>

<template>
  <div class="space-y-6">
    <header>
      <h2 class="text-2xl font-bold text-slate-900">Maker-Checker Approval Inbox</h2>
      <p class="text-sm text-slate-500">
        Four-eyes governance queue for staged RBAC and Menu mutations. Makers cannot approve their own requests.
      </p>
    </header>

    <p v-if="errorMessage" class="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ errorMessage }}</p>

    <div v-if="loading" class="text-sm text-slate-500">Loading approval requests...</div>
    <div v-else-if="requests.length === 0" class="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
      No approval requests found.
    </div>

    <div v-else class="space-y-4">
      <article
        v-for="req in requests"
        :key="req.id"
        class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="rounded bg-indigo-50 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700">
              {{ req.entityType }} · {{ req.actionType }}
            </span>
            <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              {{ req.status }}
            </span>
          </div>
          <span class="text-xs text-slate-500">
            Submitted: {{ formatWibTimestamp(req.submittedAt) }}
          </span>
        </div>

        <p class="mt-2 text-xs text-slate-600">
          Maker: <strong>{{ req.maker?.fullName ?? req.makerId }}</strong>
          <span v-if="req.checker"> · Checker: <strong>{{ req.checker.fullName }}</strong></span>
        </p>

        <JsonDiffViewer
          :before="req.beforeSnapshot"
          :proposed="req.proposedPayload"
        />

        <div
          v-if="req.status === 'PENDING' && auth.hasPermission('rbac_approval:review') && req.makerId !== auth.profile?.user.id"
          class="mt-4 flex gap-2"
        >
          <button
            type="button"
            class="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            @click="handleDecision(req.id, 'approve')"
          >
            Approve
          </button>
          <button
            type="button"
            class="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
            @click="handleDecision(req.id, 'reject')"
          >
            Reject
          </button>
        </div>
      </article>
    </div>
  </div>
</template>
