<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { BranchDto, RoleDto, TenantDto } from '@iblos/shared';
import { apiFetch } from '../../lib/api';
import { useAuthStore } from '../../stores/auth.store';

interface UserRoleEntry {
  id: string;
  role: { id: string; code: string; name: string; scopeLevel: string };
  tenant: { id: string; code: string; name: string } | null;
  branch: { id: string; code: string; name: string } | null;
}

interface UserRecord {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  userRoles: UserRoleEntry[];
}

interface TenantWithBranches extends TenantDto {
  branches: BranchDto[];
}

const auth = useAuthStore();
const users = ref<UserRecord[]>([]);
const roles = ref<RoleDto[]>([]);
const tenants = ref<TenantWithBranches[]>([]);
const loading = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);
const submitFeedback = ref<string | null>(null);

// Create user form
const newEmail = ref('');
const newFullName = ref('');
const newPassword = ref('');
const newIsActive = ref(true);

// Edit user form
const editingUserId = ref<string | null>(null);
const editEmail = ref('');
const editFullName = ref('');
const editIsActive = ref(true);
const editPassword = ref('');
const editRemarks = ref('');

// Assign role form
const assignUserId = ref('');
const assignRoleId = ref('');
const assignTenantId = ref('');
const assignBranchId = ref('');

const canManageUsers = computed(() => auth.hasPermission('rbac_role:manage'));

const availableBranches = computed(() => {
  if (!assignTenantId.value) return [];
  return tenants.value.find((t) => t.id === assignTenantId.value)?.branches ?? [];
});

async function loadData(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const [usersRes, rolesRes, orgRes] = await Promise.all([
      apiFetch<{ users: UserRecord[] }>('/api/rbac/users'),
      apiFetch<{ roles: RoleDto[] }>('/api/rbac/roles'),
      apiFetch<{ tenants: TenantWithBranches[] }>('/api/rbac/organizations'),
    ]);
    users.value = usersRes.users;
    roles.value = rolesRes.roles;
    tenants.value = orgRes.tenants;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load users';
  } finally {
    loading.value = false;
  }
}

function startEditUser(user: UserRecord): void {
  errorMessage.value = null;
  submitFeedback.value = null;
  editingUserId.value = user.id;
  editEmail.value = user.email;
  editFullName.value = user.fullName;
  editIsActive.value = user.isActive;
  editPassword.value = '';
  editRemarks.value = `Update user ${user.email}`;
}

function cancelEditUser(): void {
  editingUserId.value = null;
  editEmail.value = '';
  editFullName.value = '';
  editIsActive.value = true;
  editPassword.value = '';
  editRemarks.value = '';
}

async function submitEditUser(): Promise<void> {
  if (!editingUserId.value) return;
  submitting.value = true;
  errorMessage.value = null;
  submitFeedback.value = null;
  try {
    const payload: Record<string, unknown> = {
      fullName: editFullName.value.trim(),
      isActive: editIsActive.value,
    };
    if (editPassword.value.trim()) {
      payload.password = editPassword.value.trim();
    }
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'RBAC',
        entityType: 'USER',
        entityId: editingUserId.value,
        actionType: 'UPDATE',
        proposedPayload: payload,
        makerRemarks: editRemarks.value.trim() || `Update user ${editEmail.value}`,
      }),
    });
    const email = editEmail.value;
    cancelEditUser();
    submitFeedback.value = `User update for ${email} staged in Maker-Checker Approval Inbox.`;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to stage user update';
  } finally {
    submitting.value = false;
  }
}

async function submitNewUser(): Promise<void> {
  submitting.value = true;
  errorMessage.value = null;
  submitFeedback.value = null;
  try {
    const email = newEmail.value.trim().toLowerCase();
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'RBAC',
        entityType: 'USER',
        entityId: null,
        actionType: 'CREATE',
        proposedPayload: {
          email,
          fullName: newFullName.value.trim(),
          password: newPassword.value,
          isActive: newIsActive.value,
        },
        makerRemarks: `Propose new user ${email}`,
      }),
    });
    submitFeedback.value = `User creation for ${email} staged in Maker-Checker Approval Inbox.`;
    newEmail.value = '';
    newFullName.value = '';
    newPassword.value = '';
    newIsActive.value = true;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to stage new user';
  } finally {
    submitting.value = false;
  }
}

async function submitRoleAssignment(): Promise<void> {
  submitting.value = true;
  errorMessage.value = null;
  submitFeedback.value = null;
  try {
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'RBAC',
        entityType: 'USER_ROLE',
        entityId: null,
        actionType: 'CREATE',
        proposedPayload: {
          userId: assignUserId.value,
          roleId: assignRoleId.value,
          tenantId: assignTenantId.value || null,
          branchId: assignTenantId.value && assignBranchId.value ? assignBranchId.value : null,
        },
        makerRemarks: 'Assign scoped role to user',
      }),
    });
    submitFeedback.value = 'Role assignment staged in Maker-Checker Approval Inbox.';
    assignUserId.value = '';
    assignRoleId.value = '';
    assignTenantId.value = '';
    assignBranchId.value = '';
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to stage role assignment';
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="space-y-6">
    <header>
      <h2 class="text-2xl font-bold text-slate-900">Users &amp; Scoped Role Assignments</h2>
      <p class="text-sm text-slate-500">
        Manage back-office staff identities and scoped Global / Tenant / Branch role bindings via Maker-Checker.
      </p>
    </header>

    <p v-if="errorMessage" class="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ errorMessage }}</p>
    <p v-if="submitFeedback" class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{{ submitFeedback }}</p>

    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Configured Users</h3>
      <div v-if="loading" class="mt-3 text-sm text-slate-500">Loading users...</div>
      <div v-else class="mt-4 overflow-x-auto">
        <table class="min-w-full divide-y divide-slate-200 text-sm">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th class="px-4 py-2">Email</th>
              <th class="px-4 py-2">Full Name</th>
              <th class="px-4 py-2">Status</th>
              <th class="px-4 py-2">Assigned Roles</th>
              <th v-if="canManageUsers" class="px-4 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr
              v-for="user in users"
              :key="user.id"
              :class="editingUserId === user.id ? 'bg-indigo-50/60' : ''"
            >
              <td class="px-4 py-2.5 font-mono text-xs font-semibold text-slate-800">{{ user.email }}</td>
              <td class="px-4 py-2.5 text-slate-700">{{ user.fullName }}</td>
              <td class="px-4 py-2.5">
                <span
                  :class="user.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'"
                  class="rounded-full px-2.5 py-0.5 text-xs font-medium"
                >
                  {{ user.isActive ? 'ACTIVE' : 'INACTIVE' }}
                </span>
              </td>
              <td class="px-4 py-2.5 text-xs text-slate-600">
                <div v-if="user.userRoles.length === 0">—</div>
                <div v-for="ur in user.userRoles" :key="ur.id">
                  <span class="font-mono font-semibold">{{ ur.role.code }}</span>
                  <span class="text-slate-400">
                    ({{ ur.branch ? `${ur.tenant?.code}/${ur.branch.code}` : ur.tenant ? ur.tenant.code : 'GLOBAL' }})
                  </span>
                </div>
              </td>
              <td v-if="canManageUsers" class="px-4 py-2.5 text-right">
                <button
                  type="button"
                  class="rounded-md border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  @click="startEditUser(user)"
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
      v-if="canManageUsers && editingUserId"
      class="rounded-xl border-2 border-indigo-200 bg-white p-5 shadow-sm"
    >
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-base font-semibold text-slate-900">
            Edit User: <span class="font-mono text-indigo-700">{{ editEmail }}</span> (Maker)
          </h3>
          <p class="text-xs text-slate-500">Leave password blank to keep current password unchanged.</p>
        </div>
        <button
          type="button"
          class="rounded-md px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
          @click="cancelEditUser"
        >
          Cancel
        </button>
      </div>

      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitEditUser">
        <div>
          <label class="block text-xs font-medium text-slate-700">Email (Read-only)</label>
          <input
            :value="editEmail"
            disabled
            class="mt-1 w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-600"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Full Name</label>
          <input
            v-model="editFullName"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">New Password (Optional)</label>
          <input
            v-model="editPassword"
            type="password"
            minlength="8"
            placeholder="Min 8 characters"
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div class="flex items-center gap-2">
          <input id="editUserActive" v-model="editIsActive" type="checkbox" />
          <label for="editUserActive" class="text-xs font-medium text-slate-700">Account Active</label>
        </div>
        <div class="md:col-span-2">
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
            {{ submitting ? 'Submitting...' : 'Submit User Update for Approval' }}
          </button>
          <button
            type="button"
            class="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            @click="cancelEditUser"
          >
            Cancel
          </button>
        </div>
      </form>
    </section>

    <section v-if="canManageUsers" class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Propose New User (Maker)</h3>
      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitNewUser">
        <div>
          <label class="block text-xs font-medium text-slate-700">Email</label>
          <input
            v-model="newEmail"
            type="email"
            placeholder="staff@iblos.co.id"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Full Name</label>
          <input
            v-model="newFullName"
            placeholder="Rina Kusuma"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Initial Password</label>
          <input
            v-model="newPassword"
            type="password"
            minlength="8"
            required
            placeholder="Min 8 characters"
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div class="flex items-center gap-2 md:col-span-3">
          <input id="newUserActive" v-model="newIsActive" type="checkbox" />
          <label for="newUserActive" class="text-xs font-medium text-slate-700">Active upon approval</label>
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

    <section v-if="canManageUsers" class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Propose Scoped Role Assignment (Maker)</h3>
      <form class="mt-4 grid gap-4 md:grid-cols-4" @submit.prevent="submitRoleAssignment">
        <div>
          <label class="block text-xs font-medium text-slate-700">User</label>
          <select v-model="assignUserId" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select user...</option>
            <option v-for="u in users" :key="u.id" :value="u.id">{{ u.email }}</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Role</label>
          <select v-model="assignRoleId" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select role...</option>
            <option v-for="r in roles" :key="r.id" :value="r.id">{{ r.code }} ({{ r.scopeLevel }})</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Tenant (Blank = Global)</label>
          <select v-model="assignTenantId" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">Global (No Tenant)</option>
            <option v-for="t in tenants" :key="t.id" :value="t.id">{{ t.code }} — {{ t.name }}</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Branch (Blank = Tenant HQ)</label>
          <select
            v-model="assignBranchId"
            :disabled="!assignTenantId"
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
          >
            <option value="">Tenant-wide / HQ</option>
            <option v-for="b in availableBranches" :key="b.id" :value="b.id">{{ b.code }} — {{ b.name }}</option>
          </select>
        </div>
        <div class="md:col-span-4">
          <button
            type="submit"
            :disabled="submitting"
            class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            Submit Role Assignment for Approval
          </button>
        </div>
      </form>
    </section>
  </div>
</template>
