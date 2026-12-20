<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { MenuAdminDto, PermissionDto } from '@iblos/shared';
import { apiFetch } from '../../lib/api';
import { useAuthStore } from '../../stores/auth.store';

const auth = useAuthStore();
const menus = ref<MenuAdminDto[]>([]);
const permissions = ref<PermissionDto[]>([]);
const loading = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);
const submitFeedback = ref<string | null>(null);

// Create menu form
const newCode = ref('');
const newTitle = ref('');
const newParentId = ref('');
const newRoutePath = ref('');
const newIcon = ref('');
const newSortOrder = ref(0);
const newIsActive = ref(true);
const newPermissionIds = ref<string[]>([]);

// Edit menu form
const editingMenuId = ref<string | null>(null);
const editCode = ref('');
const editTitle = ref('');
const editParentId = ref('');
const editRoutePath = ref('');
const editIcon = ref('');
const editSortOrder = ref(0);
const editIsActive = ref(true);
const editPermissionIds = ref<string[]>([]);
const editRemarks = ref('');

const canManage = computed(() => auth.hasPermission('rbac_role:manage'));

const menuTitleById = computed(() => {
  const map = new Map<string, string>();
  for (const m of menus.value) {
    map.set(m.id, `${m.code} (${m.title})`);
  }
  return map;
});

async function loadData(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const [menusRes, permsRes] = await Promise.all([
      apiFetch<{ menus: MenuAdminDto[] }>('/api/rbac/menus'),
      apiFetch<{ permissions: PermissionDto[] }>('/api/rbac/permissions'),
    ]);
    menus.value = menusRes.menus;
    permissions.value = permsRes.permissions;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load menus';
  } finally {
    loading.value = false;
  }
}

function startEdit(menu: MenuAdminDto): void {
  errorMessage.value = null;
  submitFeedback.value = null;
  editingMenuId.value = menu.id;
  editCode.value = menu.code;
  editTitle.value = menu.title;
  editParentId.value = menu.parentId ?? '';
  editRoutePath.value = menu.routePath ?? '';
  editIcon.value = menu.icon ?? '';
  editSortOrder.value = menu.sortOrder;
  editIsActive.value = menu.isActive;
  editPermissionIds.value = [...menu.permissionIds];
  editRemarks.value = `Update menu ${menu.code}`;
}

function cancelEdit(): void {
  editingMenuId.value = null;
  editCode.value = '';
  editTitle.value = '';
  editParentId.value = '';
  editRoutePath.value = '';
  editIcon.value = '';
  editSortOrder.value = 0;
  editIsActive.value = true;
  editPermissionIds.value = [];
  editRemarks.value = '';
}

async function submitEdit(): Promise<void> {
  if (!editingMenuId.value) return;
  submitting.value = true;
  errorMessage.value = null;
  submitFeedback.value = null;
  try {
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'Navigation',
        entityType: 'MENU',
        entityId: editingMenuId.value,
        actionType: 'UPDATE',
        proposedPayload: {
          title: editTitle.value.trim(),
          parentId: editParentId.value || null,
          routePath: editRoutePath.value.trim() || null,
          icon: editIcon.value.trim() || null,
          sortOrder: Number(editSortOrder.value) || 0,
          isActive: editIsActive.value,
          permissionIds: editPermissionIds.value,
        },
        makerRemarks: editRemarks.value.trim() || `Update menu ${editCode.value}`,
      }),
    });
    const code = editCode.value;
    cancelEdit();
    submitFeedback.value = `Menu update for ${code} staged in Maker-Checker Approval Inbox.`;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to stage menu update';
  } finally {
    submitting.value = false;
  }
}

async function submitCreate(): Promise<void> {
  submitting.value = true;
  errorMessage.value = null;
  submitFeedback.value = null;
  try {
    const code = newCode.value.trim().toUpperCase();
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'Navigation',
        entityType: 'MENU',
        entityId: null,
        actionType: 'CREATE',
        proposedPayload: {
          code,
          title: newTitle.value.trim(),
          parentId: newParentId.value || null,
          routePath: newRoutePath.value.trim() || null,
          icon: newIcon.value.trim() || null,
          sortOrder: Number(newSortOrder.value) || 0,
          isActive: newIsActive.value,
          permissionIds: newPermissionIds.value,
        },
        makerRemarks: `Propose new menu ${code}`,
      }),
    });
    submitFeedback.value = `Menu creation for ${code} staged in Maker-Checker Approval Inbox.`;
    newCode.value = '';
    newTitle.value = '';
    newParentId.value = '';
    newRoutePath.value = '';
    newIcon.value = '';
    newSortOrder.value = 0;
    newIsActive.value = true;
    newPermissionIds.value = [];
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to stage new menu';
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
      <h2 class="text-2xl font-bold text-slate-900">Dynamic Menu Navigation</h2>
      <p class="text-sm text-slate-500">
        Configure sidebar folders and permission-bound leaf routes. Leave Route Path empty for collapsible parent folders.
      </p>
    </header>

    <p v-if="errorMessage" class="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ errorMessage }}</p>
    <p v-if="submitFeedback" class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{{ submitFeedback }}</p>

    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Configured Menus</h3>
      <div v-if="loading" class="mt-3 text-sm text-slate-500">Loading menus...</div>
      <div v-else class="mt-4 overflow-x-auto">
        <table class="min-w-full divide-y divide-slate-200 text-sm">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th class="px-4 py-2">Code</th>
              <th class="px-4 py-2">Title</th>
              <th class="px-4 py-2">Parent</th>
              <th class="px-4 py-2">Route Path</th>
              <th class="px-4 py-2">Order</th>
              <th class="px-4 py-2">Permissions</th>
              <th v-if="canManage" class="px-4 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr
              v-for="menu in menus"
              :key="menu.id"
              :class="editingMenuId === menu.id ? 'bg-indigo-50/60' : ''"
            >
              <td class="px-4 py-2.5 font-mono text-xs font-semibold text-slate-800">{{ menu.code }}</td>
              <td class="px-4 py-2.5 text-slate-700">
                {{ menu.title }}
                <span v-if="!menu.isActive" class="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">INACTIVE</span>
              </td>
              <td class="px-4 py-2.5 text-xs text-slate-500">
                {{ menu.parentId ? menuTitleById.get(menu.parentId) ?? '—' : 'Root' }}
              </td>
              <td class="px-4 py-2.5 font-mono text-xs text-slate-600">{{ menu.routePath || '(Folder)' }}</td>
              <td class="px-4 py-2.5 text-xs text-slate-600">{{ menu.sortOrder }}</td>
              <td class="px-4 py-2.5 text-xs text-slate-600">
                {{ menu.permissionCodes.join(', ') || '—' }}
              </td>
              <td v-if="canManage" class="px-4 py-2.5 text-right">
                <button
                  type="button"
                  class="rounded-md border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  @click="startEdit(menu)"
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
      v-if="canManage && editingMenuId"
      class="rounded-xl border-2 border-indigo-200 bg-white p-5 shadow-sm"
    >
      <div class="flex items-center justify-between">
        <h3 class="text-base font-semibold text-slate-900">
          Edit Menu: <span class="font-mono text-indigo-700">{{ editCode }}</span> (Maker)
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
          <label class="block text-xs font-medium text-slate-700">Title</label>
          <input v-model="editTitle" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Parent Folder</label>
          <select v-model="editParentId" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">None (Root)</option>
            <option v-for="m in menus.filter((x) => x.id !== editingMenuId)" :key="m.id" :value="m.id">
              {{ m.code }} — {{ m.title }}
            </option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Route Path (Blank = Folder)</label>
          <input v-model="editRoutePath" placeholder="/backoffice/..." class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Icon</label>
          <input v-model="editIcon" placeholder="e.g. shield" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Sort Order</label>
          <input v-model.number="editSortOrder" type="number" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div class="flex items-center gap-2">
          <input id="editMenuActive" v-model="editIsActive" type="checkbox" />
          <label for="editMenuActive" class="text-xs font-medium text-slate-700">Active</label>
        </div>
        <div class="md:col-span-2">
          <label class="block text-xs font-medium text-slate-700">Maker Remarks</label>
          <input v-model="editRemarks" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div class="md:col-span-3">
          <label class="block text-xs font-medium text-slate-700">Required Permissions (any match unlocks item)</label>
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
            {{ submitting ? 'Submitting...' : 'Submit Menu Update for Approval' }}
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
      <h3 class="text-base font-semibold text-slate-900">Propose New Menu (Maker)</h3>
      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitCreate">
        <div>
          <label class="block text-xs font-medium text-slate-700">Menu Code</label>
          <input v-model="newCode" placeholder="e.g. LOS_COLLECTION" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Title</label>
          <input v-model="newTitle" placeholder="Collection & Aging" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Parent Folder</label>
          <select v-model="newParentId" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">None (Root)</option>
            <option v-for="m in menus" :key="m.id" :value="m.id">{{ m.code }} — {{ m.title }}</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Route Path (Blank = Folder)</label>
          <input v-model="newRoutePath" placeholder="/backoffice/collection" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Icon</label>
          <input v-model="newIcon" placeholder="e.g. wallet" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Sort Order</label>
          <input v-model.number="newSortOrder" type="number" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div class="flex items-center gap-2 md:col-span-3">
          <input id="newMenuActive" v-model="newIsActive" type="checkbox" />
          <label for="newMenuActive" class="text-xs font-medium text-slate-700">Active upon approval</label>
        </div>
        <div class="md:col-span-3">
          <label class="block text-xs font-medium text-slate-700">Required Permissions</label>
          <div class="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <label
              v-for="perm in permissions"
              :key="perm.id"
              class="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-xs"
            >
              <input v-model="newPermissionIds" type="checkbox" :value="perm.id" />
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
