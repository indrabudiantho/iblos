<script setup lang="ts">
import type { MenuTreeNodeDto } from '@iblos/shared';

defineProps<{
  nodes: MenuTreeNodeDto[];
}>();
</script>

<template>
  <ul class="space-y-1">
    <li v-for="node in nodes" :key="node.id">
      <div
        v-if="node.routePath === null"
        class="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-400"
      >
        {{ node.title }}
      </div>
      <RouterLink
        v-else
        :to="node.routePath"
        class="block rounded-md px-3 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800 hover:text-white"
        active-class="bg-indigo-600 text-white"
      >
        {{ node.title }}
      </RouterLink>

      <div v-if="node.children.length > 0" class="ml-2 mt-1 border-l border-slate-800 pl-2">
        <DynamicSidebar :nodes="node.children" />
      </div>
    </li>
  </ul>
</template>
