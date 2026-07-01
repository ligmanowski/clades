<!-- BrazilianStocksTable.vue (responsive: cards mobile, DataTable desktop with sticky header/column) -->
<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import InputText from 'primevue/inputtext'
import Toast from 'primevue/toast'
import { useToast } from 'primevue/usetoast'
import ActionButton from '@/components/button/ActionButton.vue'

import type { AssetLedgerResponse } from '@/services/PortfolioService'
import BrazilianStocksEvents from '@/views/investing/BrazilianStocksEvents.vue'
import { PortfolioService } from '@/services/PortfolioService'
import MoveAssetDialog from '@/components/dialog/MoveAssetDialog.vue'

const { t } = useI18n()

const props = defineProps<{
  portfolioId?: string
  data?: AssetLedgerResponse[] | null | undefined
}>()

const emit = defineEmits<{
  (e: 'refresh'): void
}>()

const toast = useToast()

/* -------- move dialog state -------- */
const moveDialogVisible = ref(false)
const moveAssetTicker = ref('')
const moveAssetName = ref('')
const moveAssetType = ref<'brazilian-stock' | 'fii'>('brazilian-stock')

function openMoveDialog(row: AssetLedgerResponse) {
  moveAssetTicker.value = row.assetTicker
  moveAssetName.value = row.assetName
  const type = ((row as any)?.assetType || '').toLowerCase()
  moveAssetType.value = type === 'fii' ? 'fii' : 'brazilian-stock'
  moveDialogVisible.value = true
}

function onAssetMoved(result: { ticker: string; targetPortfolioName: string }) {
  toast.add({
    severity: 'success',
    summary: t('move-asset.success'),
    detail: `${result.ticker} → ${result.targetPortfolioName}`,
    life: 3000
  })
  emit('refresh')
}

function onMoveError(error: string) {
  toast.add({ severity: 'error', summary: 'Error', detail: error, life: 4000 })
}

/* -------- table state -------- */
const dt = ref<InstanceType<typeof DataTable> | null>(null)
const expandedRows = ref<Record<string, boolean>>({})
const filters = ref({ global: { value: null as any, matchMode: 'contains' as const } })
const serverRows = ref<AssetLedgerResponse[]>([])
const loading = ref(false)

/* -------- sort state -------- */
const sortField = ref<string>('_valueSort')
const sortOrder = ref<number>(-1)

function onSort(event: any) {
  sortField.value = event.sortField
  sortOrder.value = event.sortOrder
}

/* -------- load -------- */
async function load() {
  if (!props.portfolioId || Array.isArray(props.data)) return
  loading.value = true
  try {
    serverRows.value = await (PortfolioService as any).listBrazilianStocks?.(props.portfolioId) ?? []
  } catch (e) {
    console.error('[BrazilianStocksTable] load failed:', e)
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(() => props.portfolioId, load)

/* -------- rows source -------- */
const baseRows = computed<AssetLedgerResponse[]>(() =>
  Array.isArray(props.data) ? props.data : serverRows.value
)

/* -------- sort helpers -------- */
function getRowValue(s: AssetLedgerResponse): number {
  const backend = Number((s as any)?.totalCurrentValue)
  if (Number.isFinite(backend) && backend !== 0) return backend
  return Number(s?.quantity ?? 0) * Number(s?.currentPrice ?? 0)
}

const tableRows = computed(() =>
  (Array.isArray(baseRows.value) ? baseRows.value : [])
    .filter(r => Number(r?.quantity ?? 0) > 0)
    .map((s) => {
      const ticker = String(s.assetTicker ?? '').toUpperCase().trim()
      const name   = String(s.assetName ?? '').toUpperCase().trim()
      const rowValue = getRowValue(s)
      const dividends = Number((s as any)?.dividendEarnings) || 0
      const invested = Number((s as any)?.totalInvested) || (Number(s?.quantity ?? 0) * Number(s?.averagePrice ?? 0))
      const totalGains = invested > 0 ? ((rowValue + dividends - invested) / invested) * 100 : 0
      return {
        ...s,
        _nameSort: `${ticker}|||${name}`,
        _valueSort: rowValue,
        _totalGainsSort: totalGains,
      }
    })
)

const sortedRows = computed(() => {
  const rows = [...tableRows.value]
  const field = sortField.value
  const order = sortOrder.value
  rows.sort((a: any, b: any) => {
    let valA = a[field]
    let valB = b[field]
    if (typeof valA === 'string') valA = valA.toLowerCase()
    if (typeof valB === 'string') valB = valB.toLowerCase()
    let result = 0
    if (valA < valB) result = -1
    else if (valA > valB) result = 1
    return result * order
  })
  return rows
})

/* -------- mobile expand -------- */
const mobileExpanded = ref<Record<string, boolean>>({})
function toggleMobileExpand(ticker: string) {
  mobileExpanded.value[ticker] = !mobileExpanded.value[ticker]
}

/* -------- expand/collapse -------- */
function collapseAll() { expandedRows.value = {} }
function onRowExpand(event: any) {
  toast.add({ severity: 'info', summary: 'Expanded', detail: event?.data?.assetTicker ?? '', life: 1500 })
}
function onRowCollapse(event: any) {
  toast.add({ severity: 'success', summary: 'Collapsed', detail: event?.data?.assetTicker ?? '', life: 1500 })
}

/* -------- formatting -------- */
const brlFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 2 })
const pctFmt = (n: number) => `${n.toFixed(2)}%`
const brl = (v: any) => brlFmt.format(Number(v) || 0)
const pct = (v: any) => pctFmt(Number(v) || 0)
const int = (v: any) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : 0)

const formatDividend = (value: any): string => {
  const num = Number(value) || 0
  if (num === 0) return '-'
  return brlFmt.format(num)
}

function calcTotalGains(s: AssetLedgerResponse): number {
  const currentValue = getRowValue(s)
  const dividends = Number((s as any)?.dividendEarnings) || 0
  const invested = Number((s as any)?.totalInvested) || (Number(s?.quantity ?? 0) * Number(s?.averagePrice ?? 0))
  if (invested <= 0) return 0
  return ((currentValue + dividends - invested) / invested) * 100
}
</script>

<template>
  <div class="card">
    <!-- MOBILE: Cards (below md) -->
    <div class="md:hidden">
      <div class="mb-3">
        <InputText v-model="filters.global.value" :placeholder="t('stock-table.search')" class="w-full" />
      </div>

      <div v-if="sortedRows.length === 0" class="text-center text-muted-color py-4 text-sm">
        {{ t('stock-table.no-assets') }}
      </div>

      <div class="space-y-3">
        <div
          v-for="s in sortedRows"
          :key="'mob-' + s.assetTicker"
          class="p-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-white/70 dark:bg-gray-900/40"
        >
          <div class="flex justify-between items-center mb-1">
            <div class="font-semibold tracking-wide uppercase text-sm">{{ s.assetTicker }}</div>
            <span class="flex items-center gap-1 text-sm font-semibold" :class="(s.profitability ?? 0) >= 0 ? 'text-emerald-600' : 'text-red-500'">
              {{ pct(s.profitability) }}
              <i :class="['pi text-xs', (s.profitability ?? 0) >= 0 ? 'pi-chevron-up' : 'pi-chevron-down']" />
            </span>
          </div>
          <div class="text-xs text-muted-color mb-2 name-wrap" v-if="s.assetName">{{ s.assetName }}</div>
          <div class="text-xs text-muted-color mb-1">
            {{ int(s.quantity) }} × {{ brl(s.currentPrice) }} = <span class="font-semibold text-surface-900 dark:text-surface-0">{{ brl(s._valueSort) }}</span>
          </div>
          <div class="flex justify-between items-center text-xs mb-1">
            <span class="text-muted-color">{{ t('stock-table.col-avg') }}: {{ brl(s.averagePrice) }}</span>
            <span class="flex items-center gap-1" :class="calcTotalGains(s) >= 0 ? 'text-emerald-600' : 'text-red-500'">
              {{ t('stock-table.col-total-gains') }}: {{ pct(calcTotalGains(s)) }}
            </span>
          </div>
          <div class="flex justify-between items-center text-xs">
            <span class="text-muted-color">{{ t('stock-table.col-div') }}: {{ formatDividend(s.dividendEarnings) }}</span>
            <div class="flex items-center gap-1">
              <ActionButton action="move" v-tooltip.left="t('move-asset.tooltip')" @click.stop="openMoveDialog(s)" />
              <Button :icon="mobileExpanded[s.assetTicker] ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" text rounded severity="secondary" size="small" v-tooltip.left="t('stock-table.trades-for') + ' ' + s.assetTicker" @click.stop="toggleMobileExpand(s.assetTicker)" />
            </div>
          </div>
          <div v-if="mobileExpanded[s.assetTicker]" class="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
            <h5 class="mb-2 text-xs font-semibold">{{ t('stock-table.trades-for') }} {{ s.assetTicker }}</h5>
            <BrazilianStocksEvents :portfolioId="s.portfolioId || props.portfolioId || ''" :assetTicker="s.assetTicker" :currentPrice="Number(s.currentPrice ?? 0)" />
          </div>
        </div>
      </div>
    </div>

    <!-- DESKTOP: DataTable with sticky header and frozen first column -->
    <div class="hidden md:block">
      <DataTable
        ref="dt"
        v-model:expandedRows="expandedRows"
        :value="tableRows"
        dataKey="assetTicker"
        :filters="filters"
        filterDisplay="row"
        :globalFilterFields="['assetTicker', 'assetName', '_nameSort']"
        @rowExpand="onRowExpand"
        @rowCollapse="onRowCollapse"
        :loading="loading"
        :sortField="sortField"
        :sortOrder="sortOrder"
        @sort="onSort"
        scrollable
        class="sticky-header-table"
      >
        <template #header>
          <div class="flex flex-wrap justify-between items-center gap-3">
            <InputText v-model="filters.global.value" :placeholder="t('stock-table.search')" class="w-full md:w-auto" />
            <Button text icon="pi pi-minus" :label="t('stock-table.collapse-all')" @click="collapseAll" />
          </div>
        </template>

        <template #empty>{{ t('stock-table.no-assets') }}</template>
        <template #loading>{{ t('stock-table.loading') }}</template>

        <Column expander style="width: 3rem" frozen />

        <!-- Ticker + Name (frozen) -->
        <Column field="_nameSort" :header="t('stock-table.col-name')" sortable frozen style="min-width: 180px; max-width: 280px;">
          <template #body="{ data: s }">
            <div class="leading-tight min-w-0">
              <div class="font-semibold tracking-wide uppercase text-sm">{{ s.assetTicker }}</div>
              <div class="text-xs text-muted-color name-wrap" v-if="s.assetName">{{ s.assetName }}</div>
            </div>
          </template>
        </Column>

        <Column field="quantity" :header="t('stock-table.col-qty')" sortable style="min-width: 80px;">
          <template #body="{ data: s }">{{ int(s.quantity) }}</template>
        </Column>

        <Column field="averagePrice" :header="t('stock-table.col-avg')" sortable style="min-width: 100px;">
          <template #body="{ data: s }">{{ brl(s.averagePrice) }}</template>
        </Column>

        <Column field="currentPrice" :header="t('stock-table.col-price')" sortable style="min-width: 100px;">
          <template #body="{ data: s }">{{ brl(s.currentPrice) }}</template>
        </Column>

        <Column field="_valueSort" :header="t('stock-table.col-value')" sortable style="min-width: 120px;">
          <template #body="{ data: s }">{{ brl(s._valueSort) }}</template>
        </Column>

        <Column field="profitability" :header="t('stock-table.col-pl')" sortable style="min-width: 100px;">
          <template #body="{ data: s }">
            <span class="flex items-center gap-1 text-sm" :class="(s.profitability ?? 0) >= 0 ? 'text-emerald-600' : 'text-red-500'">
              {{ pct(s.profitability) }}
              <i :class="['pi text-xs', (s.profitability ?? 0) >= 0 ? 'pi-chevron-up' : 'pi-chevron-down']" />
            </span>
          </template>
        </Column>

        <Column field="_totalGainsSort" sortable style="min-width: 120px;">
          <template #header>
            <span class="flex items-center gap-1">
              {{ t('stock-table.col-total-gains') }}
              <i class="pi pi-info-circle text-xs text-surface-400" v-tooltip.top="t('stock-table.col-total-gains-tooltip')" />
            </span>
          </template>
          <template #body="{ data: s }">
            <span class="flex items-center gap-1 text-sm" :class="calcTotalGains(s) >= 0 ? 'text-emerald-600' : 'text-red-500'">
              {{ pct(calcTotalGains(s)) }}
              <i :class="['pi text-xs', calcTotalGains(s) >= 0 ? 'pi-chevron-up' : 'pi-chevron-down']" />
            </span>
          </template>
        </Column>

        <Column field="dividendEarnings" :header="t('stock-table.col-div')" sortable style="min-width: 100px;">
          <template #body="{ data: s }">{{ formatDividend(s.dividendEarnings) }}</template>
        </Column>

        <Column headerStyle="width: 3rem" bodyClass="text-center">
          <template #body="{ data: s }">
            <ActionButton action="move" v-tooltip.top="t('move-asset.tooltip')" @click.stop="openMoveDialog(s)" />
          </template>
        </Column>

        <template #expansion="{ data: stock }">
          <div class="p-4">
            <h5 class="mb-3 font-semibold">{{ t('stock-table.trades-for') }} {{ stock.assetTicker }}</h5>
            <BrazilianStocksEvents :portfolioId="stock.portfolioId || props.portfolioId || ''" :assetTicker="stock.assetTicker" :currentPrice="Number(stock.currentPrice ?? 0)" />
          </div>
        </template>
      </DataTable>
    </div>

    <Toast />

    <MoveAssetDialog
      v-model="moveDialogVisible"
      :assetTicker="moveAssetTicker"
      :assetName="moveAssetName"
      :assetType="moveAssetType"
      :sourcePortfolioId="props.portfolioId || ''"
      @moved="onAssetMoved"
      @error="onMoveError"
    />
  </div>
</template>

<style scoped>
.text-muted-color { @apply text-gray-500 dark:text-gray-400; }

.name-wrap {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
  line-height: 1.3;
}

/* Let the page handle vertical scroll; keep horizontal for frozen columns */
:deep(.sticky-header-table .p-datatable-table-container) {
  overflow-y: visible !important;
  overflow-x: auto;
}

/* Sticky header relative to viewport */
:deep(.sticky-header-table) .p-datatable-thead > tr > th {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--p-surface-0);
}

.dark :deep(.sticky-header-table) .p-datatable-thead > tr > th {
  background: var(--p-surface-900);
}

/* Frozen column background fix */
:deep(.sticky-header-table) {
  .p-datatable-frozen-column {
    background: var(--p-surface-0);
  }
}

.dark :deep(.sticky-header-table) {
  .p-datatable-frozen-column {
    background: var(--p-surface-900);
  }
}
</style>
