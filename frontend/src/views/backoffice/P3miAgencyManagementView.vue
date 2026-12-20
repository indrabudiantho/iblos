<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { apiFetch } from '../../lib/api';
import { formatWibTimestamp } from '../../lib/formatters';
import { useAuthStore } from '../../stores/auth.store';

interface P3miAgencyRecord {
  id: string;
  licenseNumber: string;
  companyName: string;
  isBlacklisted: boolean;
  createdAt: string;
  updatedAt: string;
}

const auth = useAuthStore();
const agencies = ref<P3miAgencyRecord[]>([]);
const loading = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);
const feedback = ref<string | null>(null);

// Create form
const newLicenseNumber = ref('');
const newCompanyName = ref('');
const newIsBlacklisted = ref(false);

// Edit form
const editingId = ref<string | null>(null);
const editLicenseNumber = ref('');
const editCompanyName = ref('');
const editIsBlacklisted = ref(false);

const canEdit = computed(() => auth.hasPermission('batch_application:create'));

async function loadAgencies(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const res = await apiFetch<{ agencies: P3miAgencyRecord[] }>('/api/kur-pmi/agencies');
    agencies.value = res.agencies;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load P3MI agencies';
  } finally {
    loading.value = false;
  }
}

function startEdit(agency: P3miAgencyRecord): void {
  errorMessage.value = null;
  feedback.value = null;
  editingId.value = agency.id;
  editLicenseNumber.value = agency.licenseNumber;
  editCompanyName.value = agency.companyName;
  editIsBlacklisted.value = agency.isBlacklisted;
}

function cancelEdit(): void {
  editingId.value = null;
  editLicenseNumber.value = '';
  editCompanyName.value = '';
  editIsBlacklisted.value = false;
}

async function submitEdit(): Promise<void> {
  if (!editingId.value) return;
  submitting.value = true;
  errorMessage.value = null;
  feedback.value = null;
  try {
    await apiFetch(`/api/kur-pmi/agencies/${editingId.value}`, {
      method: 'PATCH',
      body: JSON.stringify({
        companyName: editCompanyName.value.trim(),
        isBlacklisted: editIsBlacklisted.value,
      }),
    });
    const license = editLicenseNumber.value;
    cancelEdit();
    feedback.value = `Updated P3MI agency ${license}.`;
    await loadAgencies();
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to update agency';
  } finally {
    submitting.value = false;
  }
}

async function submitCreate(): Promise<void> {
  submitting.value = true;
  errorMessage.value = null;
  feedback.value = null;
  try {
    const license = newLicenseNumber.value.trim().toUpperCase();
    await apiFetch('/api/kur-pmi/agencies', {
      method: 'POST',
      body: JSON.stringify({
        licenseNumber: license,
        companyName: newCompanyName.value.trim(),
        isBlacklisted: newIsBlacklisted.value,
      }),
    });
    newLicenseNumber.value = '';
    newCompanyName.value = '';
    newIsBlacklisted.value = false;
    feedback.value = `Created P3MI agency ${license}.`;
    await loadAgencies();
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to create agency';
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadAgencies();
});
</script>

<template>
  <div class="space-y-6">
    <header>
      <h2 class="text-2xl font-bold text-slate-900">P3MI Partner Agencies</h2>
      <p class="text-sm text-slate-500">
        Licensed Indonesian Migrant Worker Placement Companies (<code class="font-mono">p3mi_agencies</code>) and blacklist governance.
      </p>
    </header>

    <p v-if="errorMessage" class="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ errorMessage }}</p>
    <p v-if="feedback" class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{{ feedback }}</p>

    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Configured P3MI Agencies</h3>
      <div v-if="loading" class="mt-3 text-sm text-slate-500">Loading agencies...</div>
      <div v-else class="mt-4 overflow-x-auto">
        <table class="min-w-full divide-y divide-slate-200 text-sm">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th class="px-4 py-2">License Number</th>
              <th class="px-4 py-2">Company Name</th>
              <th class="px-4 py-2">Status</th>
              <th class="px-4 py-2">Updated</th>
              <th v-if="canEdit" class="px-4 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr
              v-for="agency in agencies"
              :key="agency.id"
              :class="editingId === agency.id ? 'bg-indigo-50/60' : ''"
            >
              <td class="px-4 py-2.5 font-mono text-xs font-semibold text-slate-800">{{ agency.licenseNumber }}</td>
              <td class="px-4 py-2.5 text-slate-700">{{ agency.companyName }}</td>
              <td class="px-4 py-2.5">
                <span
                  :class="agency.isBlacklisted ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-700'"
                  class="rounded-full px-2.5 py-0.5 text-xs font-medium"
                >
                  {{ agency.isBlacklisted ? 'BLACKLISTED' : 'ACTIVE' }}
                </span>
              </td>
              <td class="px-4 py-2.5 text-xs text-slate-500">{{ formatWibTimestamp(agency.updatedAt) }}</td>
              <td v-if="canEdit" class="px-4 py-2.5 text-right">
                <button
                  type="button"
                  class="rounded-md border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  @click="startEdit(agency)"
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
      v-if="canEdit && editingId"
      class="rounded-xl border-2 border-indigo-200 bg-white p-5 shadow-sm"
    >
      <div class="flex items-center justify-between">
        <h3 class="text-base font-semibold text-slate-900">
          Edit P3MI Agency: <span class="font-mono text-indigo-700">{{ editLicenseNumber }}</span>
        </h3>
        <button type="button" class="rounded-md px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100" @click="cancelEdit">
          Cancel
        </button>
      </div>
      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitEdit">
        <div>
          <label class="block text-xs font-medium text-slate-700">License Number (Read-only)</label>
          <input :value="editLicenseNumber" disabled class="mt-1 w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-600" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Company Name</label>
          <input v-model="editCompanyName" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div class="flex items-end pb-2">
          <label class="flex items-center gap-2 text-xs font-medium text-rose-700">
            <input v-model="editIsBlacklisted" type="checkbox" />
            Blacklisted (blocks new KUR PMI loans)
          </label>
        </div>
        <div class="flex gap-2 md:col-span-3">
          <button type="submit" :disabled="submitting" class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            {{ submitting ? 'Saving...' : 'Save Changes' }}
          </button>
          <button type="button" class="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" @click="cancelEdit">
            Cancel
          </button>
        </div>
      </form>
    </section>

    <section v-if="canEdit" class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Add New P3MI Agency</h3>
      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitCreate">
        <div>
          <label class="block text-xs font-medium text-slate-700">License Number (SIP3MI)</label>
          <input v-model="newLicenseNumber" placeholder="SIP3MI-2026-002" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Company Name</label>
          <input v-model="newCompanyName" placeholder="PT Mitra Pekerja Indonesia" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div class="flex items-end pb-2">
          <label class="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input v-model="newIsBlacklisted" type="checkbox" />
            Mark as Blacklisted
          </label>
        </div>
        <div class="md:col-span-3">
          <button type="submit" :disabled="submitting" class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            {{ submitting ? 'Creating...' : 'Create P3MI Agency' }}
          </button>
        </div>
      </form>
    </section>
  </div>
</template>
