<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { apiFetch } from '../../lib/api';
import { formatIdrDisplay } from '../../lib/formatters';
import { useAuthStore } from '../../stores/auth.store';

const COST_CATEGORIES = [
  'MEDICAL_CHECKUP',
  'TRAINING_CERTIFICATION',
  'PASSPORT_VISA',
  'AIRFARE_TICKET',
  'INSURANCE_BPJS',
  'AGENCY_SERVICE_FEE',
  'OTHER',
] as const;

interface CostItemRecord {
  id: string;
  category: string;
  description: string;
  amountIdr: string;
  isVerified: boolean;
  migrantWorker: {
    id: string;
    fullName: string;
    loanApplication: { id: string; applicationNumber: string; status: string };
  };
}

interface ApplicationOption {
  id: string;
  applicationNumber: string;
  migrantWorker: { fullName: string } | null;
}

const auth = useAuthStore();
const costItems = ref<CostItemRecord[]>([]);
const applications = ref<ApplicationOption[]>([]);
const loading = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);
const feedback = ref<string | null>(null);

// Create form
const newApplicationId = ref('');
const newCategory = ref<string>('MEDICAL_CHECKUP');
const newDescription = ref('');
const newAmountIdr = ref('');
const newIsVerified = ref(false);

// Edit form
const editingId = ref<string | null>(null);
const editLabel = ref('');
const editCategory = ref<string>('MEDICAL_CHECKUP');
const editDescription = ref('');
const editAmountIdr = ref('');
const editIsVerified = ref(false);

const canEdit = computed(() => auth.hasPermission('batch_application:create'));

async function loadData(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const [costsRes, appsRes] = await Promise.all([
      apiFetch<{ costItems: CostItemRecord[] }>('/api/kur-pmi/cost-items'),
      apiFetch<{ applications: ApplicationOption[] }>('/api/kur-pmi/applications'),
    ]);
    costItems.value = costsRes.costItems;
    applications.value = appsRes.applications;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load placement cost items';
  } finally {
    loading.value = false;
  }
}

function startEdit(item: CostItemRecord): void {
  errorMessage.value = null;
  feedback.value = null;
  editingId.value = item.id;
  editLabel.value = `${item.migrantWorker.loanApplication.applicationNumber} · ${item.category}`;
  editCategory.value = item.category;
  editDescription.value = item.description;
  editAmountIdr.value = item.amountIdr;
  editIsVerified.value = item.isVerified;
}

function cancelEdit(): void {
  editingId.value = null;
  editLabel.value = '';
}

async function submitEdit(): Promise<void> {
  if (!editingId.value) return;
  submitting.value = true;
  errorMessage.value = null;
  feedback.value = null;
  try {
    await apiFetch(`/api/kur-pmi/cost-items/${editingId.value}`, {
      method: 'PATCH',
      body: JSON.stringify({
        category: editCategory.value,
        description: editDescription.value.trim(),
        amountIdr: editAmountIdr.value.trim(),
        isVerified: editIsVerified.value,
      }),
    });
    const label = editLabel.value;
    cancelEdit();
    feedback.value = `Updated cost item (${label}).`;
    await loadData();
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to update cost item';
  } finally {
    submitting.value = false;
  }
}

async function submitCreate(): Promise<void> {
  submitting.value = true;
  errorMessage.value = null;
  feedback.value = null;
  try {
    await apiFetch(`/api/kur-pmi/applications/${newApplicationId.value}/cost-items`, {
      method: 'POST',
      body: JSON.stringify({
        category: newCategory.value,
        description: newDescription.value.trim(),
        amountIdr: newAmountIdr.value.trim(),
        isVerified: newIsVerified.value,
      }),
    });
    newDescription.value = '';
    newAmountIdr.value = '';
    newIsVerified.value = false;
    feedback.value = `Added ${newCategory.value} cost item.`;
    await loadData();
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to add cost item';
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
      <h2 class="text-2xl font-bold text-slate-900">Placement Cost Structures</h2>
      <p class="text-sm text-slate-500">
        Itemized IDR pre-departure placement costs (<code class="font-mono">cpmi_cost_structures</code>) validated with <code class="font-mono">decimal.js</code>.
      </p>
    </header>

    <p v-if="errorMessage" class="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ errorMessage }}</p>
    <p v-if="feedback" class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{{ feedback }}</p>

    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Configured Placement Cost Items</h3>
      <div v-if="loading" class="mt-3 text-sm text-slate-500">Loading cost items...</div>
      <div v-else-if="costItems.length === 0" class="mt-3 text-sm text-slate-500">No placement cost items recorded yet.</div>
      <div v-else class="mt-4 overflow-x-auto">
        <table class="min-w-full divide-y divide-slate-200 text-sm">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th class="px-4 py-2">Application / CPMI</th>
              <th class="px-4 py-2">Category</th>
              <th class="px-4 py-2">Description</th>
              <th class="px-4 py-2">Amount (IDR)</th>
              <th class="px-4 py-2">Verified</th>
              <th v-if="canEdit" class="px-4 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr
              v-for="item in costItems"
              :key="item.id"
              :class="editingId === item.id ? 'bg-indigo-50/60' : ''"
            >
              <td class="px-4 py-2.5">
                <div class="font-mono text-xs font-semibold text-slate-800">
                  {{ item.migrantWorker.loanApplication.applicationNumber }}
                </div>
                <div class="text-xs text-slate-500">{{ item.migrantWorker.fullName }}</div>
              </td>
              <td class="px-4 py-2.5 font-mono text-xs text-slate-700">{{ item.category }}</td>
              <td class="px-4 py-2.5 text-slate-700">{{ item.description }}</td>
              <td class="px-4 py-2.5 font-semibold text-slate-800">{{ formatIdrDisplay(item.amountIdr) }}</td>
              <td class="px-4 py-2.5">
                <span
                  :class="item.isVerified ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'"
                  class="rounded-full px-2.5 py-0.5 text-xs font-medium"
                >
                  {{ item.isVerified ? 'VERIFIED' : 'UNVERIFIED' }}
                </span>
              </td>
              <td v-if="canEdit" class="px-4 py-2.5 text-right">
                <button
                  type="button"
                  class="rounded-md border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  @click="startEdit(item)"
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
          Edit Cost Item: <span class="font-mono text-indigo-700">{{ editLabel }}</span>
        </h3>
        <button type="button" class="rounded-md px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100" @click="cancelEdit">
          Cancel
        </button>
      </div>
      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitEdit">
        <div>
          <label class="block text-xs font-medium text-slate-700">Category</label>
          <select v-model="editCategory" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm">
            <option v-for="cat in COST_CATEGORIES" :key="cat" :value="cat">{{ cat }}</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Description</label>
          <input v-model="editDescription" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Amount (IDR fixed-point)</label>
          <input v-model="editAmountIdr" placeholder="2500000.00" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div class="flex items-center gap-2 md:col-span-3">
          <input id="editCostVerified" v-model="editIsVerified" type="checkbox" />
          <label for="editCostVerified" class="text-xs font-medium text-slate-700">Verified against receipt</label>
        </div>
        <div class="flex gap-2 md:col-span-3">
          <button type="submit" :disabled="submitting" class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            Save Cost Item
          </button>
          <button type="button" class="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" @click="cancelEdit">
            Cancel
          </button>
        </div>
      </form>
    </section>

    <section v-if="canEdit" class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Add New Placement Cost Item</h3>
      <form class="mt-4 grid gap-4 md:grid-cols-4" @submit.prevent="submitCreate">
        <div>
          <label class="block text-xs font-medium text-slate-700">Loan Application</label>
          <select v-model="newApplicationId" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select application...</option>
            <option v-for="app in applications" :key="app.id" :value="app.id">
              {{ app.applicationNumber }} — {{ app.migrantWorker?.fullName }}
            </option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Category</label>
          <select v-model="newCategory" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm">
            <option v-for="cat in COST_CATEGORIES" :key="cat" :value="cat">{{ cat }}</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Description</label>
          <input v-model="newDescription" placeholder="Medical checkup fee" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Amount (IDR)</label>
          <input v-model="newAmountIdr" placeholder="1500000.00" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div class="flex items-center gap-2 md:col-span-4">
          <input id="newCostVerified" v-model="newIsVerified" type="checkbox" />
          <label for="newCostVerified" class="text-xs font-medium text-slate-700">Verified against receipt</label>
        </div>
        <div class="md:col-span-4">
          <button type="submit" :disabled="submitting" class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            Add Cost Item
          </button>
        </div>
      </form>
    </section>
  </div>
</template>
