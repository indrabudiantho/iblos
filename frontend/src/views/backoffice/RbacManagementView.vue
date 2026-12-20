<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { PermissionDto, RoleDto, RoleScopeLevel } from '@iblos/shared';
import { apiFetch } from '../../lib/api';
import { useAuthStore } from '../../stores/auth.store';

const auth = useAuthStore();
const roles = ref<RoleDto[]>([]);
const permissions = ref<PermissionDto[]>([]);
const loading = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);
const submitFeedback = ref<string | null>(null);

// Create new role form state
const newRoleCode = ref('');
const newRoleName = ref('');
const newRoleDescription = ref('');
const newRoleScope = ref<RoleScopeLevel>('BRANCH');
const selectedPermissionIds = ref<string[]>([]);

// Edit existing role state
const editingRoleId = ref<string | null>(null);
const editRoleCode = ref('');
const editRoleName = ref('');
const editRoleDescription = ref('');
const editRoleScope = ref<RoleScopeLevel>('BRANCH');
const editPermissionIds = ref<string[]>([]);
const editMakerRemarks = ref('');

const canManageRoles = computed(() => auth.hasPermission('rbac_role:manage'));

async function loadRbacData(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const [rolesRes, permsRes] = await Promise.all([
      apiFetch<{ roles: RoleDto[] }>('/api/rbac/roles'),
      apiFetch<{ permissions: PermissionDto[] }>('/api/rbac/permissions'),
    ]);
    roles.value = rolesRes.roles;
    permissions.value = permsRes.permissions;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load RBAC data';
  } finally {
    loading.value = false;
  }
}

function startEditRole(role: RoleDto): void {
  errorMessage.value = null;
  submitFeedback.value = null;
  editingRoleId.value = role.id;
  editRoleCode.value = role.code;
  editRoleName.value = role.name;
  editRoleDescription.value = role.description ?? '';
  editRoleScope.value = role.scopeLevel;
  editPermissionIds.value = [...(role.permissionIds ?? [])];
  editMakerRemarks.value = `Update role ${role.code}`;
}

function cancelEditRole(): void {
  editingRoleId.value = null;
  editRoleCode.value = '';
  editRoleName.value = '';
  editRoleDescription.value = '';
  editRoleScope.value = 'BRANCH';
  editPermissionIds.value = [];
  editMakerRemarks.value = '';
}

async function submitEditRoleForApproval(): Promise<void> {
  if (!editingRoleId.value) return;
  submitting.value = true;
  submitFeedback.value = null;
  errorMessage.value = null;
  try {
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'RBAC',
        entityType: 'ROLE',
        entityId: editingRoleId.value,
        actionType: 'UPDATE',
        proposedPayload: {
          name: editRoleName.value.trim(),
          description: editRoleDescription.value.trim() || null,
          scopeLevel: editRoleScope.value,
          permissionIds: editPermissionIds.value,
        },
        makerRemarks: editMakerRemarks.value.trim() || `Update role ${editRoleCode.value}`,
      }),
    });
    const updatedCode = editRoleCode.value;
    cancelEditRole();
    submitFeedback.value = `Role update for ${updatedCode} staged in Maker-Checker Approval Inbox.`;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to submit role update';
  } finally {
    submitting.value = false;
  }
}

async function submitNewRoleForApproval(): Promise<void> {
  submitting.value = true;
  submitFeedback.value = null;
  errorMessage.value = null;
  try {
    const roleCode = newRoleCode.value.trim().toUpperCase();
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'RBAC',
        entityType: 'ROLE',
        entityId: null,
        actionType: 'CREATE',
        proposedPayload: {
          code: roleCode,
          name: newRoleName.value.trim(),
          description: newRoleDescription.value.trim() || null,
          scopeLevel: newRoleScope.value,
          permissionIds: selectedPermissionIds.value,
        },
        makerRemarks: `Propose new role ${roleCode}`,
      }),
    });
    submitFeedback.value = `Role creation for ${roleCode} staged in Maker-Checker Approval Inbox.`;
    newRoleCode.value = '';
    newRoleName.value = '';
    newRoleDescription.value = '';
    selectedPermissionIds.value = [];
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to submit role request';
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadRbacData();
});
</script>

<template>
  <div class="space-y-6">
    <header class="flex items-center justify-between">
      <div>
        <h2 class="text-2xl font-bold text-slate-900">RBAC Roles &amp; Permissions</h2>
        <p class="text-sm text-slate-500">
          Global role definitions with scoped Tenant/Branch assignments and Maker-Checker governance.
        </p>
      </div>
    </header>

    <p v-if="errorMessage" class="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ errorMessage }}</p>
    <p v-if="submitFeedback" class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{{ submitFeedback }}</p>

    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Configured Roles</h3>
      <div v-if="loading" class="mt-3 text-sm text-slate-500">Loading roles...</div>
      <div v-else class="mt-4 overflow-x-auto">
        <table class="min-w-full divide-y divide-slate-200 text-sm">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th class="px-4 py-2">Code</th>
              <th class="px-4 py-2">Name</th>
              <th class="px-4 py-2">Scope</th>
              <th class="px-4 py-2">Permissions</th>
              <th v-if="canManageRoles" class="px-4 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr
              v-for="role in roles"
              :key="role.id"
              :class="editingRoleId === role.id ? 'bg-indigo-50/60' : ''"
            >
              <td class="px-4 py-2.5 font-mono text-xs font-semibold text-slate-800">{{ role.code }}</td>
              <td class="px-4 py-2.5 text-slate-700">
                <div class="font-medium">{{ role.name }}</div>
                <div v-if="role.description" class="text-xs text-slate-500">{{ role.description }}</div>
              </td>
              <td class="px-4 py-2.5">
                <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {{ role.scopeLevel }}
                </span>
              </td>
              <td class="px-4 py-2.5 text-xs text-slate-600">
                {{ role.permissionCodes?.join(', ') || '—' }}
              </td>
              <td v-if="canManageRoles" class="px-4 py-2.5 text-right">
                <button
                  type="button"
                  class="rounded-md border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  @click="startEditRole(role)"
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
      v-if="canManageRoles && editingRoleId"
      class="rounded-xl border-2 border-indigo-200 bg-white p-5 shadow-sm"
    >
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-base font-semibold text-slate-900">
            Edit Role: <span class="font-mono text-indigo-700">{{ editRoleCode }}</span> (Maker)
          </h3>
          <p class="text-xs text-slate-500">
            Changes will be staged in the Maker-Checker Approval Inbox before taking effect.
          </p>
        </div>
        <button
          type="button"
          class="rounded-md px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
          @click="cancelEditRole"
        >
          Cancel
        </button>
      </div>

      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitEditRoleForApproval">
        <div>
          <label class="block text-xs font-medium text-slate-700">Role Code (Read-only)</label>
          <input
            :value="editRoleCode"
            disabled
            class="mt-1 w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-600"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Role Name</label>
          <input
            v-model="editRoleName"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Scope Level</label>
          <select
            v-model="editRoleScope"
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="BRANCH">BRANCH</option>
            <option value="TENANT">TENANT</option>
            <option value="GLOBAL">GLOBAL</option>
          </select>
        </div>

        <div class="md:col-span-2">
          <label class="block text-xs font-medium text-slate-700">Description</label>
          <input
            v-model="editRoleDescription"
            placeholder="Optional role description"
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Maker Remarks</label>
          <input
            v-model="editMakerRemarks"
            placeholder="Reason for role update"
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div class="md:col-span-3">
          <label class="block text-xs font-medium text-slate-700">Permissions</label>
          <div class="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <label
              v-for="perm in permissions"
              :key="perm.id"
              class="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-xs"
            >
              <input v-model="editPermissionIds" type="checkbox" :value="perm.id" />
              <span class="font-mono text-slate-800">{{ perm.code }}</span>
            </label>
          </div>
        </div>

        <div class="flex gap-2 md:col-span-3">
          <button
            type="submit"
            :disabled="submitting"
            class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {{ submitting ? 'Submitting...' : 'Submit Role Update for Approval' }}
          </button>
          <button
            type="button"
            class="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            @click="cancelEditRole"
          >
            Cancel
          </button>
        </div>
      </form>
    </section>

    <section
      v-if="canManageRoles"
      class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h3 class="text-base font-semibold text-slate-900">Propose New Role (Maker)</h3>
      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitNewRoleForApproval">
        <div>
          <label class="block text-xs font-medium text-slate-700">Role Code</label>
          <input
            v-model="newRoleCode"
            placeholder="e.g. COLLECTION_OFFICER"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Role Name</label>
          <input
            v-model="newRoleName"
            placeholder="Collection Officer"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Scope Level</label>
          <select
            v-model="newRoleScope"
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="BRANCH">BRANCH</option>
            <option value="TENANT">TENANT</option>
            <option value="GLOBAL">GLOBAL</option>
          </select>
        </div>

        <div class="md:col-span-3">
          <label class="block text-xs font-medium text-slate-700">Description</label>
          <input
            v-model="newRoleDescription"
            placeholder="Optional role description"
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div class="md:col-span-3">
          <label class="block text-xs font-medium text-slate-700">Permissions</label>
          <div class="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <label
              v-for="perm in permissions"
              :key="perm.id"
              class="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-xs"
            >
              <input v-model="selectedPermissionIds" type="checkbox" :value="perm.id" />
              <span class="font-mono text-slate-800">{{ perm.code }}</span>
            </label>
          </div>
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
