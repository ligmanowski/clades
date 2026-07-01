<template>
  <AccordionTab>
    <template #header>
      <span class="flex items-center gap-2 w-full">
        <i v-if="icon" :class="icon"></i>
        <span class="font-bold whitespace-nowrap">{{ title }}</span>
        <FinanceCountBadge v-if="badge !== undefined" :value="badge" class="ml-auto mr-2" />
        <span v-if="rightText" class="text-xs text-muted-color">{{ rightText }}</span>
      </span>
    </template>
    <slot />
  </AccordionTab>
</template>

<script setup lang="ts">
import AccordionTab from 'primevue/accordiontab'
import FinanceCountBadge from '@/components/badge/FinanceCountBadge.vue'

defineProps<{
  title: string
  icon?: string
  badge?: number | string
  rightText?: string
}>()
</script>
