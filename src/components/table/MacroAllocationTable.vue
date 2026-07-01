<template>
  <div v-if="rows.length === 0" class="card text-center p-8">
    <p class="text-muted-color">{{ t('macro-table.no-data') }}</p>
  </div>

  <div v-else class="card">
    <DataTable :value="rows" tableStyle="min-width: 40rem">
      <Column field="assetType" :header="t('macro-table.asset-type')">
        <template #body="{ data }">
          <span class="font-semibold">{{ data.assetType }}</span>
        </template>
      </Column>

      <Column field="currentValue" :header="t('macro-table.current-value')" headerClass="text-right" bodyClass="text-right">
        <template #body="{ data }">
          {{ formatBRL(data.currentValue) }}
        </template>
      </Column>

      <Column field="currentPct" :header="t('macro-table.current-pct')" headerClass="text-right" bodyClass="text-right">
        <template #body="{ data }">
          {{ data.currentPct.toFixed(2) }}%
        </template>
      </Column>

      <Column field="targetPct" :header="t('macro-table.target-pct')" headerClass="text-right" bodyClass="text-right">
        <template #body="{ data }">
          {{ data.targetPct.toFixed(2) }}%
        </template>
      </Column>

      <Column field="afterEventPct" :header="t('macro-table.after-event-pct')" headerClass="text-right" bodyClass="text-right">
        <template #body="{ data }">
          {{ Math.max(0, data.afterEventPct || 0).toFixed(2) }}%
        </template>
      </Column>

      <Column field="adjustment" :header="t('macro-table.adjustment')" headerClass="text-right" bodyClass="text-right">
        <template #body="{ data }">
          <span :class="getAdjustmentClass(data.adjustment)">
            {{ formatAdjustment(data) }}
          </span>
        </template>
      </Column>

      <Column field="action" :header="t('macro-table.action')" headerClass="text-center" bodyClass="text-center">
        <template #body>
          <span :class="isDeposit ? 'text-green-600 font-semibold' : 'text-red-600 font-semibold'">
            {{ operationLabel }}
          </span>
        </template>
      </Column>
    </DataTable>

    <!-- Summary Row -->
    <div class="mt-4 p-3 border-t border-surface-border flex justify-between items-center">
      <span class="font-semibold">{{ totalLabel }}</span>
      <span class="font-semibold">{{ formatBRL(totalAfterEvent) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'

const { t } = useI18n()

export interface MacroAllocationRow {
  assetType: string
  currentValue: number
  currentPct: number
  targetPct: number
  afterEventPct: number  // New: percentage after the event (buy/sell)
  adjustment: number  // Positive = BUY, Negative = SELL
  currency?: 'BRL' | 'USD'
  usdBrlRate?: number
}

const props = defineProps<{
  data: MacroAllocationRow[]
  isDeposit: boolean  // true = adding money (BUY), false = withdrawing (SELL)
  totalAfterEvent: number  // Total portfolio value after the event
}>()

const rows = computed(() => {
  console.log('[MacroAllocationTable] props.data:', props.data)
  // Filter rows based on direction: show only rows matching the operation direction
  const allRows = props.data || []
  return allRows.filter(r => {
    if (props.isDeposit) {
      // When adding money, show only assets that need buying (adjustment > 0)
      return r.adjustment > 0.01
    } else {
      // When withdrawing, show only assets that need selling (adjustment < 0)
      return r.adjustment < -0.01
    }
  })
})
const operationLabel = computed(() => props.isDeposit ? t('macro-table.buy') : t('macro-table.sell'))
const totalLabel = computed(() => props.isDeposit ? t('macro-table.total-after-investment') : t('macro-table.total-after-withdrawal'))

function formatBRL(v: number) {
  return 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatUSD(v: number) {
  return 'US$ ' + (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatAdjustment(row: MacroAllocationRow) {
  const absVal = Math.abs(row.adjustment)
  const sign = row.adjustment > 0 ? '+' : '-'
  if (row.currency === 'USD' && row.usdBrlRate) {
    const usd = absVal / row.usdBrlRate
    return `${sign} ${formatUSD(usd)}`
  }
  return `${sign} ${formatBRL(absVal)}`
}

function getAdjustmentClass(adjustment: number) {
  if (adjustment > 0) return 'text-green-600 font-semibold'
  if (adjustment < 0) return 'text-red-600 font-semibold'
  return 'text-muted-color'
}
</script>

<style scoped>
.card {
  padding: 1rem;
  background-color: var(--surface-card);
  border-radius: 0.5rem;
  box-shadow: var(--shadow-2);
}
</style>
