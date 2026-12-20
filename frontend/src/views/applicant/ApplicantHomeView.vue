<script setup lang="ts">
import { formatIdrDisplay } from '../../lib/formatters';

const samplePlafond = '25000000.00';
</script>

<template>
  <div class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
    <h2 class="text-xl font-bold text-slate-900">Pre-Departure Loan (PDL) — Batch Intake</h2>
    <p class="mt-1 text-sm text-slate-600">
      LOS Applicant &amp; Batch Intake workspace (placeholder ready for Phase 2). Example IDR formatting:
      <strong>{{ formatIdrDisplay(samplePlafond) }}</strong>.
    </p>
  </div>
</template>
