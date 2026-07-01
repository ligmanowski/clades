<template>
  <!-- One accordion section/panel -->
  <AccordionTab>
    <template #header>
      <!-- If parent provides a header slot, use it; otherwise show a simple fallback -->
      <slot name="header">
        <div class="flex items-center gap-2 w-full">
          <i v-if="icon" :class="icon" class="text-primary-600 text-lg"></i>
          <span class="font-semibold text-surface-800 whitespace-nowrap">{{ title }}</span>

          <FinanceCountPill
            v-if="count !== undefined && count !== null"
            :count="count"
            class="ml-auto mr-2"
          />
          <span v-if="amount !== undefined && amount !== null" class="text-sm text-surface-700">
            <span class="opacity-60 mr-1">{{ amountLabel }}</span>
            <FinanceMoney :value="Number(amount) || 0" />
          </span>
        </div>
      </slot>
    </template>

    <!-- panel body -->
    <slot />
  </AccordionTab>
</template>

<script setup lang="ts">
import AccordionTab from 'primevue/accordiontab'
import FinanceCountPill from '@/components/badge/FinanceCountPill.vue'
import FinanceMoney from '@/components/money/FinanceMoney.vue'

/* Make title optional so header slot usage doesn't error */
defineProps<{
  title?: string
  icon?: string
  count?: number | string
  amount?: number | string
  amountLabel?: string
}>()
</script>

<style scoped>
:deep(.p-accordion-header-link) {
  padding-top: 0.9rem;
  padding-bottom: 0.9rem;
}
</style>
