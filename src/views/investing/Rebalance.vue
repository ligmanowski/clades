<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import FinanceToast from '@/components/toast/FinanceToast.vue'
import FinancePortfolioSelector from '@/components/dropdown/FinancePortfolioSelector.vue'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import RebalanceInput from '@/views/investing/RebalanceInput.vue'

type ShowToast = (severity: string, summary: string, detail?: string) => void

const { t } = useI18n()
const financeToastRef = ref<any>(null)
const showToast: ShowToast = (severity, summary, detail) => {
  financeToastRef.value?.add({ severity, summary, detail: detail ?? '', life: 3000 })
}

// Shared selection (selector handles its own loading/error UI)
const { loading: pfLoading, error: pfError, selectedId, canEdit, isShared } = UsePortfolioSelection()

// Normalize selector payloads (id | object | null)
function onPortfolioChange(payload: any) {
  if (typeof payload === 'string') selectedId.value = payload
  else if (payload && typeof payload === 'object') selectedId.value = payload.id ?? payload.value ?? null
  else selectedId.value = null as any
}
</script>

<template>
  <div class="rebalance-wrapper p-8">
    <FinanceToast ref="financeToastRef" />

    <!-- Selector -->
    <div class="mb-4">
      <FinancePortfolioSelector class="w-full md:w-[28rem]" @change="onPortfolioChange" />
    </div>

    <!-- Do not duplicate selector errors here -->
    <div v-if="pfLoading" class="text-muted-color">Loading portfolios…</div>
    <div v-else-if="!selectedId" class="text-muted-color">Select a portfolio to continue.</div>

    <!-- Read-only warning for shared portfolios -->
    <div v-if="selectedId && isShared && !canEdit" class="rounded-xl border border-yellow-200 bg-yellow-50 text-yellow-800 p-3 text-sm mb-4">
      {{ t('portfolio.read-only-warning') }}
    </div>

    <!-- Rebalance UI (only when a portfolio is selected) -->
    <RebalanceInput
      v-else-if="selectedId"
      :key="selectedId"
      :showToast="showToast"
      :readonly="!canEdit"
    />
  </div>
</template>
