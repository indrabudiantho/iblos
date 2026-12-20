<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { PermissionDto } from '@iblos/shared';
import { apiFetch } from '../../lib/api';
import { useAuthStore } from '../../stores/auth.store';

const auth = useAuthStore();
const permissions = ref<PermissionDto[]>([]);
const loading = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);
const submitFeedback = ref<string | null>(null);

// Create permission form
const newCode = ref('');
const newModule = ref('');
const newAction = ref('');
const newDescription = ref('');

// Edit permission form
const editingPermId = ref<string | null>(null);
const editCode = ref('');
const editModule = ref('');
const editAction = ref('');
const editDescription = ref('');
const editRemarks = ref('');

const canManage = computed(() => auth.hasPermission('rbac_role:manage'));

async function loadPermissions(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const res = await apiFetch<{ permissions: PermissionDto[] }>('/api/rbac/permissions');
    permissions.value = res.permissions;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load permissions';
  } finally {
    loading.value = false;
  }
}

function startEdit(perm: PermissionDto): void {
  errorMessage.value = null;
  submitFeedback.value = null;
  editingPermId.value = perm.id;
  editCode.value = perm.code;
  editModule.value = perm.module;
  editAction.value = perm.action;
  editDescription.value = perm.description ?? '';
  editRemarks.value = `Update permission ${perm.code}`;
}

function cancelEdit(): void {
  editingPermId.value = null;
  editCode.value = '';
  editModule.value = '';
  editAction.value = '';
  editDescription.value = '';
  editRemarks.value = '';
}

async function submitEdit(): Promise<void> {
  if (!editingPermId.value) return;
  submitting.value = true;
  errorMessage.value = null;
  submitFeedback.value = null;
  try {
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'RBAC',
        entityType: 'PERMISSION',
        entityId: editingPermId.value,
        actionType: 'UPDATE',
        proposedPayload: {
          module: editModule.value.trim(),
          action: editAction.value.trim().toLowerCase(),
          description: editDescription.value.trim() || null,
        },
        makerRemarks: editRemarks.value.trim() || `Update permission ${editCode.value}`,
      }),
    });
    const code = editCode.value;
    cancelEdit();
    submitFeedback.value = `Permission update for ${code} staged in Maker-Checker Approval Inbox.`;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to stage permission update';
  } finally {
    submitting.value = false;
  }
}

async function submitCreate(): Promise<void> {
  submitting.value = true;
  errorMessage.value = null;
  submitFeedback.value = null;
  try {
    const code = newCode.value.trim().toLowerCase();
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'RBAC',
        entityType: 'PERMISSION',
        entityId: null,
        actionType: 'CREATE',
        proposedPayload: {
          code,
          module: newModule.value.trim(),
          action: newAction.value.trim().toLowerCase(),
          description: newDescription.value.trim() || null,
        },
        makerRemarks: `Propose new permission ${code}`,
      }),
    });
    submitFeedback.value = `Permission creation for ${code} staged in Maker-Checker Approval Inbox.`;
    newCode.value = '';
    newModule.value = '';
    newAction.value = '';
    newDescription.value = '';
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to stage new permission';
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadPermissions();
});
</script>

<template>
  <div class="space-y-6">
    <header>
      <h2 class="text-2xl font-bold text-slate-900">Permissions Catalog</h2>
      <p class="text-sm text-slate-500">
        Granular <code class="font-mono">resource:action</code> capabilities enforced by backend middleware and dynamic menus.
      </p>
    </header>

    <p v-if="errorMessage" class="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ errorMessage }}</p>
    <p v-if="submitFeedback" class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{{ submitFeedback }}</p>

    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Configured Permissions</h3>
      <div v-if="loading" class="mt-3 text-sm text-slate-500">Loading permissions...</div>
      <div v-else class="mt-4 overflow-x-auto">
        <table class="min-w-full divide-y divide-slate-200 text-sm">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th class="px-4 py-2">Code</th>
              <th class="px-4 py-2">Module</th>
              <th class="px-4 py-2">Action</th>
              <th class="px-4 py-2">Description</th>
              <th v-if="canManage" class="px-4 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr
              v-for="perm in permissions"
              :key="perm.id"
              :class="editingPermId === perm.id ? 'bg-indigo-50/60' : ''"
            >
              <td class="px-4 py-2.5 font-mono text-xs font-semibold text-slate-800">{{ perm.code }}</td>
              <td class="px-4 py-2.5 text-slate-700">{{ perm.module }}</td>
              <td class="px-4 py-2.5">
                <span class="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs text-slate-700">
                  {{ perm.action }}
                </span>
              </td>
              <td class="px-4 py-2.5 text-xs text-slate-600">{{ perm.description || '—' }}</td>
              <td v-if="canManage" class="px-4 py-2.5 text-right">
                <button
                  type="button"
                  class="rounded-md border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  @click="startEdit(perm)"
                >
                  Edit
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section
      v-if="canManage && editingPermId"
      class="rounded-xl border-2 border-indigo-200 bg-white p-5 shadow-sm"
    >
      <div class="flex items-center justify-between">
        <h3 class="text-base font-semibold text-slate-900">
          Edit Permission: <span class="font-mono text-indigo-700">{{ editCode }}</span> (Maker)
        </h3>
        <button
          type="button"
          class="rounded-md px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
          @click="cancelEdit"
        >
          Cancel
        </button>
      </div>

      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitEdit">
        <div>
          <label class="block text-xs font-medium text-slate-700">Code (Read-only)</label>
          <input
            :value="editCode"
            disabled
            class="mt-1 w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-600"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Module</label>
          <input
            v-model="editModule"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Action</label>
          <input
            v-model="editAction"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div class="md:col-span-2">
          <label class="block text-xs font-medium text-slate-700">Description</label>
          <input
            v-model="editDescription"
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Maker Remarks</label>
          <input
            v-model="editRemarks"
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div class="flex gap-2 md:col-span-3">
          <button
            type="submit"
            :disabled="submitting"
            class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {{ submitting ? 'Submitting...' : 'Submit Permission Update for Approval' }}
          </button>
          <button
            type="button"
            class="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            @click="cancelEdit"
          >
            Cancel
          </button>
        </div>
      </form>
    </section>

    <section v-if="canManage" class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Propose New Permission (Maker)</h3>
      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitCreate">
        <div>
          <label class="block text-xs font-medium text-slate-700">Code (resource:action)</label>
          <input
            v-model="newCode"
            placeholder="e.g. collection:escalate"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Module</label>
          <input
            v-model="newModule"
            placeholder="e.g. Collection"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Action</label>
          <input
            v-model="newAction"
            placeholder="e.g. escalate"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div class="md:col-span-3">
          <label class="block text-xs font-medium text-slate-700">Description</label>
          <input
            v-model="newDescription"
            placeholder="Describe what this permission authorizes"
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div class="md:col-span-3">
          <button
            type="submit"
            :disabled="submitting"
            class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {{ submitting ? 'Submitting...' : 'Submit for Checker Approval' }}
          </button>
        </div>
      </form>
    </section>
  </div>
</template>
