<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { apiFetch } from '../../lib/api';
import { useAuthStore } from '../../stores/auth.store';

const DOCUMENT_TYPES = [
  'E_KTP',
  'KK',
  'MARRIAGE_CERT',
  'DIVORCE_CERT',
  'SPOUSE_DEATH_CERT',
  'SPOUSE_E_KTP',
  'NPWP',
  'PASSPORT',
  'WORK_VISA',
  'PLACEMENT_CONTRACT',
  'JOB_CONTRACT',
  'MEDICAL_CERT',
  'COMPETENCY_CERT',
  'BP3MI_RECOMMENDATION',
  'BPJS_TK_POLICY',
] as const;

interface DocumentRecord {
  id: string;
  documentType: string;
  documentNumber: string | null;
  fileUrl: string;
  mimeType: string;
  fileSizeBytes: number;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';
  rejectionReason: string | null;
  expiresAt: string | null;
  migrantWorker: {
    id: string;
    fullName: string;
    siskop2miId: string;
    loanApplication: { id: string; applicationNumber: string; status: string };
  };
}

interface ApplicationOption {
  id: string;
  applicationNumber: string;
  migrantWorker: { fullName: string } | null;
}

const auth = useAuthStore();
const documents = ref<DocumentRecord[]>([]);
const applications = ref<ApplicationOption[]>([]);
const loading = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);
const feedback = ref<string | null>(null);

// Create / upsert document
const newApplicationId = ref('');
const newDocumentType = ref<string>('E_KTP');
const newDocumentNumber = ref('');
const newFileUrl = ref('');
const newMimeType = ref('application/pdf');
const newFileSizeBytes = ref(102400);
const newExpiresAt = ref('');

// Edit document
const editingDocId = ref<string | null>(null);
const editDocLabel = ref('');
const editDocumentNumber = ref('');
const editFileUrl = ref('');
const editMimeType = ref('application/pdf');
const editFileSizeBytes = ref(102400);
const editExpiresAt = ref('');

const canCreate = computed(() => auth.hasPermission('batch_application:create'));
const canVerify = computed(() => auth.hasPermission('verification_rac:execute'));

async function loadData(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const [docsRes, appsRes] = await Promise.all([
      apiFetch<{ documents: DocumentRecord[] }>('/api/kur-pmi/documents'),
      apiFetch<{ applications: ApplicationOption[] }>('/api/kur-pmi/applications'),
    ]);
    documents.value = docsRes.documents;
    applications.value = appsRes.applications;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load CPMI documents';
  } finally {
    loading.value = false;
  }
}

function startEdit(doc: DocumentRecord): void {
  errorMessage.value = null;
  feedback.value = null;
  editingDocId.value = doc.id;
  editDocLabel.value = `${doc.migrantWorker.loanApplication.applicationNumber} · ${doc.documentType}`;
  editDocumentNumber.value = doc.documentNumber ?? '';
  editFileUrl.value = doc.fileUrl;
  editMimeType.value = doc.mimeType;
  editFileSizeBytes.value = doc.fileSizeBytes;
  editExpiresAt.value = doc.expiresAt ? doc.expiresAt.slice(0, 10) : '';
}

function cancelEdit(): void {
  editingDocId.value = null;
  editDocLabel.value = '';
}

async function submitEdit(): Promise<void> {
  if (!editingDocId.value) return;
  submitting.value = true;
  errorMessage.value = null;
  feedback.value = null;
  try {
    await apiFetch(`/api/kur-pmi/documents/${editingDocId.value}`, {
      method: 'PATCH',
      body: JSON.stringify({
        documentNumber: editDocumentNumber.value.trim() || null,
        fileUrl: editFileUrl.value.trim(),
        mimeType: editMimeType.value.trim(),
        fileSizeBytes: Number(editFileSizeBytes.value),
        expiresAt: editExpiresAt.value || null,
      }),
    });
    const label = editDocLabel.value;
    cancelEdit();
    feedback.value = `Updated document ${label}.`;
    await loadData();
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to update document';
  } finally {
    submitting.value = false;
  }
}

async function submitCreate(): Promise<void> {
  submitting.value = true;
  errorMessage.value = null;
  feedback.value = null;
  try {
    await apiFetch(`/api/kur-pmi/applications/${newApplicationId.value}/documents`, {
      method: 'PUT',
      body: JSON.stringify({
        documentType: newDocumentType.value,
        documentNumber: newDocumentNumber.value.trim() || null,
        fileUrl: newFileUrl.value.trim(),
        mimeType: newMimeType.value.trim(),
        fileSizeBytes: Number(newFileSizeBytes.value),
        expiresAt: newExpiresAt.value || null,
      }),
    });
    newDocumentNumber.value = '';
    newFileUrl.value = '';
    newExpiresAt.value = '';
    feedback.value = `Saved ${newDocumentType.value} document.`;
    await loadData();
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to save document';
  } finally {
    submitting.value = false;
  }
}

async function verifyDoc(doc: DocumentRecord, status: 'VERIFIED' | 'REJECTED'): Promise<void> {
  submitting.value = true;
  errorMessage.value = null;
  feedback.value = null;
  try {
    await apiFetch(
      `/api/kur-pmi/applications/${doc.migrantWorker.loanApplication.id}/documents/${doc.id}/verify`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          verificationStatus: status,
          ...(status === 'REJECTED' ? { rejectionReason: 'Rejected during document verification' } : {}),
        }),
      },
    );
    feedback.value = `Marked ${doc.documentType} as ${status}.`;
    await loadData();
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Verification failed';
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
      <h2 class="text-2xl font-bold text-slate-900">CPMI Documents &amp; Verification</h2>
      <p class="text-sm text-slate-500">
        Manage mandatory civil, regulatory, and placement documents (<code class="font-mono">cpmi_documents</code>).
      </p>
    </header>

    <p v-if="errorMessage" class="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ errorMessage }}</p>
    <p v-if="feedback" class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{{ feedback }}</p>

    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Configured CPMI Documents</h3>
      <div v-if="loading" class="mt-3 text-sm text-slate-500">Loading documents...</div>
      <div v-else-if="documents.length === 0" class="mt-3 text-sm text-slate-500">No documents uploaded yet.</div>
      <div v-else class="mt-4 overflow-x-auto">
        <table class="min-w-full divide-y divide-slate-200 text-sm">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th class="px-4 py-2">Application / CPMI</th>
              <th class="px-4 py-2">Document Type</th>
              <th class="px-4 py-2">Number / File</th>
              <th class="px-4 py-2">Status</th>
              <th class="px-4 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr
              v-for="doc in documents"
              :key="doc.id"
              :class="editingDocId === doc.id ? 'bg-indigo-50/60' : ''"
            >
              <td class="px-4 py-2.5">
                <div class="font-mono text-xs font-semibold text-slate-800">
                  {{ doc.migrantWorker.loanApplication.applicationNumber }}
                </div>
                <div class="text-xs text-slate-500">{{ doc.migrantWorker.fullName }}</div>
              </td>
              <td class="px-4 py-2.5 font-mono text-xs font-semibold text-slate-700">{{ doc.documentType }}</td>
              <td class="px-4 py-2.5 text-xs text-slate-600">
                <div>{{ doc.documentNumber || '—' }}</div>
                <a :href="doc.fileUrl" target="_blank" class="text-indigo-600 hover:underline">{{ doc.mimeType }}</a>
              </td>
              <td class="px-4 py-2.5">
                <span class="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-700">
                  {{ doc.verificationStatus }}
                </span>
              </td>
              <td class="px-4 py-2.5 text-right space-x-1">
                <button
                  v-if="canCreate"
                  type="button"
                  class="rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  @click="startEdit(doc)"
                >
                  Edit
                </button>
                <button
                  v-if="canVerify && doc.verificationStatus === 'PENDING'"
                  type="button"
                  class="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                  @click="verifyDoc(doc, 'VERIFIED')"
                >
                  Verify
                </button>
                <button
                  v-if="canVerify && doc.verificationStatus === 'PENDING'"
                  type="button"
                  class="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                  @click="verifyDoc(doc, 'REJECTED')"
                >
                  Reject
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section
      v-if="canCreate && editingDocId"
      class="rounded-xl border-2 border-indigo-200 bg-white p-5 shadow-sm"
    >
      <div class="flex items-center justify-between">
        <h3 class="text-base font-semibold text-slate-900">
          Edit Document: <span class="font-mono text-indigo-700">{{ editDocLabel }}</span>
        </h3>
        <button type="button" class="rounded-md px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100" @click="cancelEdit">
          Cancel
        </button>
      </div>
      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitEdit">
        <div>
          <label class="block text-xs font-medium text-slate-700">Document Number</label>
          <input v-model="editDocumentNumber" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div class="md:col-span-2">
          <label class="block text-xs font-medium text-slate-700">File URL</label>
          <input v-model="editFileUrl" type="url" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">MIME Type</label>
          <input v-model="editMimeType" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">File Size (Bytes)</label>
          <input v-model.number="editFileSizeBytes" type="number" min="1" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Expires At</label>
          <input v-model="editExpiresAt" type="date" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div class="flex gap-2 md:col-span-3">
          <button type="submit" :disabled="submitting" class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            Save Document Changes
          </button>
          <button type="button" class="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" @click="cancelEdit">
            Cancel
          </button>
        </div>
      </form>
    </section>

    <section v-if="canCreate" class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Add / Upsert CPMI Document</h3>
      <form class="mt-4 grid gap-4 md:grid-cols-3" @submit.prevent="submitCreate">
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
          <label class="block text-xs font-medium text-slate-700">Document Type</label>
          <select v-model="newDocumentType" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm">
            <option v-for="dt in DOCUMENT_TYPES" :key="dt" :value="dt">{{ dt }}</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Document Number</label>
          <input v-model="newDocumentNumber" placeholder="Optional" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div class="md:col-span-2">
          <label class="block text-xs font-medium text-slate-700">File URL</label>
          <input v-model="newFileUrl" type="url" placeholder="https://storage.iblos.co.id/docs/ktp.pdf" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">MIME Type</label>
          <input v-model="newMimeType" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">File Size (Bytes)</label>
          <input v-model.number="newFileSizeBytes" type="number" min="1" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Expires At (Optional)</label>
          <input v-model="newExpiresAt" type="date" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div class="md:col-span-3">
          <button type="submit" :disabled="submitting" class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            Save Document
          </button>
        </div>
      </form>
    </section>
  </div>
</template>
