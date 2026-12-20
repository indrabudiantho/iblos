<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import type { ProductDto, SimulateInstallmentResponse } from '@iblos/shared';
import { apiFetch } from '../../lib/api';
import { formatIdrDisplay } from '../../lib/formatters';

const route = useRoute();

const products = ref<ProductDto[]>([]);
const selectedVersionId = ref('');
const plafond = ref('45000000.00');
const akadDate = ref(new Date().toISOString().slice(0, 10));

const loadingProducts = ref(false);
const simulating = ref(false);
const errorMessage = ref<string | null>(null);
const result = ref<SimulateInstallmentResponse | null>(null);

const selectedProduct = computed(() =>
  products.value.find(
    (p) => (p.activeVersion ?? p.latestVersion)?.id === selectedVersionId.value,
  ),
);

const selectedVersion = computed(
  () => selectedProduct.value?.activeVersion ?? selectedProduct.value?.latestVersion ?? null,
);

function onProductChange(): void {
  const v = selectedVersion.value;
  if (!v) return;
  if (v.plafondMode === 'FIXED_TIERS' && v.plafondTiers.length > 0) {
    plafond.value = v.plafondTiers[0]!.plafondAmount;
  } else {
    plafond.value = v.referencePlafond ?? v.minPlafond;
  }
}

async function runSimulation(): Promise<void> {
  if (!selectedVersionId.value) return;
  simulating.value = true;
  errorMessage.value = null;
  try {
    result.value = await apiFetch<SimulateInstallmentResponse>('/api/simulations/installments', {
      method: 'POST',
      body: JSON.stringify({
        productVersionId: selectedVersionId.value,
        plafond: plafond.value.trim(),
        akadDate: akadDate.value,
      }),
    });
  } catch (err) {
    result.value = null;
    errorMessage.value = err instanceof Error ? err.message : 'Failed to run installment simulation';
  } finally {
    simulating.value = false;
  }
}

async function loadProducts(): Promise<void> {
  loadingProducts.value = true;
  errorMessage.value = null;
  try {
    const res = await apiFetch<{ products: ProductDto[] }>('/api/products');
    products.value = res.products;

    const queryVersionId =
      typeof route.query.productVersionId === 'string' ? route.query.productVersionId : '';
    const queryPlafond =
      typeof route.query.plafond === 'string' ? route.query.plafond : '';

    if (queryVersionId) {
      selectedVersionId.value = queryVersionId;
      if (queryPlafond) {
        plafond.value = queryPlafond;
      } else {
        onProductChange();
      }
      await runSimulation();
    } else if (products.value.length > 0) {
      const firstActive = products.value.find((p) => p.activeVersion) ?? products.value[0]!;
      const v = firstActive.activeVersion ?? firstActive.latestVersion;
      if (v) {
        selectedVersionId.value = v.id;
        onProductChange();
        await runSimulation();
      }
    }
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load products';
  } finally {
    loadingProducts.value = false;
  }
}

onMounted(() => {
  void loadProducts();
});
</script>

<template>
  <div class="space-y-6">
    <header>
      <h2 class="text-2xl font-bold text-slate-900">Installment Simulator</h2>
      <p class="text-sm text-slate-500">
        Flat-rate Pre-Departure Loan (PDL) schedule calculator with grace-period hold, final-month rounding reconciliation, and RIPLAY effective-rate disclosure.
      </p>
    </header>

    <p v-if="errorMessage" class="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ errorMessage }}</p>

    <!-- SIMULATION INPUT FORM -->
    <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 class="text-base font-semibold text-slate-900">Simulation Parameters</h3>
      <div v-if="loadingProducts" class="mt-3 text-sm text-slate-500">Loading product matrix...</div>
      <form v-else class="mt-4 grid gap-4 md:grid-cols-4" @submit.prevent="runSimulation">
        <div class="md:col-span-2">
          <label class="block text-xs font-medium text-slate-700">PDL Product &amp; Version</label>
          <select
            v-model="selectedVersionId"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            @change="onProductChange"
          >
            <option
              v-for="prod in products"
              :key="prod.id"
              :value="(prod.activeVersion ?? prod.latestVersion)?.id"
            >
              {{ prod.name }} ({{ prod.code }} v{{ (prod.activeVersion ?? prod.latestVersion)?.versionNumber }} ·
              {{ (prod.activeVersion ?? prod.latestVersion)?.interestRateMonthly }}%/mo
              {{ prod.activeVersion ? '' : '· INACTIVE' }})
            </option>
          </select>
          <p v-if="selectedVersion" class="mt-1 text-[11px] text-slate-500">
            Tenor {{ selectedVersion.totalTenorMonths }}m (Grace {{ selectedVersion.gracePeriodMonths }}m ·
            {{ selectedVersion.principalInstalments }} principal inst) ·
            <template v-if="selectedVersion.plafondMode === 'RANGE'">
              Range {{ formatIdrDisplay(selectedVersion.minPlafond) }} – {{ formatIdrDisplay(selectedVersion.maxPlafond) }}
            </template>
            <template v-else>Fixed tiers only</template>
          </p>
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">Plafond (IDR)</label>
          <select
            v-if="selectedVersion?.plafondMode === 'FIXED_TIERS'"
            v-model="plafond"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm"
          >
            <option
              v-for="tier in selectedVersion.plafondTiers"
              :key="tier.id"
              :value="tier.plafondAmount"
            >
              {{ formatIdrDisplay(tier.plafondAmount) }} (CB {{ formatIdrDisplay(tier.cashbackAmount) }})
            </option>
          </select>
          <input
            v-else
            v-model="plafond"
            placeholder="45000000.00"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-700">Akad Date (RIPLAY Due Date Anchor)</label>
          <input
            v-model="akadDate"
            type="date"
            required
            class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div class="md:col-span-4 flex items-center gap-3">
          <button
            type="submit"
            :disabled="simulating"
            class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {{ simulating ? 'Simulating...' : 'Simulate Installments' }}
          </button>
          <span v-if="result && result.product.status !== 'ACTIVE'" class="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
            Preview Only — Product version status is {{ result.product.status }}
          </span>
        </div>
      </form>
    </section>

    <!-- SUMMARY CARDS & DISCLOSURE -->
    <template v-if="result">
      <div
        v-if="result.summary.requiresFxConvert"
        class="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
      >
        <strong>FX / Partner Split Notice ({{ result.summary.instalmentCurrency }} → IDR):</strong>
        This simulation reflects the stored flat rate ({{ Number(result.summary.flatRateMonthlyPct).toFixed(2) }}%/mo). For Taiwan NTD-quoted borrower billing, confirm final borrower-facing rate vs BPR BAM internal share before akad.
      </div>

      <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="text-xs font-medium text-slate-500">Normal Instalment (CR-05)</div>
          <div class="mt-1 text-xl font-bold text-slate-900">
            {{ formatIdrDisplay(result.summary.normalInstalment) }}
          </div>
          <div class="mt-1 text-xs text-slate-500">
            Principal {{ formatIdrDisplay(result.summary.monthlyPrincipal) }} + Interest {{ formatIdrDisplay(result.summary.monthlyInterest) }}
          </div>
          <div
            v-if="result.summary.principalRemainder !== '0.00'"
            class="mt-1 font-mono text-[11px] text-indigo-700"
          >
            Final month: {{ formatIdrDisplay(result.summary.finalMonthInstalment) }} (+{{ formatIdrDisplay(result.summary.principalRemainder) }} remainder)
          </div>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="text-xs font-medium text-slate-500">Grace Period (CR-02 / CR-03)</div>
          <div class="mt-1 text-xl font-bold text-slate-900">
            {{ formatIdrDisplay(result.summary.gracePeriodInstalment) }}
            <span class="text-xs font-normal text-slate-500">/mo</span>
          </div>
          <div class="mt-1 text-xs text-slate-500">
            {{ result.summary.gracePeriodMonths }} mo grace · Hold: {{ formatIdrDisplay(result.summary.gracePeriodHold) }}
          </div>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="text-xs font-medium text-slate-500">Total Repayment (CR-06 / CR-07)</div>
          <div class="mt-1 text-xl font-bold text-slate-900">
            {{ formatIdrDisplay(result.summary.totalRepayment) }}
          </div>
          <div class="mt-1 text-xs text-slate-500">
            Total Interest: {{ formatIdrDisplay(result.summary.totalInterest) }} ({{ result.summary.totalTenorMonths }} mo)
          </div>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div class="text-xs font-medium text-slate-500">Upfront Fees &amp; Est. Net Disbursement</div>
          <div class="mt-1 text-xl font-bold text-emerald-700">
            {{ formatIdrDisplay(result.summary.netDisbursementEstimate) }}
          </div>
          <div class="mt-1 text-xs text-slate-500">
            Admin ({{ Number(result.summary.adminFeePct).toFixed(2) }}%): {{ formatIdrDisplay(result.summary.adminFee) }}
            · Provisi: {{ formatIdrDisplay(result.summary.provisiAmount) }}
          </div>
          <div v-if="result.summary.cashbackAmount !== '0.00'" class="mt-0.5 text-xs text-emerald-700">
            Borrower Cashback: {{ formatIdrDisplay(result.summary.cashbackAmount) }}
          </div>
        </div>
      </section>

      <!-- RIPLAY EFFECTIVE RATE DISCLOSURE -->
      <section class="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 text-xs text-slate-700">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span class="font-semibold text-indigo-900">RIPLAY / OJK Rate Disclosure:</span>
            Flat <span class="font-mono font-semibold">{{ Number(result.summary.flatRateMonthlyPct).toFixed(2) }}%/mo</span>
            (<span class="font-mono">{{ Number(result.summary.flatRateAnnualPct).toFixed(2) }}%/yr</span>)
          </div>
          <div class="font-mono text-indigo-900">
            Effective (Declining Balance):
            <strong>{{ Number(result.summary.effectiveRateAnnualNominalPct).toFixed(2) }}%/yr nominal</strong>
            ({{ Number(result.summary.effectiveRateAnnualCompoundedPct).toFixed(2) }}%/yr compounded ·
            {{ result.summary.effectiveRateMonthlyPct }}%/mo)
          </div>
        </div>
      </section>

      <!-- AMORTIZATION SCHEDULE TABLE -->
      <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-semibold text-slate-900">
            Repayment Schedule — {{ result.product.name }} (v{{ result.product.versionNumber }})
          </h3>
          <span class="font-mono text-xs text-slate-500">Akad: {{ result.akadDate }}</span>
        </div>

        <div class="mt-4 overflow-x-auto">
          <table class="min-w-full divide-y divide-slate-200 text-sm">
            <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th class="px-4 py-2">Month</th>
                <th class="px-4 py-2">Due Date</th>
                <th class="px-4 py-2">Phase</th>
                <th class="px-4 py-2 text-right">Principal</th>
                <th class="px-4 py-2 text-right">Interest</th>
                <th class="px-4 py-2 text-right">Instalment</th>
                <th class="px-4 py-2 text-right">Outstanding</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr
                v-for="row in result.schedule"
                :key="row.month"
                :class="row.isGracePeriod ? 'bg-amber-50/40' : ''"
              >
                <td class="px-4 py-2 font-mono text-xs font-semibold text-slate-800">{{ row.month }}</td>
                <td class="px-4 py-2 font-mono text-xs text-slate-600">{{ row.dueDate }}</td>
                <td class="px-4 py-2">
                  <span
                    class="rounded-full px-2 py-0.5 text-[11px] font-medium"
                    :class="
                      row.isGracePeriod
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-700'
                    "
                  >
                    {{ row.isGracePeriod ? 'Grace' : 'Repayment' }}
                  </span>
                </td>
                <td class="px-4 py-2 text-right font-mono text-xs text-slate-800">
                  {{ formatIdrDisplay(row.principal) }}
                </td>
                <td class="px-4 py-2 text-right font-mono text-xs text-slate-800">
                  {{ formatIdrDisplay(row.interest) }}
                </td>
                <td class="px-4 py-2 text-right font-mono text-xs font-semibold text-slate-900">
                  {{ formatIdrDisplay(row.instalment) }}
                </td>
                <td class="px-4 py-2 text-right font-mono text-xs text-slate-700">
                  {{ formatIdrDisplay(row.outstanding) }}
                </td>
              </tr>
            </tbody>
            <tfoot class="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
              <tr>
                <td colspan="3" class="px-4 py-2.5 text-xs uppercase">Total</td>
                <td class="px-4 py-2.5 text-right font-mono text-xs">
                  {{ formatIdrDisplay(result.summary.totalPrincipal) }}
                </td>
                <td class="px-4 py-2.5 text-right font-mono text-xs">
                  {{ formatIdrDisplay(result.summary.totalInterest) }}
                </td>
                <td class="px-4 py-2.5 text-right font-mono text-xs">
                  {{ formatIdrDisplay(result.summary.totalRepayment) }}
                </td>
                <td class="px-4 py-2.5 text-right font-mono text-xs text-emerald-700">
                  {{ formatIdrDisplay('0.00') }}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
