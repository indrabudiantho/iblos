<script setup lang="ts">
import { computed } from 'vue';
import { computeJsonSideBySideDiff, type DiffLineStatus } from '../lib/jsonDiff';

const props = defineProps<{
  before: Record<string, unknown> | null;
  proposed: Record<string, unknown>;
}>();

const diff = computed(() => computeJsonSideBySideDiff(props.before, props.proposed));

function lineClass(status: DiffLineStatus): string {
  if (status === 'removed') {
    return 'bg-rose-100/90 text-rose-900 font-semibold';
  }
  if (status === 'added') {
    return 'bg-emerald-100/90 text-emerald-900 font-semibold';
  }
  return 'text-slate-600';
}

function gutterSymbol(status: DiffLineStatus): string {
  if (status === 'removed') return '−';
  if (status === 'added') return '+';
  return ' ';
}
</script>

<template>
  <div class="mt-3 space-y-2">
    <div class="flex items-center gap-4 text-[11px] text-slate-500">
      <span class="inline-flex items-center gap-1.5">
        <span class="inline-block h-2.5 w-2.5 rounded-sm bg-rose-200 ring-1 ring-rose-400"></span>
        Removed / Previous
      </span>
      <span class="inline-flex items-center gap-1.5">
        <span class="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-200 ring-1 ring-emerald-400"></span>
        Added / Updated
      </span>
    </div>

    <div class="grid gap-3 md:grid-cols-2">
      <div class="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
        <div class="border-b border-slate-200 bg-slate-100/80 px-3 py-1.5 text-xs font-semibold text-slate-600">
          Before Snapshot
        </div>
        <div class="overflow-x-auto py-2 font-mono text-xs leading-5">
          <div
            v-for="(line, idx) in diff.beforeLines"
            :key="`b-${idx}`"
            :class="['flex whitespace-pre px-2', lineClass(line.status)]"
          >
            <span class="mr-2 w-3 select-none opacity-70">{{ gutterSymbol(line.status) }}</span>
            <span>{{ line.text }}</span>
          </div>
        </div>
      </div>

      <div class="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
        <div class="border-b border-slate-200 bg-slate-100/80 px-3 py-1.5 text-xs font-semibold text-slate-600">
          Proposed Payload
        </div>
        <div class="overflow-x-auto py-2 font-mono text-xs leading-5">
          <div
            v-for="(line, idx) in diff.proposedLines"
            :key="`p-${idx}`"
            :class="['flex whitespace-pre px-2', lineClass(line.status)]"
          >
            <span class="mr-2 w-3 select-none opacity-70">{{ gutterSymbol(line.status) }}</span>
            <span>{{ line.text }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
