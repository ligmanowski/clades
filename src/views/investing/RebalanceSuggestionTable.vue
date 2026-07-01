<template>
  <div class="card">
    <FinanceDataTable :value="tableData" tableStyle="min-width: 40rem">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xl font-bold">Rebalance Suggestions</span>
          <span class="text-sm text-muted-color">In total there are {{ tableData.length }} suggestion{{ tableData.length === 1 ? '' : 's' }}.</span>
        </div>
      </template>

      <FinanceColumn field="assetName" header="Asset">
        <template #body="{ data }">
          <span class="font-medium">{{ data.assetName }}</span>
        </template>
      </FinanceColumn>

      <FinanceColumn field="operation" header="Operation">
        <template #body="{ data }">
          <span :class="['px-2 py-1 rounded-full text-xs font-semibold uppercase', data.operation === 'BUY' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700']">
            {{ data.operation }}
          </span>
        </template>
      </FinanceColumn>

      <FinanceColumn field="quantity" header="Quantity" bodyClass="text-right" headerClass="text-right">
        <template #body="{ data }">
          <span class="block text-right">{{ data.quantity }}</span>
        </template>
      </FinanceColumn>

      <FinanceColumn header="Estimated Value" bodyClass="text-right" headerClass="text-right">
        <template #body="{ data }">
          <span class="block text-right font-semibold">{{ formatValue(data) }}</span>
        </template>
      </FinanceColumn>

      <template #empty>
        <div class="py-6 text-center text-muted-color">No suggestions available.</div>
      </template>

      <template #footer>In total there are {{ tableData.length }} suggestion{{ tableData.length === 1 ? '' : 's' }}.</template>
    </FinanceDataTable>
  </div>
</template>

<script setup lang="ts">
import FinanceDataTable from '@/components/data-table/FinanceDataTable.vue'
import FinanceColumn from '@/components/data-table/FinanceColumn.vue'

const props = defineProps<{
  data: Array<{
    assetName: string
    operation: 'BUY' | 'SELL'
    quantity: number
    investmentValueEstimation: number
    currency?: string
    usdBrlRate?: number
  }>
}>()

const tableData = props.data ?? []

// Format BRL: R$ 1.000,00
function formatBRL(v: number): string {
  return 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// Format USD: US$ 1,000.00
function formatUSD(v: number): string {
  return 'US$ ' + (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatValue(item: any): string {
  const valueBRL = item.investmentValueEstimation

  if (item.currency === 'USD') {
    // Convert BRL to USD for American assets
    const valueUSD = valueBRL / (item.usdBrlRate || 6.0)
    return formatUSD(valueUSD)
  }

  return formatBRL(valueBRL)
}
</script>

<style scoped>
.card {
  padding: 1.5rem;
  background-color: var(--surface-card);
  border-radius: 0.5rem;
  box-shadow: var(--shadow-2);
}
</style>
