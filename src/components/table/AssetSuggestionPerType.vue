<template>
  <div v-if="rows.length === 0" class="card text-center p-8">
    <p class="text-muted-color">{{ t('suggestion-table.click-rebalance') }}</p>
  </div>

  <div v-else class="card">
    <DataTable :value="rows" tableStyle="min-width: 30rem">
      <Column field="assetType" :header="t('suggestion-table.asset-type')">
        <template #body="{ data }">
          <span class="font-semibold">{{ data.assetType }}</span>
        </template>
      </Column>

      <Column v-if="hasDetailedView" field="ticker" :header="t('suggestion-table.ticker')">
        <template #body="{ data }">
          <span class="font-mono">{{ data.ticker || '-' }}</span>
        </template>
      </Column>

      <Column field="action" :header="t('suggestion-table.action')" headerClass="text-center" bodyClass="text-center">
        <template #body="{ data }">
          <span :class="data.action === 'BUY' ? 'text-green-600 font-semibold' : 'text-red-600 font-semibold'">
            {{ data.action === 'BUY' ? t('macro-table.buy') : t('macro-table.sell') }}
          </span>
        </template>
      </Column>

      <Column field="amountBRL" :header="t('suggestion-table.amount')" headerClass="text-right" bodyClass="text-right">
        <template #body="{ data }">
          {{ formatAmount(data) }}
        </template>
      </Column>

      <Column v-if="hasDetailedView" field="shares" :header="t('suggestion-table.shares')" headerClass="text-right" bodyClass="text-right">
        <template #body="{ data }">
          <span class="font-semibold">{{ formatShares(data) }}</span>
        </template>
      </Column>

      <!-- Add/Sell Entry button for American Stocks and REITs -->
      <Column v-if="hasUSAssets" headerStyle="width: 4rem" bodyClass="text-center">
        <template #body="{ data }">
          <Button
            v-if="isUSAssetType(data.assetTypeCode) && data.action === 'BUY'"
            icon="pi pi-plus"
            text
            rounded
            severity="success"
            v-tooltip.left="t('suggestion-table.add-entry')"
            @click="emit('addEntry', data)"
          />
          <Button
            v-else-if="isUSAssetType(data.assetTypeCode) && data.action === 'SELL'"
            icon="pi pi-minus"
            text
            rounded
            severity="danger"
            v-tooltip.left="t('suggestion-table.sell-entry')"
            @click="emit('sellEntry', data)"
          />
        </template>
      </Column>
    </DataTable>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Button from 'primevue/button'

const { t } = useI18n()

export interface SuggestionRow {
  assetType: string
  action: 'BUY' | 'SELL'
  amountBRL: number
  currency?: 'BRL' | 'USD'
  usdBrlRate?: number
  newAllocation: number
  assetTypeCode?: string
  shares?: number
  ticker?: string
  currentPrice?: number
}

const props = defineProps<{
  data: SuggestionRow[]
}>()

const emit = defineEmits<{
  (e: 'update', data: SuggestionRow[]): void
  (e: 'addEntry', data: SuggestionRow): void
  (e: 'sellEntry', data: SuggestionRow): void
}>()

const rows = computed(() => props.data || [])
const hasDetailedView = computed(() => rows.value.some((r: any) => r.ticker || r.shares))

// Check if any rows are US asset types (American Stocks or REITs)
const hasUSAssets = computed(() => rows.value.some(r => isUSAssetType(r.assetTypeCode)))

function isUSAssetType(assetTypeCode?: string): boolean {
  return assetTypeCode === 'us-stocks' || assetTypeCode === 'reit'
}

function formatBRL(v: number) {
  return 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function formatUSD(v: number) {
  return 'US$ ' + (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function formatAmount(row: any) {
  if (row.currency === 'USD') {
    const usd = row.amountBRL / (row.usdBrlRate || 1)
    return formatUSD(usd)
  }
  return formatBRL(row.amountBRL)
}

function formatShares(row: any) {
  const shares = Number(row.shares)

  // Crypto: fractional coins (e.g. 0.00023 BTC)
  if (row.assetTypeCode === 'crypto') {
    return shares ? shares.toLocaleString('en-US', { maximumFractionDigits: 8 }) : '-'
  }

  // Fixed Income: only shows a quantity when a manual per-share price was entered
  if (row.assetTypeCode === 'fixed-income') {
    return shares > 0 ? shares.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '-'
  }

  return row.shares || '-'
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
