<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { ProductDto } from '@iblos/shared';
import { apiFetch } from '../../lib/api';
import { formatIdrDisplay, formatWibTimestamp } from '../../lib/formatters';
import { useAuthStore } from '../../stores/auth.store';

interface P3miAgencyOption {
  id: string;
  licenseNumber: string;
  companyName: string;
  isBlacklisted: boolean;
}

interface ApplicationProductSummary {
  id: string;
  code: string;
  name: string;
  destinationCountry: string;
  versionNumber: number;
  totalTenorMonths: number;
  gracePeriodMonths: number;
  interestRateMonthly: string;
  interestRateAnnual: string;
  instalmentCurrency: string;
}

interface ApplicationSummary {
  id: string;
  applicationNumber: string;
  productVersionId: string | null;
  product: ApplicationProductSummary | null;
  status: string;
  requestedLoanAmount: string;
  requestedTenorMonths: number;
  interestRateAnnual: string;
  migrantWorker: {
    id: string;
    fullName: string;
    siskop2miId: string;
    destinationCountry: string;
    jobSector: string;
    p3miCompanyName: string;
    documentCount: number;
    totalPlacementCostIdr: string;
  } | null;
  createdAt: string;
}

interface ApplicationDetailResponse {
  application: {
    id: string;
    applicationNumber: string;
    productVersionId: string | null;
    product: ApplicationProductSummary | null;
    status: string;
    requestedLoanAmount: string;
    requestedTenorMonths: number;
    interestRateAnnual: string;
    migrantWorker: {
      nik: string;
      fullName: string;
      birthPlace: string;
      birthDate: string;
      gender: 'MALE' | 'FEMALE';
      motherMaidenName: string;
      kkNumber: string;
      npwp: string | null;
      maritalStatus: 'SINGLE' | 'MARRIED' | 'DIVORCED' | 'WIDOWED';
      spouseNik: string | null;
      spouseName: string | null;
      phoneNumber: string;
      ktpAddress: string;
      siskop2miId: string;
      p3miCompanyId: string;
      placementContractNo: string;
      jobContractNo: string;
      destinationCountry: string;
      employerName: string;
      jobSector: 'FORMAL' | 'INFORMAL';
      jobRole: string;
      contractDurationMonths: number;
      monthlySalaryForeign: string;
      salaryCurrency: string;
      emergencyContactName: string;
      emergencyContactRel: 'SPOUSE' | 'PARENT' | 'SIBLING' | 'CHILD';
      emergencyContactPhone: string;
    } | null;
  };
}

interface ApplicationFormState {
  productVersionId: string;
  requestedLoanAmount: string;
  requestedTenorMonths: number;
  interestRateAnnual: string;
  nik: string;
  fullName: string;
  birthPlace: string;
  birthDate: string;
  gender: 'MALE' | 'FEMALE';
  motherMaidenName: string;
  kkNumber: string;
  maritalStatus: 'SINGLE' | 'MARRIED' | 'DIVORCED' | 'WIDOWED';
  spouseNik: string;
  spouseName: string;
  phoneNumber: string;
  ktpAddress: string;
  siskop2miId: string;
  p3miCompanyId: string;
  placementContractNo: string;
  jobContractNo: string;
  destinationCountry: string;
  employerName: string;
  jobSector: 'FORMAL' | 'INFORMAL';
  jobRole: string;
  contractDurationMonths: number;
  monthlySalaryForeign: string;
  salaryCurrency: string;
  emergencyContactName: string;
  emergencyContactRel: 'SPOUSE' | 'PARENT' | 'SIBLING' | 'CHILD';
  emergencyContactPhone: string;
}

function emptyForm(): ApplicationFormState {
  return {
    productVersionId: '',
    requestedLoanAmount: '45000000.00',
    requestedTenorMonths: 12,
    interestRateAnnual: '22.20',
    nik: '',
    fullName: '',
    birthPlace: '',
    birthDate: '1995-01-01',
    gender: 'FEMALE',
    motherMaidenName: '',
    kkNumber: '',
    maritalStatus: 'SINGLE',
    spouseNik: '',
    spouseName: '',
    phoneNumber: '',
    ktpAddress: '',
    siskop2miId: '',
    p3miCompanyId: '',
    placementContractNo: '',
    jobContractNo: '',
    destinationCountry: 'JP',
    employerName: '',
    jobSector: 'FORMAL',
    jobRole: '',
    contractDurationMonths: 36,
    monthlySalaryForeign: '180000.00',
    salaryCurrency: 'JPY',
    emergencyContactName: '',
    emergencyContactRel: 'PARENT',
    emergencyContactPhone: '',
  };
}

const auth = useAuthStore();
const applications = ref<ApplicationSummary[]>([]);
const agencies = ref<P3miAgencyOption[]>([]);
const activeProducts = ref<ProductDto[]>([]);
const loading = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);
const feedback = ref<string | null>(null);

const createForm = ref<ApplicationFormState>(emptyForm());
const editingId = ref<string | null>(null);
const editingNumber = ref('');
const editForm = ref<ApplicationFormState>(emptyForm());

const canCreate = computed(() => auth.hasPermission('batch_application:create'));
const canSubmitRac = computed(() => auth.hasPermission('verification_rac:execute'));

function findProductByVersionId(versionId: string): ProductDto | undefined {
  return activeProducts.value.find((p) => p.activeVersion?.id === versionId);
}

const selectedCreateProduct = computed(() => findProductByVersionId(createForm.value.productVersionId));
const selectedEditProduct = computed(() => findProductByVersionId(editForm.value.productVersionId));

function applyProductDefaults(form: ApplicationFormState, productVersionId: string): void {
  const product = findProductByVersionId(productVersionId);
  const v = product?.activeVersion;
  if (!product || !v) return;
  form.productVersionId = v.id;
  form.requestedTenorMonths = v.totalTenorMonths;
  form.interestRateAnnual = v.interestRateAnnual;
  form.destinationCountry = product.destinationCountry;
  if (v.plafondMode === 'FIXED_TIERS' && v.plafondTiers.length > 0) {
    form.requestedLoanAmount = v.plafondTiers[0]!.plafondAmount;
  } else {
    form.requestedLoanAmount = v.referencePlafond ?? v.minPlafond;
  }
}

async function loadData(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const [appsRes, agenciesRes, productsRes] = await Promise.all([
      apiFetch<{ applications: ApplicationSummary[] }>('/api/kur-pmi/applications'),
      apiFetch<{ agencies: P3miAgencyOption[] }>('/api/kur-pmi/agencies'),
      apiFetch<{ products: ProductDto[] }>('/api/products?activeOnly=true'),
    ]);
    applications.value = appsRes.applications;
    agencies.value = agenciesRes.agencies;
    activeProducts.value = productsRes.products;
    if (!createForm.value.productVersionId && activeProducts.value[0]?.activeVersion) {
      applyProductDefaults(createForm.value, activeProducts.value[0].activeVersion.id);
    }
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load KUR PMI applications';
  } finally {
    loading.value = false;
  }
}

async function startEdit(app: ApplicationSummary): Promise<void> {
  errorMessage.value = null;
  feedback.value = null;
  try {
    const detail = await apiFetch<ApplicationDetailResponse>(`/api/kur-pmi/applications/${app.id}`);
    const a = detail.application;
    const mw = a.migrantWorker;
    if (!mw) return;

    editingId.value = a.id;
    editingNumber.value = a.applicationNumber;
    editForm.value = {
      productVersionId: a.productVersionId ?? activeProducts.value[0]?.activeVersion?.id ?? '',
      requestedLoanAmount: a.requestedLoanAmount,
      requestedTenorMonths: a.requestedTenorMonths,
      interestRateAnnual: a.interestRateAnnual,
      nik: mw.nik,
      fullName: mw.fullName,
      birthPlace: mw.birthPlace,
      birthDate: mw.birthDate.slice(0, 10),
      gender: mw.gender,
      motherMaidenName: mw.motherMaidenName,
      kkNumber: mw.kkNumber,
      maritalStatus: mw.maritalStatus,
      spouseNik: mw.spouseNik ?? '',
      spouseName: mw.spouseName ?? '',
      phoneNumber: mw.phoneNumber,
      ktpAddress: mw.ktpAddress,
      siskop2miId: mw.siskop2miId,
      p3miCompanyId: mw.p3miCompanyId,
      placementContractNo: mw.placementContractNo,
      jobContractNo: mw.jobContractNo,
      destinationCountry: mw.destinationCountry,
      employerName: mw.employerName,
      jobSector: mw.jobSector,
      jobRole: mw.jobRole,
      contractDurationMonths: mw.contractDurationMonths,
      monthlySalaryForeign: mw.monthlySalaryForeign,
      salaryCurrency: mw.salaryCurrency,
      emergencyContactName: mw.emergencyContactName,
      emergencyContactRel: mw.emergencyContactRel,
      emergencyContactPhone: mw.emergencyContactPhone,
    };
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load application detail';
  }
}

function cancelEdit(): void {
  editingId.value = null;
  editingNumber.value = '';
  editForm.value = emptyForm();
}

function buildWorkerPayload(f: ApplicationFormState, includeIdentifiers: boolean) {
  return {
    ...(includeIdentifiers ? { nik: f.nik.trim(), siskop2miId: f.siskop2miId.trim() } : {}),
    fullName: f.fullName.trim(),
    birthPlace: f.birthPlace.trim(),
    birthDate: f.birthDate,
    gender: f.gender,
    motherMaidenName: f.motherMaidenName.trim(),
    kkNumber: f.kkNumber.trim(),
    maritalStatus: f.maritalStatus,
    spouseNik: f.maritalStatus === 'MARRIED' ? f.spouseNik.trim() : null,
    spouseName: f.maritalStatus === 'MARRIED' ? f.spouseName.trim() : null,
    phoneNumber: f.phoneNumber.trim(),
    ktpAddress: f.ktpAddress.trim(),
    p3miCompanyId: f.p3miCompanyId,
    placementContractNo: f.placementContractNo.trim(),
    jobContractNo: f.jobContractNo.trim(),
    destinationCountry: f.destinationCountry.trim().toUpperCase(),
    employerName: f.employerName.trim(),
    jobSector: f.jobSector,
    jobRole: f.jobRole.trim(),
    contractDurationMonths: Number(f.contractDurationMonths),
    monthlySalaryForeign: f.monthlySalaryForeign.trim(),
    salaryCurrency: f.salaryCurrency.trim().toUpperCase(),
    emergencyContactName: f.emergencyContactName.trim(),
    emergencyContactRel: f.emergencyContactRel,
    emergencyContactPhone: f.emergencyContactPhone.trim(),
  };
}

async function submitCreate(): Promise<void> {
  submitting.value = true;
  errorMessage.value = null;
  feedback.value = null;
  try {
    const f = createForm.value;
    const res = await apiFetch<{ application: { applicationNumber: string } }>(
      '/api/kur-pmi/applications',
      {
        method: 'POST',
        body: JSON.stringify({
          productVersionId: f.productVersionId,
          requestedLoanAmount: f.requestedLoanAmount.trim(),
          requestedTenorMonths: Number(f.requestedTenorMonths),
          interestRateAnnual: f.interestRateAnnual.trim(),
          migrantWorker: buildWorkerPayload(f, true),
        }),
      },
    );
    createForm.value = emptyForm();
    if (activeProducts.value[0]?.activeVersion) {
      applyProductDefaults(createForm.value, activeProducts.value[0].activeVersion.id);
    }
    feedback.value = `Created DRAFT KUR PMI application ${res.application.applicationNumber}.`;
    await loadData();
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to create KUR PMI application';
  } finally {
    submitting.value = false;
  }
}

async function submitEdit(): Promise<void> {
  if (!editingId.value) return;
  submitting.value = true;
  errorMessage.value = null;
  feedback.value = null;
  try {
    const f = editForm.value;
    await apiFetch(`/api/kur-pmi/applications/${editingId.value}`, {
      method: 'PATCH',
      body: JSON.stringify({
        productVersionId: f.productVersionId,
        requestedLoanAmount: f.requestedLoanAmount.trim(),
        requestedTenorMonths: Number(f.requestedTenorMonths),
        interestRateAnnual: f.interestRateAnnual.trim(),
        migrantWorker: buildWorkerPayload(f, false),
      }),
    });
    const appNo = editingNumber.value;
    cancelEdit();
    feedback.value = `Updated DRAFT application ${appNo}.`;
    await loadData();
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to update application';
  } finally {
    submitting.value = false;
  }
}

async function submitForVerification(app: ApplicationSummary): Promise<void> {
  submitting.value = true;
  errorMessage.value = null;
  feedback.value = null;
  try {
    await apiFetch(`/api/kur-pmi/applications/${app.id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ remarks: 'Submitted for SLIK OJK and SISKOP2MI verification' }),
    });
    feedback.value = `Submitted ${app.applicationNumber} to UNDER_REVIEW_SLIK and queued verification jobs.`;
    await loadData();
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Submission blocked';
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
      <h2 class="text-2xl font-bold text-slate-900">KUR PMI Loan Applications &amp; CPMI Profiles</h2>
      <p class="text-sm text-slate-500">
        Manage Pre-Departure Loan applications (<code class="font-mono">loan_applications</code> &amp; <code class="font-mono">cpmi_profiles</code>) with atomic state transitions.
      </p>
    </header>

    <p v-if="errorMessage" class="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ errorMessage }}</p>
    <p v-if="feedback" class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{{ feedback }}</p>

    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Configured KUR PMI Applications</h3>
      <div v-if="loading" class="mt-3 text-sm text-slate-500">Loading applications...</div>
      <div v-else-if="applications.length === 0" class="mt-3 text-sm text-slate-500">
        No KUR PMI applications yet. Create one below.
      </div>
      <div v-else class="mt-4 overflow-x-auto">
        <table class="min-w-full divide-y divide-slate-200 text-sm">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th class="px-4 py-2">Application #</th>
              <th class="px-4 py-2">Product</th>
              <th class="px-4 py-2">CPMI Name / SISKOP2MI</th>
              <th class="px-4 py-2">Loan / Tenor</th>
              <th class="px-4 py-2">Placement</th>
              <th class="px-4 py-2">Docs / Cost</th>
              <th class="px-4 py-2">Status</th>
              <th class="px-4 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr
              v-for="app in applications"
              :key="app.id"
              :class="editingId === app.id ? 'bg-indigo-50/60' : ''"
            >
              <td class="px-4 py-2.5">
                <div class="font-mono text-xs font-semibold text-slate-800">{{ app.applicationNumber }}</div>
                <div class="text-[11px] text-slate-400">{{ formatWibTimestamp(app.createdAt) }}</div>
              </td>
              <td class="px-4 py-2.5 text-xs">
                <template v-if="app.product">
                  <div class="font-semibold text-slate-800">{{ app.product.name }}</div>
                  <div class="font-mono text-[11px] text-slate-500">
                    {{ app.product.code }} · v{{ app.product.versionNumber }}
                  </div>
                </template>
                <span v-else class="text-slate-400">—</span>
              </td>
              <td class="px-4 py-2.5">
                <div class="font-medium text-slate-800">{{ app.migrantWorker?.fullName ?? '—' }}</div>
                <div class="font-mono text-xs text-slate-500">{{ app.migrantWorker?.siskop2miId ?? '—' }}</div>
              </td>
              <td class="px-4 py-2.5">
                <div class="font-semibold text-slate-800">{{ formatIdrDisplay(app.requestedLoanAmount) }}</div>
                <div class="text-xs text-slate-500">{{ app.requestedTenorMonths }} mo @ {{ app.interestRateAnnual }}%</div>
              </td>
              <td class="px-4 py-2.5 text-xs text-slate-600">
                <div>{{ app.migrantWorker?.destinationCountry }} · {{ app.migrantWorker?.jobSector }}</div>
                <div class="text-slate-400">{{ app.migrantWorker?.p3miCompanyName }}</div>
              </td>
              <td class="px-4 py-2.5 text-xs text-slate-600">
                <div>{{ app.migrantWorker?.documentCount ?? 0 }} docs</div>
                <div>{{ formatIdrDisplay(app.migrantWorker?.totalPlacementCostIdr ?? '0.00') }}</div>
              </td>
              <td class="px-4 py-2.5">
                <span class="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-700">
                  {{ app.status }}
                </span>
              </td>
              <td class="px-4 py-2.5 text-right space-x-1">
                <router-link
                  v-if="app.productVersionId"
                  :to="{
                    path: '/backoffice/simulator',
                    query: {
                      productVersionId: app.productVersionId,
                      plafond: app.requestedLoanAmount,
                    },
                  }"
                  class="inline-block rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Simulate
                </router-link>
                <button
                  v-if="canCreate && app.status === 'DRAFT'"
                  type="button"
                  class="rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  @click="startEdit(app)"
                >
                  Edit
                </button>
                <button
                  v-if="canSubmitRac && app.status === 'DRAFT'"
                  type="button"
                  class="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                  @click="submitForVerification(app)"
                >
                  Submit
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- EDIT DRAFT APPLICATION -->
    <section
      v-if="canCreate && editingId"
      class="rounded-xl border-2 border-indigo-200 bg-white p-5 shadow-sm"
    >
      <div class="flex items-center justify-between">
        <h3 class="text-base font-semibold text-slate-900">
          Edit DRAFT Application: <span class="font-mono text-indigo-700">{{ editingNumber }}</span>
        </h3>
        <button type="button" class="rounded-md px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100" @click="cancelEdit">
          Cancel
        </button>
      </div>
      <form class="mt-4 grid gap-4 md:grid-cols-4" @submit.prevent="submitEdit">
        <div class="md:col-span-2">
          <label class="block text-xs font-medium text-slate-700">PDL Product (Active Version)</label>
          <select
            v-model="editForm.productVersionId"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            @change="applyProductDefaults(editForm, editForm.productVersionId)"
          >
            <option value="">Select Product...</option>
            <option
              v-for="prod in activeProducts"
              :key="prod.id"
              :value="prod.activeVersion?.id"
            >
              {{ prod.name }} ({{ prod.code }} v{{ prod.activeVersion?.versionNumber }} · {{ prod.activeVersion?.interestRateMonthly }}%/mo)
            </option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Loan Amount (IDR)</label>
          <select
            v-if="selectedEditProduct?.activeVersion?.plafondMode === 'FIXED_TIERS'"
            v-model="editForm.requestedLoanAmount"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm"
          >
            <option
              v-for="tier in selectedEditProduct.activeVersion.plafondTiers"
              :key="tier.id"
              :value="tier.plafondAmount"
            >
              {{ formatIdrDisplay(tier.plafondAmount) }} (CB {{ formatIdrDisplay(tier.cashbackAmount) }})
            </option>
          </select>
          <input v-else v-model="editForm.requestedLoanAmount" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Tenor (Months)</label>
          <input v-model.number="editForm.requestedTenorMonths" type="number" min="1" max="60" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Annual Rate (% from Product)</label>
          <input :value="editForm.interestRateAnnual" disabled class="mt-1 w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-600" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">P3MI Agency</label>
          <select v-model="editForm.p3miCompanyId" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option v-for="ag in agencies" :key="ag.id" :value="ag.id">
              {{ ag.companyName }} {{ ag.isBlacklisted ? '(BLACKLISTED)' : '' }}
            </option>
          </select>
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">NIK (Read-only)</label>
          <input :value="editForm.nik" disabled class="mt-1 w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-600" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Full Name</label>
          <input v-model="editForm.fullName" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Phone Number</label>
          <input v-model="editForm.phoneNumber" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Destination (ISO-2)</label>
          <input v-model="editForm.destinationCountry" maxlength="2" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm uppercase" />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">Employer Name</label>
          <input v-model="editForm.employerName" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Job Role</label>
          <input v-model="editForm.jobRole" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Contract Duration (mo)</label>
          <input v-model.number="editForm.contractDurationMonths" type="number" min="6" max="60" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Monthly Salary (Foreign)</label>
          <input v-model="editForm.monthlySalaryForeign" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>

        <div class="flex gap-2 md:col-span-4">
          <button type="submit" :disabled="submitting" class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            {{ submitting ? 'Saving...' : 'Save Application Changes' }}
          </button>
          <button type="button" class="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" @click="cancelEdit">
            Cancel
          </button>
        </div>
      </form>
    </section>

    <!-- CREATE NEW KUR PMI APPLICATION -->
    <section v-if="canCreate" class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Create New KUR PMI Application (DRAFT)</h3>
      <form class="mt-4 grid gap-4 md:grid-cols-4" @submit.prevent="submitCreate">
        <div class="md:col-span-2">
          <label class="block text-xs font-medium text-slate-700">PDL Product (Active Version)</label>
          <select
            v-model="createForm.productVersionId"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            @change="applyProductDefaults(createForm, createForm.productVersionId)"
          >
            <option value="">Select Product...</option>
            <option
              v-for="prod in activeProducts"
              :key="prod.id"
              :value="prod.activeVersion?.id"
            >
              {{ prod.name }} ({{ prod.code }} v{{ prod.activeVersion?.versionNumber }} · {{ prod.activeVersion?.interestRateMonthly }}%/mo)
            </option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Requested Loan (IDR)</label>
          <select
            v-if="selectedCreateProduct?.activeVersion?.plafondMode === 'FIXED_TIERS'"
            v-model="createForm.requestedLoanAmount"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm"
          >
            <option
              v-for="tier in selectedCreateProduct.activeVersion.plafondTiers"
              :key="tier.id"
              :value="tier.plafondAmount"
            >
              {{ formatIdrDisplay(tier.plafondAmount) }} (CB {{ formatIdrDisplay(tier.cashbackAmount) }})
            </option>
          </select>
          <input v-else v-model="createForm.requestedLoanAmount" placeholder="45000000.00" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Tenor (Months)</label>
          <input v-model.number="createForm.requestedTenorMonths" type="number" min="1" max="60" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Annual Interest (% from Product)</label>
          <input :value="createForm.interestRateAnnual" disabled class="mt-1 w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-600" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">P3MI Agency</label>
          <select v-model="createForm.p3miCompanyId" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select P3MI...</option>
            <option v-for="ag in agencies" :key="ag.id" :value="ag.id">
              {{ ag.companyName }} {{ ag.isBlacklisted ? '(BLACKLISTED)' : '' }}
            </option>
          </select>
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">NIK (16 digits)</label>
          <input v-model="createForm.nik" maxlength="16" placeholder="3578011205950001" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Full Name</label>
          <input v-model="createForm.fullName" placeholder="Siti Aminah" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Birth Place</label>
          <input v-model="createForm.birthPlace" placeholder="Surabaya" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Birth Date</label>
          <input v-model="createForm.birthDate" type="date" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">Gender</label>
          <select v-model="createForm.gender" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="FEMALE">FEMALE</option>
            <option value="MALE">MALE</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Mother's Maiden Name</label>
          <input v-model="createForm.motherMaidenName" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">KK Number (16 digits)</label>
          <input v-model="createForm.kkNumber" maxlength="16" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Marital Status</label>
          <select v-model="createForm.maritalStatus" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="SINGLE">SINGLE</option>
            <option value="MARRIED">MARRIED</option>
            <option value="DIVORCED">DIVORCED</option>
            <option value="WIDOWED">WIDOWED</option>
          </select>
        </div>

        <template v-if="createForm.maritalStatus === 'MARRIED'">
          <div>
            <label class="block text-xs font-medium text-slate-700">Spouse NIK (16 digits)</label>
            <input v-model="createForm.spouseNik" maxlength="16" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-700">Spouse Name</label>
            <input v-model="createForm.spouseName" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
          </div>
        </template>

        <div>
          <label class="block text-xs font-medium text-slate-700">Phone Number</label>
          <input v-model="createForm.phoneNumber" placeholder="+6281234567890" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">SISKOP2MI ID</label>
          <input v-model="createForm.siskop2miId" placeholder="SISKOP-2026-0001" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div class="md:col-span-2">
          <label class="block text-xs font-medium text-slate-700">KTP Address</label>
          <input v-model="createForm.ktpAddress" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">Placement Contract No</label>
          <input v-model="createForm.placementContractNo" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Job Contract No</label>
          <input v-model="createForm.jobContractNo" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Destination (ISO-2)</label>
          <input v-model="createForm.destinationCountry" maxlength="2" placeholder="JP" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm uppercase" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Employer Name</label>
          <input v-model="createForm.employerName" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">Job Sector</label>
          <select v-model="createForm.jobSector" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="FORMAL">FORMAL</option>
            <option value="INFORMAL">INFORMAL</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Job Role</label>
          <input v-model="createForm.jobRole" placeholder="Caregiver" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Contract Duration (mo)</label>
          <input v-model.number="createForm.contractDurationMonths" type="number" min="6" max="60" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-xs font-medium text-slate-700">Salary</label>
            <input v-model="createForm.monthlySalaryForeign" required class="mt-1 w-full rounded-md border border-slate-300 px-2 py-2 font-mono text-sm" />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-700">Currency</label>
            <input v-model="createForm.salaryCurrency" maxlength="3" placeholder="JPY" required class="mt-1 w-full rounded-md border border-slate-300 px-2 py-2 font-mono text-sm uppercase" />
          </div>
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">Emergency Contact Name</label>
          <input v-model="createForm.emergencyContactName" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Emergency Relation</label>
          <select v-model="createForm.emergencyContactRel" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="PARENT">PARENT</option>
            <option value="SPOUSE">SPOUSE</option>
            <option value="SIBLING">SIBLING</option>
            <option value="CHILD">CHILD</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Emergency Phone</label>
          <input v-model="createForm.emergencyContactPhone" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div class="md:col-span-4">
          <button type="submit" :disabled="submitting" class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            {{ submitting ? 'Creating...' : 'Create DRAFT Application' }}
          </button>
        </div>
      </form>
    </section>
  </div>
</template>
