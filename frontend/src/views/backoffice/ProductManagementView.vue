<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type {
  CorporateGuaranteeType,
  InsurancePricingMode,
  InterestCalculationMethod,
  PlafondMode,
  ProductDto,
  ProductVersionStatus,
} from '@iblos/shared';
import { apiFetch } from '../../lib/api';
import { formatIdrDisplay } from '../../lib/formatters';
import { useAuthStore } from '../../stores/auth.store';

interface TierRow {
  plafondAmount: string;
  cashbackAmount: string;
}

interface ProductFormState {
  code: string;
  name: string;
  destinationCountry: string;
  isActive: boolean;
  status: ProductVersionStatus;
  effectiveFromDate: string;
  plafondMode: PlafondMode;
  minPlafond: string;
  maxPlafond: string;
  referencePlafond: string;
  totalTenorMonths: number;
  gracePeriodMonths: number;
  principalInstalments: number;
  interestMethod: InterestCalculationMethod;
  interestRateMonthly: string;
  interestRateAnnual: string;
  adminFeePct: string;
  provisiAmount: string;
  insurancePricingMode: InsurancePricingMode;
  insuranceFlatAmount: string;
  instalmentCurrency: string;
  settlementCurrency: string;
  requiresFxConvert: boolean;
  guaranteeType: CorporateGuaranteeType;
  guaranteeCoveragePct: string;
  avalisTriggerDpd: string;
  partnerCollectionFeeIdr: string;
  partnerCollectionPayee: string;
  latePenaltyDailyPct: string;
  latePenaltyMonthlyPct: string;
  latePenaltyPolicyRef: string;
  complianceRemarks: string;
  plafondTiers: TierRow[];
  makerRemarks: string;
}

function defaultProductForm(): ProductFormState {
  const today = new Date().toISOString().slice(0, 10);
  return {
    code: '',
    name: '',
    destinationCountry: 'JP',
    isActive: true,
    status: 'ACTIVE',
    effectiveFromDate: today,
    plafondMode: 'RANGE',
    minPlafond: '15000000.00',
    maxPlafond: '85000000.00',
    referencePlafond: '45000000.00',
    totalTenorMonths: 12,
    gracePeriodMonths: 3,
    principalInstalments: 9,
    interestMethod: 'FLAT_MONTHLY',
    interestRateMonthly: '1.85',
    interestRateAnnual: '22.20',
    adminFeePct: '2.00',
    provisiAmount: '0.00',
    insurancePricingMode: 'AGE_BANDED_TABLE',
    insuranceFlatAmount: '0.00',
    instalmentCurrency: 'IDR',
    settlementCurrency: 'IDR',
    requiresFxConvert: false,
    guaranteeType: 'NONE',
    guaranteeCoveragePct: '0.00',
    avalisTriggerDpd: '',
    partnerCollectionFeeIdr: '0.00',
    partnerCollectionPayee: '',
    latePenaltyDailyPct: '',
    latePenaltyMonthlyPct: '',
    latePenaltyPolicyRef: 'SECTION_10_STD',
    complianceRemarks: '',
    plafondTiers: [],
    makerRemarks: '',
  };
}

const auth = useAuthStore();
const products = ref<ProductDto[]>([]);
const loading = ref(false);
const submitting = ref(false);
const errorMessage = ref<string | null>(null);
const submitFeedback = ref<string | null>(null);

const createForm = ref<ProductFormState>(defaultProductForm());
const editingProductId = ref<string | null>(null);
const editForm = ref<ProductFormState>(defaultProductForm());

const canManageProducts = computed(
  () => auth.hasPermission('product:manage') || auth.hasPermission('rbac_role:manage'),
);

async function loadProducts(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const res = await apiFetch<{ products: ProductDto[] }>('/api/products');
    products.value = res.products;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load products';
  } finally {
    loading.value = false;
  }
}

function syncPrincipalInstalments(form: ProductFormState): void {
  const computedInstalments = form.totalTenorMonths - form.gracePeriodMonths;
  if (computedInstalments >= 1) {
    form.principalInstalments = computedInstalments;
  }
}

function addTierRow(form: ProductFormState): void {
  form.plafondTiers.push({ plafondAmount: '35000000.00', cashbackAmount: '0.00' });
}

function removeTierRow(form: ProductFormState, index: number): void {
  form.plafondTiers.splice(index, 1);
}

function buildVersionPayload(form: ProductFormState) {
  return {
    status: form.status,
    effectiveFrom: new Date(`${form.effectiveFromDate}T00:00:00+07:00`).toISOString(),
    plafondMode: form.plafondMode,
    minPlafond: form.minPlafond.trim(),
    maxPlafond: form.maxPlafond.trim(),
    referencePlafond: form.referencePlafond.trim() || null,
    totalTenorMonths: Number(form.totalTenorMonths),
    gracePeriodMonths: Number(form.gracePeriodMonths),
    principalInstalments: Number(form.principalInstalments),
    interestMethod: form.interestMethod,
    interestRateMonthly: form.interestRateMonthly.trim(),
    interestRateAnnual: form.interestRateAnnual.trim(),
    adminFeePct: form.adminFeePct.trim(),
    provisiAmount: form.provisiAmount.trim() || '0.00',
    insurancePricingMode: form.insurancePricingMode,
    insuranceFlatAmount: form.insuranceFlatAmount.trim() || '0.00',
    instalmentCurrency: form.instalmentCurrency.trim().toUpperCase(),
    settlementCurrency: form.settlementCurrency.trim().toUpperCase(),
    requiresFxConvert: form.requiresFxConvert,
    guaranteeType: form.guaranteeType,
    guaranteeCoveragePct: form.guaranteeCoveragePct.trim() || '0.00',
    avalisTriggerDpd: form.avalisTriggerDpd.trim() ? Number(form.avalisTriggerDpd) : null,
    partnerCollectionFeeIdr: form.partnerCollectionFeeIdr.trim() || '0.00',
    partnerCollectionPayee: form.partnerCollectionPayee.trim() || null,
    latePenaltyDailyPct: form.latePenaltyDailyPct.trim() || null,
    latePenaltyMonthlyPct: form.latePenaltyMonthlyPct.trim() || null,
    latePenaltyPolicyRef: form.latePenaltyPolicyRef.trim() || null,
    complianceRemarks: form.complianceRemarks.trim() || null,
    plafondTiers:
      form.plafondMode === 'FIXED_TIERS'
        ? form.plafondTiers.map((t) => ({
            plafondAmount: t.plafondAmount.trim(),
            cashbackAmount: t.cashbackAmount.trim() || '0.00',
          }))
        : [],
  };
}

function startEditProduct(product: ProductDto): void {
  errorMessage.value = null;
  submitFeedback.value = null;
  const v = product.activeVersion ?? product.latestVersion;
  editingProductId.value = product.id;
  editForm.value = {
    code: product.code,
    name: product.name,
    destinationCountry: product.destinationCountry,
    isActive: product.isActive,
    status: v?.status ?? 'ACTIVE',
    effectiveFromDate: v ? v.effectiveFrom.slice(0, 10) : new Date().toISOString().slice(0, 10),
    plafondMode: v?.plafondMode ?? 'RANGE',
    minPlafond: v?.minPlafond ?? '15000000.00',
    maxPlafond: v?.maxPlafond ?? '85000000.00',
    referencePlafond: v?.referencePlafond ?? '',
    totalTenorMonths: v?.totalTenorMonths ?? 12,
    gracePeriodMonths: v?.gracePeriodMonths ?? 3,
    principalInstalments: v?.principalInstalments ?? 9,
    interestMethod: v?.interestMethod ?? 'FLAT_MONTHLY',
    interestRateMonthly: v?.interestRateMonthly ?? '1.85',
    interestRateAnnual: v?.interestRateAnnual ?? '22.20',
    adminFeePct: v?.adminFeePct ?? '2.00',
    provisiAmount: v?.provisiAmount ?? '0.00',
    insurancePricingMode: v?.insurancePricingMode ?? 'AGE_BANDED_TABLE',
    insuranceFlatAmount: v?.insuranceFlatAmount ?? '0.00',
    instalmentCurrency: v?.instalmentCurrency ?? 'IDR',
    settlementCurrency: v?.settlementCurrency ?? 'IDR',
    requiresFxConvert: v?.requiresFxConvert ?? false,
    guaranteeType: v?.guaranteeType ?? 'NONE',
    guaranteeCoveragePct: v?.guaranteeCoveragePct ?? '0.00',
    avalisTriggerDpd: v?.avalisTriggerDpd !== null && v?.avalisTriggerDpd !== undefined ? String(v.avalisTriggerDpd) : '',
    partnerCollectionFeeIdr: v?.partnerCollectionFeeIdr ?? '0.00',
    partnerCollectionPayee: v?.partnerCollectionPayee ?? '',
    latePenaltyDailyPct: v?.latePenaltyDailyPct ?? '',
    latePenaltyMonthlyPct: v?.latePenaltyMonthlyPct ?? '',
    latePenaltyPolicyRef: v?.latePenaltyPolicyRef ?? '',
    complianceRemarks: v?.complianceRemarks ?? '',
    plafondTiers: (v?.plafondTiers ?? []).map((t) => ({
      plafondAmount: t.plafondAmount,
      cashbackAmount: t.cashbackAmount,
    })),
    makerRemarks: `Propose new version for product ${product.code}`,
  };
}

function cancelEditProduct(): void {
  editingProductId.value = null;
  editForm.value = defaultProductForm();
}

async function submitEditProductForApproval(): Promise<void> {
  if (!editingProductId.value) return;
  submitting.value = true;
  submitFeedback.value = null;
  errorMessage.value = null;
  try {
    const f = editForm.value;
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'PRODUCT',
        entityType: 'PRODUCT',
        entityId: editingProductId.value,
        actionType: 'UPDATE',
        proposedPayload: {
          name: f.name.trim(),
          destinationCountry: f.destinationCountry.trim().toUpperCase(),
          isActive: f.isActive,
          version: buildVersionPayload(f),
        },
        makerRemarks: f.makerRemarks.trim() || `Update product ${f.code}`,
      }),
    });
    const updatedCode = f.code;
    cancelEditProduct();
    submitFeedback.value = `Product update for ${updatedCode} staged in Maker-Checker Approval Inbox (creates next version upon approval).`;
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to submit product update';
  } finally {
    submitting.value = false;
  }
}

async function submitNewProductForApproval(): Promise<void> {
  submitting.value = true;
  submitFeedback.value = null;
  errorMessage.value = null;
  try {
    const f = createForm.value;
    const productCode = f.code.trim().toUpperCase();
    await apiFetch('/api/approvals', {
      method: 'POST',
      body: JSON.stringify({
        module: 'PRODUCT',
        entityType: 'PRODUCT',
        entityId: null,
        actionType: 'CREATE',
        proposedPayload: {
          code: productCode,
          name: f.name.trim(),
          destinationCountry: f.destinationCountry.trim().toUpperCase(),
          isActive: f.isActive,
          version: buildVersionPayload(f),
        },
        makerRemarks: f.makerRemarks.trim() || `Propose new product ${productCode}`,
      }),
    });
    submitFeedback.value = `Product creation for ${productCode} staged in Maker-Checker Approval Inbox.`;
    createForm.value = defaultProductForm();
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to submit product creation';
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadProducts();
});
</script>

<template>
  <div class="space-y-6">
    <header class="flex items-center justify-between">
      <div>
        <h2 class="text-2xl font-bold text-slate-900">PDL Product Parameter Matrix</h2>
        <p class="text-sm text-slate-500">
          Effective-dated, versioned Pre-Departure Loan products governed by Maker-Checker approval. Existing loans stay pinned to their booked version.
        </p>
      </div>
    </header>

    <p v-if="errorMessage" class="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ errorMessage }}</p>
    <p v-if="submitFeedback" class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{{ submitFeedback }}</p>

    <!-- CONFIGURED PRODUCTS LIST -->
    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Configured Products</h3>
      <div v-if="loading" class="mt-3 text-sm text-slate-500">Loading products...</div>
      <div v-else class="mt-4 overflow-x-auto">
        <table class="min-w-full divide-y divide-slate-200 text-sm">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th class="px-4 py-2">Code / Country</th>
              <th class="px-4 py-2">Name &amp; Version</th>
              <th class="px-4 py-2">Plafond</th>
              <th class="px-4 py-2">Tenor / Grace</th>
              <th class="px-4 py-2">Rate &amp; Fees</th>
              <th class="px-4 py-2">Guarantee / Currency</th>
              <th class="px-4 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr
              v-for="product in products"
              :key="product.id"
              :class="editingProductId === product.id ? 'bg-indigo-50/60' : ''"
            >
              <td class="px-4 py-2.5">
                <div class="font-mono text-xs font-semibold text-slate-800">{{ product.code }}</div>
                <div class="text-xs text-slate-500">{{ product.destinationCountry }}</div>
              </td>
              <td class="px-4 py-2.5">
                <div class="font-medium text-slate-800">{{ product.name }}</div>
                <div class="mt-0.5 flex items-center gap-1.5 text-xs">
                  <span
                    class="rounded-full px-2 py-0.5 font-mono text-[11px] font-medium"
                    :class="
                      product.activeVersion
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    "
                  >
                    v{{ (product.activeVersion ?? product.latestVersion)?.versionNumber ?? 0 }} ·
                    {{ (product.activeVersion ?? product.latestVersion)?.status ?? 'NO_VERSION' }}
                  </span>
                  <span class="text-slate-400">({{ product.versions.length }} ver)</span>
                </div>
              </td>
              <td class="px-4 py-2.5 text-xs text-slate-700">
                <template v-if="(product.activeVersion ?? product.latestVersion)?.plafondMode === 'FIXED_TIERS'">
                  <div
                    v-for="tier in (product.activeVersion ?? product.latestVersion)?.plafondTiers"
                    :key="tier.id"
                  >
                    {{ formatIdrDisplay(tier.plafondAmount) }}
                    <span v-if="tier.cashbackAmount !== '0.00'" class="text-emerald-700">
                      (CB {{ formatIdrDisplay(tier.cashbackAmount) }})
                    </span>
                  </div>
                </template>
                <template v-else-if="product.activeVersion ?? product.latestVersion">
                  <div>
                    {{ formatIdrDisplay((product.activeVersion ?? product.latestVersion)!.minPlafond) }} –
                    {{ formatIdrDisplay((product.activeVersion ?? product.latestVersion)!.maxPlafond) }}
                  </div>
                  <div v-if="(product.activeVersion ?? product.latestVersion)!.referencePlafond" class="text-slate-400">
                    Ref: {{ formatIdrDisplay((product.activeVersion ?? product.latestVersion)!.referencePlafond!) }}
                  </div>
                </template>
              </td>
              <td class="px-4 py-2.5 text-xs text-slate-700">
                <template v-if="product.activeVersion ?? product.latestVersion">
                  <div class="font-medium">
                    {{ (product.activeVersion ?? product.latestVersion)!.totalTenorMonths }}m total
                  </div>
                  <div class="text-slate-500">
                    Grace {{ (product.activeVersion ?? product.latestVersion)!.gracePeriodMonths }}m ·
                    {{ (product.activeVersion ?? product.latestVersion)!.principalInstalments }} inst
                  </div>
                </template>
              </td>
              <td class="px-4 py-2.5 text-xs text-slate-700">
                <template v-if="product.activeVersion ?? product.latestVersion">
                  <div class="font-mono">
                    {{ (product.activeVersion ?? product.latestVersion)!.interestRateMonthly }}%/mo
                    ({{ (product.activeVersion ?? product.latestVersion)!.interestRateAnnual }}%/yr)
                  </div>
                  <div class="text-slate-500">
                    Admin {{ (product.activeVersion ?? product.latestVersion)!.adminFeePct }}% · Provisi
                    {{ formatIdrDisplay((product.activeVersion ?? product.latestVersion)!.provisiAmount) }}
                  </div>
                </template>
              </td>
              <td class="px-4 py-2.5 text-xs text-slate-600">
                <template v-if="product.activeVersion ?? product.latestVersion">
                  <div>{{ (product.activeVersion ?? product.latestVersion)!.guaranteeType }}</div>
                  <div class="font-mono text-[11px] text-slate-400">
                    {{ (product.activeVersion ?? product.latestVersion)!.instalmentCurrency }} →
                    {{ (product.activeVersion ?? product.latestVersion)!.settlementCurrency }}
                  </div>
                </template>
              </td>
              <td class="px-4 py-2.5 text-right space-x-1.5">
                <router-link
                  v-if="product.activeVersion ?? product.latestVersion"
                  :to="{
                    path: '/backoffice/simulator',
                    query: {
                      productVersionId: (product.activeVersion ?? product.latestVersion)!.id,
                      plafond: (product.activeVersion ?? product.latestVersion)!.referencePlafond ?? (product.activeVersion ?? product.latestVersion)!.minPlafond,
                    },
                  }"
                  class="inline-block rounded-md border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  Simulate
                </router-link>
                <button
                  v-if="canManageProducts"
                  type="button"
                  class="rounded-md border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  @click="startEditProduct(product)"
                >
                  Edit
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- EDIT PRODUCT (MAKER -> NEW VERSION ON APPROVAL) -->
    <section
      v-if="canManageProducts && editingProductId"
      class="rounded-xl border-2 border-indigo-200 bg-white p-5 shadow-sm"
    >
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-base font-semibold text-slate-900">
            Edit Product: <span class="font-mono text-indigo-700">{{ editForm.code }}</span> (Maker)
          </h3>
          <p class="text-xs text-slate-500">
            Approved changes create a new immutable product version without restating existing booked loans.
          </p>
        </div>
        <button
          type="button"
          class="rounded-md px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
          @click="cancelEditProduct"
        >
          Cancel
        </button>
      </div>

      <form class="mt-4 grid gap-4 md:grid-cols-4" @submit.prevent="submitEditProductForApproval">
        <div>
          <label class="block text-xs font-medium text-slate-700">Product Code (Read-only)</label>
          <input :value="editForm.code" disabled class="mt-1 w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-600" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Product Name</label>
          <input v-model="editForm.name" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Country (ISO-2)</label>
          <input v-model="editForm.destinationCountry" maxlength="2" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm uppercase" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Version Status</label>
          <select v-model="editForm.status" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="ACTIVE">ACTIVE</option>
            <option value="INACTIVE">INACTIVE</option>
            <option value="DRAFT">DRAFT</option>
            <option value="PENDING_COMPLIANCE">PENDING_COMPLIANCE</option>
          </select>
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">Effective From</label>
          <input v-model="editForm.effectiveFromDate" type="date" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Plafond Mode</label>
          <select v-model="editForm.plafondMode" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="RANGE">RANGE</option>
            <option value="FIXED_TIERS">FIXED_TIERS</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Min Plafond (IDR)</label>
          <input v-model="editForm.minPlafond" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Max Plafond (IDR)</label>
          <input v-model="editForm.maxPlafond" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">Reference Plafond (IDR)</label>
          <input v-model="editForm.referencePlafond" placeholder="Optional" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Total Tenor (Months)</label>
          <input
            v-model.number="editForm.totalTenorMonths"
            type="number"
            min="1"
            max="60"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            @input="syncPrincipalInstalments(editForm)"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Grace Period (Months)</label>
          <select
            v-model.number="editForm.gracePeriodMonths"
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            @change="syncPrincipalInstalments(editForm)"
          >
            <option :value="0">0 months</option>
            <option :value="3">3 months</option>
            <option :value="12">12 months</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Principal Instalments</label>
          <input v-model.number="editForm.principalInstalments" type="number" min="1" max="60" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">Monthly Rate (%)</label>
          <input v-model="editForm.interestRateMonthly" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Annual Rate (%)</label>
          <input v-model="editForm.interestRateAnnual" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Admin Fee (%)</label>
          <input v-model="editForm.adminFeePct" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Provisi (IDR)</label>
          <input v-model="editForm.provisiAmount" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">Instalment Currency</label>
          <input v-model="editForm.instalmentCurrency" maxlength="3" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm uppercase" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Corporate Guarantee</label>
          <select v-model="editForm.guaranteeType" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="FULL_P3MI_AVALIS">FULL_P3MI_AVALIS</option>
            <option value="REFERRAL_ONLY">REFERRAL_ONLY</option>
            <option value="PENDING_CONFIRM">PENDING_CONFIRM</option>
            <option value="NONE">NONE</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">LPK Collection Fee (IDR/mo)</label>
          <input v-model="editForm.partnerCollectionFeeIdr" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div class="flex items-end gap-4 pb-2">
          <label class="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input v-model="editForm.isActive" type="checkbox" />
            Product Active
          </label>
          <label class="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input v-model="editForm.requiresFxConvert" type="checkbox" />
            FX Convert
          </label>
        </div>

        <div v-if="editForm.plafondMode === 'FIXED_TIERS'" class="md:col-span-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-slate-700">Fixed Plafond &amp; Cashback Tiers</span>
            <button
              type="button"
              class="rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
              @click="addTierRow(editForm)"
            >
              + Add Tier
            </button>
          </div>
          <div v-for="(tier, idx) in editForm.plafondTiers" :key="idx" class="mt-2 grid gap-2 sm:grid-cols-3">
            <input v-model="tier.plafondAmount" placeholder="Plafond (e.g. 35000000.00)" required class="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs" />
            <input v-model="tier.cashbackAmount" placeholder="Cashback (e.g. 3000000.00)" required class="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs" />
            <button type="button" class="rounded-md border border-rose-200 bg-white px-2 py-1 text-xs text-rose-700 hover:bg-rose-50" @click="removeTierRow(editForm, idx)">
              Remove
            </button>
          </div>
        </div>

        <div class="md:col-span-2">
          <label class="block text-xs font-medium text-slate-700">Compliance Remarks</label>
          <input v-model="editForm.complianceRemarks" placeholder="Optional compliance / pricing notes" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div class="md:col-span-2">
          <label class="block text-xs font-medium text-slate-700">Maker Remarks</label>
          <input v-model="editForm.makerRemarks" placeholder="Reason for product version update" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div class="flex gap-2 md:col-span-4">
          <button
            type="submit"
            :disabled="submitting"
            class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {{ submitting ? 'Submitting...' : 'Submit Product Update for Approval' }}
          </button>
          <button
            type="button"
            class="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            @click="cancelEditProduct"
          >
            Cancel
          </button>
        </div>
      </form>
    </section>

    <!-- PROPOSE NEW PRODUCT (MAKER) -->
    <section
      v-if="canManageProducts"
      class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h3 class="text-base font-semibold text-slate-900">Propose New Product (Maker)</h3>
      <form class="mt-4 grid gap-4 md:grid-cols-4" @submit.prevent="submitNewProductForApproval">
        <div>
          <label class="block text-xs font-medium text-slate-700">Product Code</label>
          <input v-model="createForm.code" placeholder="e.g. PDL_SG_12M" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm uppercase" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Product Name</label>
          <input v-model="createForm.name" placeholder="PDL Singapore 12M" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Country (ISO-2)</label>
          <input v-model="createForm.destinationCountry" maxlength="2" placeholder="SG" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm uppercase" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Initial Status</label>
          <select v-model="createForm.status" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="ACTIVE">ACTIVE</option>
            <option value="INACTIVE">INACTIVE</option>
            <option value="DRAFT">DRAFT</option>
            <option value="PENDING_COMPLIANCE">PENDING_COMPLIANCE</option>
          </select>
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">Effective From</label>
          <input v-model="createForm.effectiveFromDate" type="date" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Plafond Mode</label>
          <select v-model="createForm.plafondMode" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="RANGE">RANGE</option>
            <option value="FIXED_TIERS">FIXED_TIERS</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Min Plafond (IDR)</label>
          <input v-model="createForm.minPlafond" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Max Plafond (IDR)</label>
          <input v-model="createForm.maxPlafond" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">Reference Plafond (IDR)</label>
          <input v-model="createForm.referencePlafond" placeholder="Optional" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Total Tenor (Months)</label>
          <input
            v-model.number="createForm.totalTenorMonths"
            type="number"
            min="1"
            max="60"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            @input="syncPrincipalInstalments(createForm)"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Grace Period (Months)</label>
          <select
            v-model.number="createForm.gracePeriodMonths"
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            @change="syncPrincipalInstalments(createForm)"
          >
            <option :value="0">0 months</option>
            <option :value="3">3 months</option>
            <option :value="12">12 months</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Principal Instalments</label>
          <input v-model.number="createForm.principalInstalments" type="number" min="1" max="60" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">Monthly Rate (%)</label>
          <input v-model="createForm.interestRateMonthly" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Annual Rate (%)</label>
          <input v-model="createForm.interestRateAnnual" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Admin Fee (%)</label>
          <input v-model="createForm.adminFeePct" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-700">Provisi (IDR)</label>
          <input v-model="createForm.provisiAmount" required class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm" />
        </div>

        <div v-if="createForm.plafondMode === 'FIXED_TIERS'" class="md:col-span-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-slate-700">Fixed Plafond &amp; Cashback Tiers</span>
            <button
              type="button"
              class="rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
              @click="addTierRow(createForm)"
            >
              + Add Tier
            </button>
          </div>
          <div v-for="(tier, idx) in createForm.plafondTiers" :key="idx" class="mt-2 grid gap-2 sm:grid-cols-3">
            <input v-model="tier.plafondAmount" placeholder="Plafond (e.g. 35000000.00)" required class="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs" />
            <input v-model="tier.cashbackAmount" placeholder="Cashback (e.g. 3000000.00)" required class="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs" />
            <button type="button" class="rounded-md border border-rose-200 bg-white px-2 py-1 text-xs text-rose-700 hover:bg-rose-50" @click="removeTierRow(createForm, idx)">
              Remove
            </button>
          </div>
        </div>

        <div class="md:col-span-4">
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
