<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { BranchDto, BranchType, TenantDto } from '@iblos/shared';
import { apiFetch } from '../../lib/api';
import { useAuthStore } from '../../stores/auth.store';

interface TenantWithBranches extends TenantDto {
  branches: BranchDto[];
}

const auth = useAuthStore();
const tenants = ref<TenantWithBranches[]>([]);
const loading = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);
const submitFeedback = ref<string | null>(null);

// Tenant create/edit state
const newTenantCode = ref('');
const newTenantName = ref('');
const newTenantActive = ref(true);

const editingTenantId = ref<string | null>(null);
const editTenantCode = ref('');
const editTenantName = ref('');
const editTenantActive = ref(true);
const editTenantRemarks = ref('');

// Branch create/edit state
const newBranchTenantId = ref('');
const newBranchParentId = ref('');
const newBranchCode = ref('');
const newBranchName = ref('');
const newBranchType = ref<BranchType>('BRANCH');
const newBranchActive = ref(true);

const editingBranchId = ref<string | null>(null);
const editBranchTenantId = ref('');
const editBranchCode = ref('');
const editBranchParentId = ref('');
const editBranchName = ref('');
const editBranchType = ref<BranchType>('BRANCH');
const editBranchActive = ref(true);
const editBranchRemarks = ref('');

const canManage = computed(() => auth.hasPermission('rbac_role:manage'));

const allBranches = computed(() =>
  tenants.value.flatMap((t) =>
    t.branches.map((b) => ({
      ...b,
      tenantCode: t.code,
      tenantName: t.name,
    })),
  ),
);

const branchNameById = computed(() => {
  const map = new Map<string, string>();
  for (const b of allBranches.value) {
    map.set(b.id, `${b.code} (${b.name})`);
  }
  return map;
});

const newBranchParentOptions = computed(() => {
  if (!newBranchTenantId.value) return [];
  return tenants.value.find((t) => t.id === newBranchTenantId.value)?.branches ?? [];
});

const editBranchParentOptions = computed(() => {
  if (!editBranchTenantId.value) return [];
  const list = tenants.value.find((t) => t.id === editBranchTenantId.value)?.branches ?? [];
  return list.filter((b) => b.id !== editingBranchId.value);
});

async function loadOrganizations(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const res = await apiFetch<{ tenants: TenantWithBranches[] }>('/api/rbac/organizations');
    tenants.value = res.tenants;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load organizations';
  } finally {
    loading.value = false;
  }
}

// --- Tenant Handlers ---
function startEditTenant(tenant: TenantWithBranches): void {
  errorMessage.value = null;
  submitFeedback.value = null;
  editingTenantId.value = tenant.id;
  editTenantCode.value = tenant.code;
  editTenantName.value = tenant.name;
  editTenantActive.value = tenant.isActive;
  editTenantRemarks.value = `Update tenant ${tenant.code}`;
}

function cancelEditTenant(): void {
  editingTenantId.value = null;
  editTenantCode.value = '';
  editTenantName.value = '';
  editTenantActive.value = true;
  editTenantRemarks.value = '';
}

async function submitEditTenant(): Promise<void> {
  if (!editingTenantId.value) return;
  submitting.value = true;
  errorMessage.value = null;
  submitFeedback.value = null;
  try {
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'Organization',
        entityType: 'TENANT',
        entityId: editingTenantId.value,
        actionType: 'UPDATE',
        proposedPayload: {
          name: editTenantName.value.trim(),
          isActive: editTenantActive.value,
        },
        makerRemarks: editTenantRemarks.value.trim() || `Update tenant ${editTenantCode.value}`,
      }),
    });
    const code = editTenantCode.value;
    cancelEditTenant();
    submitFeedback.value = `Tenant update for ${code} staged in Maker-Checker Approval Inbox.`;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to stage tenant update';
  } finally {
    submitting.value = false;
  }
}

async function submitCreateTenant(): Promise<void> {
  submitting.value = true;
  errorMessage.value = null;
  submitFeedback.value = null;
  try {
    const code = newTenantCode.value.trim().toUpperCase();
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'Organization',
        entityType: 'TENANT',
        entityId: null,
        actionType: 'CREATE',
        proposedPayload: {
          code,
          name: newTenantName.value.trim(),
          isActive: newTenantActive.value,
        },
        makerRemarks: `Propose new tenant ${code}`,
      }),
    });
    submitFeedback.value = `Tenant creation for ${code} staged in Maker-Checker Approval Inbox.`;
    newTenantCode.value = '';
    newTenantName.value = '';
    newTenantActive.value = true;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to stage new tenant';
  } finally {
    submitting.value = false;
  }
}

// --- Branch Handlers ---
function startEditBranch(branch: BranchDto): void {
  errorMessage.value = null;
  submitFeedback.value = null;
  editingBranchId.value = branch.id;
  editBranchTenantId.value = branch.tenantId;
  editBranchCode.value = branch.code;
  editBranchParentId.value = branch.parentBranchId ?? '';
  editBranchName.value = branch.name;
  editBranchType.value = branch.branchType;
  editBranchActive.value = branch.isActive;
  editBranchRemarks.value = `Update branch ${branch.code}`;
}

function cancelEditBranch(): void {
  editingBranchId.value = null;
  editBranchTenantId.value = '';
  editBranchCode.value = '';
  editBranchParentId.value = '';
  editBranchName.value = '';
  editBranchType.value = 'BRANCH';
  editBranchActive.value = true;
  editBranchRemarks.value = '';
}

async function submitEditBranch(): Promise<void> {
  if (!editingBranchId.value) return;
  submitting.value = true;
  errorMessage.value = null;
  submitFeedback.value = null;
  try {
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'Organization',
        entityType: 'BRANCH',
        entityId: editingBranchId.value,
        actionType: 'UPDATE',
        proposedPayload: {
          parentBranchId: editBranchParentId.value || null,
          name: editBranchName.value.trim(),
          branchType: editBranchType.value,
          isActive: editBranchActive.value,
        },
        makerRemarks: editBranchRemarks.value.trim() || `Update branch ${editBranchCode.value}`,
      }),
    });
    const code = editBranchCode.value;
    cancelEditBranch();
    submitFeedback.value = `Branch update for ${code} staged in Maker-Checker Approval Inbox.`;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to stage branch update';
  } finally {
    submitting.value = false;
  }
}

async function submitCreateBranch(): Promise<void> {
  submitting.value = true;
  errorMessage.value = null;
  submitFeedback.value = null;
  try {
    const code = newBranchCode.value.trim().toUpperCase();
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'Organization',
        entityType: 'BRANCH',
        entityId: null,
        actionType: 'CREATE',
        proposedPayload: {
          tenantId: newBranchTenantId.value,
          parentBranchId: newBranchParentId.value || null,
          code,
          name: newBranchName.value.trim(),
          branchType: newBranchType.value,
          isActive: newBranchActive.value,
        },
        makerRemarks: `Propose new branch ${code}`,
      }),
    });
    submitFeedback.value = `Branch creation for ${code} staged in Maker-Checker Approval Inbox.`;
    newBranchTenantId.value = '';
    newBranchParentId.value = '';
    newBranchCode.value = '';
    newBranchName.value = '';
    newBranchType.value = 'BRANCH';
    newBranchActive.value = true;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to stage new branch';
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadOrganizations();
});
</script>

<template>
  <div class="space-y-8">
    <header>
      <h2 class="text-2xl font-bold text-slate-900">Organizational &amp; Company Structure</h2>
      <p class="text-sm text-slate-500">
        Manage multi-tenant entities and hierarchical branch networks (<code class="font-mono">HQ → REGION → BRANCH</code>) via Maker-Checker.
      </p>
    </header>

    <p v-if="errorMessage" class="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ errorMessage }}</p>
    <p v-if="submitFeedback" class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{{ submitFeedback }}</p>

    <!-- TENANTS -->
    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Configured Tenants (Companies)</h3>
      <div v-if="loading" class="mt-3 text-sm text-slate-500">Loading organizations...</div>
      <div v-else class="mt-4 overflow-x-auto">
        <table class="min-w-full divide-y divide-slate-200 text-sm">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th class="px-4 py-2">Code</th>
              <th class="px-4 py-2">Name</th>
              <th class="px-4 py-2">Branches</th>
              <th class="px-4 py-2">Status</th>
              <th v-if="canManage" class="px-4 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr
              v-for="tenant in tenants"
              :key="tenant.id"
              :class="editingTenantId === tenant.id ? 'bg-indigo-50/60' : ''"
            >
              <td class="px-4 py-2.5 font-mono text-xs font-semibold text-slate-800">{{ tenant.code }}</td>
              <td class="px-4 py-2.5 text-slate-700">{{ tenant.name }}</td>
              <td class="px-4 py-2.5 text-xs text-slate-600">{{ tenant.branches.length }}</td>
              <td class="px-4 py-2.5">
                <span
                  :class="tenant.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'"
                  class="rounded-full px-2.5 py-0.5 text-xs font-medium"
                >
                  {{ tenant.isActive ? 'ACTIVE' : 'INACTIVE' }}
                </span>
              </td>
              <td v-if="canManage" class="px-4 py-2.5 text-right">
                <button
                  type="button"
                  class="rounded-md border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  @click="startEditTenant(tenant)"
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
      v-if="canManage && editingTenantId"
      class="rounded-xl border-2 border-indigo-200 bg-white p-5 shadow-sm"
    >
      <div class="flex items-center justify-between">
        <h3 class="text-base font-semibold text-slate-900">
          Edit Tenant: <span class="font-mono text-indigo-700">{{ editTenantCode }}</span> (Maker)
        </h3>
        <button
          type="button"
          class="rounded-md px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
          @click="cancelEditTenant"
        >
          Cancel
        </button>
      </div>
      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitEditTenant">
        <div>
          <label class="block text-xs font-medium text-slate-700">Code (Read-only)</label>
          <input :value="editTenantCode" disabled class="mt-1 w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-600" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Tenant Name</label>
          <input v-model="editTenantName" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Maker Remarks</label>
          <input v-model="editTenantRemarks" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div class="flex items-center gap-2 md:col-span-3">
          <input id="editTenantActive" v-model="editTenantActive" type="checkbox" />
          <label for="editTenantActive" class="text-xs font-medium text-slate-700">Active</label>
        </div>
        <div class="flex gap-2 md:col-span-3">
          <button type="submit" :disabled="submitting" class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            Submit Tenant Update for Approval
          </button>
          <button type="button" class="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" @click="cancelEditTenant">
            Cancel
          </button>
        </div>
      </form>
    </section>

    <section v-if="canManage" class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Propose New Tenant (Maker)</h3>
      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitCreateTenant">
        <div>
          <label class="block text-xs font-medium text-slate-700">Tenant Code</label>
          <input v-model="newTenantCode" placeholder="e.g. IBLOS_MY" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Tenant Name</label>
          <input v-model="newTenantName" placeholder="PT IBLOS Multifinance" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div class="flex items-end pb-2">
          <label class="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input v-model="newTenantActive" type="checkbox" />
            Active upon approval
          </label>
        </div>
        <div class="md:col-span-3">
          <button type="submit" :disabled="submitting" class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            Submit for Checker Approval
          </button>
        </div>
      </form>
    </section>

    <!-- BRANCHES -->
    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Configured Branches</h3>
      <div class="mt-4 overflow-x-auto">
        <table class="min-w-full divide-y divide-slate-200 text-sm">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th class="px-4 py-2">Tenant</th>
              <th class="px-4 py-2">Code</th>
              <th class="px-4 py-2">Name</th>
              <th class="px-4 py-2">Type</th>
              <th class="px-4 py-2">Parent Branch</th>
              <th class="px-4 py-2">Status</th>
              <th v-if="canManage" class="px-4 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr
              v-for="branch in allBranches"
              :key="branch.id"
              :class="editingBranchId === branch.id ? 'bg-indigo-50/60' : ''"
            >
              <td class="px-4 py-2.5 font-mono text-xs text-slate-600">{{ branch.tenantCode }}</td>
              <td class="px-4 py-2.5 font-mono text-xs font-semibold text-slate-800">{{ branch.code }}</td>
              <td class="px-4 py-2.5 text-slate-700">{{ branch.name }}</td>
              <td class="px-4 py-2.5">
                <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {{ branch.branchType }}
                </span>
              </td>
              <td class="px-4 py-2.5 text-xs text-slate-500">
                {{ branch.parentBranchId ? branchNameById.get(branch.parentBranchId) ?? '—' : '—' }}
              </td>
              <td class="px-4 py-2.5">
                <span
                  :class="branch.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'"
                  class="rounded-full px-2.5 py-0.5 text-xs font-medium"
                >
                  {{ branch.isActive ? 'ACTIVE' : 'INACTIVE' }}
                </span>
              </td>
              <td v-if="canManage" class="px-4 py-2.5 text-right">
                <button
                  type="button"
                  class="rounded-md border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  @click="startEditBranch(branch)"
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
      v-if="canManage && editingBranchId"
      class="rounded-xl border-2 border-indigo-200 bg-white p-5 shadow-sm"
    >
      <div class="flex items-center justify-between">
        <h3 class="text-base font-semibold text-slate-900">
          Edit Branch: <span class="font-mono text-indigo-700">{{ editBranchCode }}</span> (Maker)
        </h3>
        <button
          type="button"
          class="rounded-md px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
          @click="cancelEditBranch"
        >
          Cancel
        </button>
      </div>
      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitEditBranch">
        <div>
          <label class="block text-xs font-medium text-slate-700">Code (Read-only)</label>
          <input :value="editBranchCode" disabled class="mt-1 w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-600" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Branch Name</label>
          <input v-model="editBranchName" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Branch Type</label>
          <select v-model="editBranchType" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="HQ">HQ</option>
            <option value="REGION">REGION</option>
            <option value="BRANCH">BRANCH</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Parent Branch</label>
          <select v-model="editBranchParentId" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">None (Top Level)</option>
            <option v-for="b in editBranchParentOptions" :key="b.id" :value="b.id">{{ b.code }} — {{ b.name }}</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Maker Remarks</label>
          <input v-model="editBranchRemarks" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div class="flex items-end pb-2">
          <label class="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input v-model="editBranchActive" type="checkbox" />
            Active
          </label>
        </div>
        <div class="flex gap-2 md:col-span-3">
          <button type="submit" :disabled="submitting" class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            Submit Branch Update for Approval
          </button>
          <button type="button" class="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" @click="cancelEditBranch">
            Cancel
          </button>
        </div>
      </form>
    </section>

    <section v-if="canManage" class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Propose New Branch (Maker)</h3>
      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitCreateBranch">
        <div>
          <label class="block text-xs font-medium text-slate-700">Tenant</label>
          <select v-model="newBranchTenantId" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select tenant...</option>
            <option v-for="t in tenants" :key="t.id" :value="t.id">{{ t.code }} — {{ t.name }}</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Branch Code</label>
          <input v-model="newBranchCode" placeholder="e.g. BR-SMG-01" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Branch Name</label>
          <input v-model="newBranchName" placeholder="Cabang Semarang" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Branch Type</label>
          <select v-model="newBranchType" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="HQ">HQ</option>
            <option value="REGION">REGION</option>
            <option value="BRANCH">BRANCH</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Parent Branch</label>
          <select
            v-model="newBranchParentId"
            :disabled="!newBranchTenantId"
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
          >
            <option value="">None (Top Level)</option>
            <option v-for="b in newBranchParentOptions" :key="b.id" :value="b.id">{{ b.code }} — {{ b.name }}</option>
          </select>
        </div>
        <div class="flex items-end pb-2">
          <label class="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input v-model="newBranchActive" type="checkbox" />
            Active upon approval
          </label>
        </div>
        <div class="md:col-span-3">
          <button type="submit" :disabled="submitting" class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            Submit for Checker Approval
          </button>
        </div>
      </form>
    </section>
  </div>
</template>
