<!-- AmericanStocksTable.vue (responsive: cards mobile, DataTable desktop with sticky header/column) -->
<script setup lang="ts">
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import Dropdown from 'primevue/dropdown'
import Calendar from 'primevue/calendar'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Toast from 'primevue/toast'
import { useToast } from 'primevue/usetoast'
import AmericanStocksEvents from './AmericanStocksEvents.vue'
import MoveAssetDialog from '@/components/dialog/MoveAssetDialog.vue'
import type { AssetLedgerResponse } from '@/services/PortfolioService'
import { AmericanStockService, type AddAmericanStockLedgerRequest } from '@/services/AmericanStockService'
import { ExchangeRateService } from '@/services/ExchangeRateService'
import { useBudgetIntegration } from '@/composables/useBudgetIntegration'
import ActionButton from '@/components/button/ActionButton.vue'

const { t } = useI18n()
const { recordAssetPurchase } = useBudgetIntegration()

const props = defineProps<{ portfolioId?: string; data?: AssetLedgerResponse[] | null | undefined }>()
const emit = defineEmits<{ (e: 'refresh'): void }>()
const toast = useToast()

/* -------- move dialog state -------- */
const moveDialogVisible = ref(false)
const moveAssetTicker = ref('')
const moveAssetName = ref('')
const moveAssetType = ref<'american-stock' | 'reit'>('american-stock')

function openMoveDialog(row: AssetLedgerResponse) {
  moveAssetTicker.value = row.assetTicker
  moveAssetName.value = row.assetName
  const type = ((row as any)?.assetType || '').toLowerCase()
  moveAssetType.value = type === 'reit' ? 'reit' : 'american-stock'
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

const DEFAULT_ASSET_SOURCE = 'USER' as const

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
  if (!props.portfolioId) return
  loading.value = true
  try {
    serverRows.value = await AmericanStockService.list(props.portfolioId)
  } catch (e) {
    console.error('[AmericanStocksTable] load failed:', e)
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(() => props.portfolioId, load)

/* -------- table rows -------- */
const baseRows = computed<AssetLedgerResponse[]>(() =>
  Array.isArray(props.data) ? props.data : serverRows.value
)
const preFilteredData = computed<AssetLedgerResponse[]>(() =>
  Array.isArray(baseRows.value) ? baseRows.value.filter(r => Number(r?.quantity ?? 0) > 0) : []
)

function getRowValue(s: AssetLedgerResponse): number {
  const backend = Number((s as any)?.totalCurrentValue)
  if (Number.isFinite(backend) && backend !== 0) return backend
  return Number(s?.quantity ?? 0) * Number(s?.currentPrice ?? 0)
}

const tableRows = computed(() =>
  preFilteredData.value.map((s) => {
    const ticker = String(s.assetTicker ?? '').toUpperCase().trim()
    const name = String(s.assetName ?? '').toUpperCase().trim()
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
function onRowExpand(_e: any) {}
function onRowCollapse(_e: any) {}

/* -------- formatting -------- */
const usdFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
const pctFmt = (n: number) => `${n.toFixed(2)}%`
const usd = (v: any) => usdFmt.format(Number(v) || 0)
const pct = (v: any) => pctFmt(Number(v) || 0)
const int = (v: any) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : 0)

const formatDividend = (value: any): string => {
  const num = Number(value) || 0
  if (num === 0) return '-'
  return usdFmt.format(num)
}

function calcTotalGains(s: AssetLedgerResponse): number {
  const currentValue = getRowValue(s)
  const dividends = Number((s as any)?.dividendEarnings) || 0
  const invested = Number((s as any)?.totalInvested) || (Number(s?.quantity ?? 0) * Number(s?.averagePrice ?? 0))
  if (invested <= 0) return 0
  return ((currentValue + dividends - invested) / invested) * 100
}

/* -------- Add entry dialog -------- */
type AddForm = Omit<AddAmericanStockLedgerRequest, 'eventDate' | 'assetSource'> & { eventDate: Date }

const addVisible = ref(false)
const saving = ref(false)
const rateLoading = ref(false)
const eventTypes = [{ label: 'BUY', value: 'BUY' }, { label: 'SELL', value: 'SELL' }]

const form = ref<AddForm>({
  portfolioId: '',
  name: '',
  ticker: '',
  broker: '',
  exchange: '',
  eventDate: new Date(),
  purchasePrice: 0,
  quantity: 1,
  eventType: 'BUY',
  fromCurrency: 'BRL',
  toCurrency: 'USD',
  exchangeRate: 0,
  otherCosts: 0,
  otherCostsCurrency: '',
})

const nameDirty = ref(false)
const exchangeDirty = ref(false)
const triedSubmit = ref(false)
const errors = ref<Record<string, string>>({})

function computeErrors(f = form.value) {
  const e: Record<string, string> = {}
  if (!f.ticker?.trim()) e.ticker = 'Ticker is required.'
  if (!(f.eventDate instanceof Date) || isNaN(f.eventDate.getTime())) e.eventDate = 'Date is required.'
  if (!f.eventType) e.eventType = 'Event is required.'
  if (f.quantity == null || Number(f.quantity) <= 0) e.quantity = 'Quantity must be greater than 0.'
  if (f.purchasePrice != null && Number(f.purchasePrice) < 0) e.purchasePrice = 'Purchase price cannot be negative.'
  if (!f.fromCurrency?.trim()) e.fromCurrency = 'From currency is required.'
  if (!f.toCurrency?.trim()) e.toCurrency = 'To currency is required.'
  if (f.exchangeRate == null || Number(f.exchangeRate) <= 0) e.exchangeRate = 'Exchange rate must be greater than 0.'
  if (!f.broker?.trim()) e.broker = 'Broker is required.'
  if (!f.exchange?.trim()) e.exchange = 'Exchange is required.'
  const oc = Number(f.otherCosts || 0)
  const occ = (f.otherCostsCurrency || '').trim()
  if (oc > 0 && !occ) e.otherCostsCurrency = 'Costs currency is required when other costs > 0.'
  if (oc < 0) e.otherCosts = 'Other costs cannot be negative.'
  return e
}
const isValid = computed(() => Object.keys(computeErrors()).length === 0)
watch(form, () => { errors.value = computeErrors() }, { deep: true })

const tickerLookupBusy = ref(false)
const tickerLookupError = ref('')
let debounceHandle: ReturnType<typeof setTimeout> | null = null
let lookupSeq = 0

function openAdd() {
  form.value = {
    portfolioId: props.portfolioId ?? '',
    name: '',
    ticker: '',
    broker: '',
    exchange: '',
    eventDate: new Date(),
    purchasePrice: 0,
    quantity: 1,
    eventType: 'BUY',
    fromCurrency: 'BRL',
    toCurrency: 'USD',
    exchangeRate: 0,
    otherCosts: 0,
    otherCostsCurrency: '',
  }
  nameDirty.value = false
  exchangeDirty.value = false
  triedSubmit.value = false
  errors.value = {}
  tickerLookupBusy.value = false
  tickerLookupError.value = ''
  if (debounceHandle) { clearTimeout(debounceHandle); debounceHandle = null }
  lookupSeq++
  addVisible.value = true
  autofillExchangeRate(form.value.eventDate)
}

async function autofillExchangeRate(d: Date) {
  if (!(d instanceof Date) || isNaN(d.getTime())) return
  rateLoading.value = true
  try {
    const rate = await ExchangeRateService.usdToBrlOn(d)
    if (rate) {
      form.value.exchangeRate = Number(rate.toFixed(4))
      toast.add({ severity: 'info', summary: 'PTAX rate applied', detail: `USD→BRL ${rate.toFixed(4)}`, life: 1500 })
    }
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'Rate fetch failed', detail: e?.message ?? 'Network error', life: 2200 })
  } finally { rateLoading.value = false }
}
watch(() => form.value.eventDate, (d) => { if (d instanceof Date) autofillExchangeRate(d) })

function sanitizeTicker(t: string): string {
  return (t || '').toUpperCase().replace(/[^A-Z0-9.\-]/g, '')
}
function onTickerInput() {
  form.value.ticker = sanitizeTicker(form.value.ticker)
  tickerLookupError.value = ''
  if (debounceHandle) clearTimeout(debounceHandle)
  if ((form.value.ticker || '').length >= 3) debounceHandle = setTimeout(triggerLookupNow, 280)
}
function triggerLookupNow() {
  if (debounceHandle) { clearTimeout(debounceHandle); debounceHandle = null }
  const t = sanitizeTicker(form.value.ticker)
  if (!t) return
  void doLookup(t)
}
onBeforeUnmount(() => { if (debounceHandle) clearTimeout(debounceHandle) })

async function doLookup(t: string) {
  const mySeq = ++lookupSeq
  tickerLookupBusy.value = true
  tickerLookupError.value = ''
  try {
    const info = await AmericanStockService.lookup(t)
    if (mySeq !== lookupSeq) return
    if (info && info.ticker?.toUpperCase() === t.toUpperCase()) {
      if (!nameDirty.value || !form.value.name) form.value.name = info.name ?? ''
      if (!exchangeDirty.value || !form.value.exchange) form.value.exchange = info.exchange ?? ''
    } else {
      if (!nameDirty.value) form.value.name = ''
      if (!exchangeDirty.value) form.value.exchange = ''
    }
  } catch {
    if (mySeq === lookupSeq) tickerLookupError.value = 'Lookup failed'
  } finally {
    if (mySeq === lookupSeq) tickerLookupBusy.value = false
  }
}

function onNameInput(e: any) {
  nameDirty.value = true
  form.value.name = e?.target?.value ?? form.value.name
}
function onExchangeInput(e: any) {
  exchangeDirty.value = true
  form.value.exchange = e?.target?.value ?? form.value.exchange
}
function onCurrencyUpper(which: 'from' | 'to' | 'other') {
  if (which === 'from') form.value.fromCurrency = (form.value.fromCurrency || '').toUpperCase()
  else if (which === 'to') form.value.toCurrency = (form.value.toCurrency || '').toUpperCase()
  else form.value.otherCostsCurrency = (form.value.otherCostsCurrency || '').toUpperCase()
}

async function submit() {
  triedSubmit.value = true
  errors.value = computeErrors()
  if (!isValid.value) {
    toast.add({ severity: 'warn', summary: 'Please fix the highlighted fields', life: 2200 })
    return
  }
  try {
    if (!props.portfolioId) {
      toast.add({ severity: 'warn', summary: 'Portfolio required', detail: 'Provide a portfolioId to add entries.', life: 2500 })
      return
    }
    saving.value = true
    const oc = Number(form.value.otherCosts || 0)
    let occ = (form.value.otherCostsCurrency || '').trim()
    if (oc <= 0) occ = ''
    else if (!occ) occ = 'USD'
    const payload: AddAmericanStockLedgerRequest = {
      ...form.value,
      portfolioId: props.portfolioId,
      eventDate: form.value.eventDate.toISOString(),
      otherCostsCurrency: occ,
      otherCosts: oc,
      assetSource: DEFAULT_ASSET_SOURCE,
    }
    await AmericanStockService.add(payload)
    toast.add({ severity: 'success', summary: 'Entry added', life: 1600 })
    // Fire-and-forget: sync BUY to budget as Saving / Asset Building
    if (form.value.eventType === 'BUY') {
      recordAssetPurchase({
        amountBrl: Number(form.value.quantity || 0) * Number(form.value.purchasePrice || 0) * Number(form.value.exchangeRate || 0),
        date: form.value.eventDate,
        description: form.value.ticker,
      })
    }
    await load()
    emit('refresh')
    addVisible.value = false
  } catch (e: any) {
    console.error('[AmericanStocksTable] add failed:', e)
    toast.add({ severity: 'error', summary: 'Add failed', detail: e?.message ?? 'Unexpected error', life: 3000 })
  } finally { saving.value = false }
}
</script>

<template>
  <div class="card">
    <!-- MOBILE: Cards (below md) -->
    <div class="md:hidden">
      <div class="flex gap-2 mb-3">
        <InputText v-model="filters.global.value" :placeholder="t('stock-table.search')" class="flex-1" />
        <ActionButton action="add-header" @click="openAdd()" v-tooltip="t('stock-table.add-entry')" />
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
            {{ int(s.quantity) }} × {{ usd(s.currentPrice) }} = <span class="font-semibold text-surface-900 dark:text-surface-0">{{ usd(s._valueSort) }}</span>
          </div>
          <div class="flex justify-between items-center text-xs mb-1">
            <span class="text-muted-color">{{ t('stock-table.col-avg') }}: {{ usd(s.averagePrice) }}</span>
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
            <AmericanStocksEvents :portfolioId="s.portfolioId || props.portfolioId || ''" :assetTicker="s.assetTicker" :currentPrice="Number(s.currentPrice ?? 0)" />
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
            <div class="flex flex-wrap justify-end gap-2">
              <Button text icon="pi pi-minus" :label="t('stock-table.collapse-all')" @click="collapseAll" />
              <ActionButton action="add-header" :label="t('stock-table.add-entry')" @click="openAdd()" />
            </div>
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
          <template #body="{ data: s }">{{ usd(s.averagePrice) }}</template>
        </Column>

        <Column field="currentPrice" :header="t('stock-table.col-price')" sortable style="min-width: 100px;">
          <template #body="{ data: s }">{{ usd(s.currentPrice) }}</template>
        </Column>

        <Column field="_valueSort" :header="t('stock-table.col-value')" sortable style="min-width: 120px;">
          <template #body="{ data: s }">{{ usd(s._valueSort) }}</template>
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
            <AmericanStocksEvents :portfolioId="stock.portfolioId || props.portfolioId || ''" :assetTicker="stock.assetTicker" :currentPrice="Number(stock.currentPrice ?? 0)" />
          </div>
        </template>
      </DataTable>
    </div>

    <Toast />

    <!-- Add-entry dialog -->
    <Dialog v-model:visible="addVisible" header="Add American Stock Entry" modal :style="{ width: '36rem' }" @keydown.enter.prevent="submit">
      <div class="grid grid-cols-2 gap-3">
        <div class="col-span-2">
          <label class="block text-sm mb-1">Name</label>
          <InputText :modelValue="form.name" placeholder="Auto-filled by ticker (if known)" @input="onNameInput" />
          <small class="text-muted-color block mt-1">Auto-filled from ticker (if available)</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Ticker <span class="text-red-500">*</span></label>
          <InputText v-model="form.ticker" class="uppercase" placeholder="JNJ" :invalid="triedSubmit && !!errors.ticker" @input="onTickerInput" @blur="triggerLookupNow" />
          <small v-if="tickerLookupBusy" class="text-muted-color block mt-1">Looking up…</small>
          <small v-if="tickerLookupError" class="text-red-500 block mt-1">{{ tickerLookupError }}</small>
          <small v-if="triedSubmit && errors.ticker" class="text-red-500 block mt-1">{{ errors.ticker }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Date <span class="text-red-500">*</span></label>
          <Calendar v-model="form.eventDate" dateFormat="yy-mm-dd" showIcon :invalid="triedSubmit && !!errors.eventDate" :pt="{ root: { class: 'w-full' }, input: { class: 'w-full' } }" />
          <small v-if="triedSubmit && errors.eventDate" class="text-red-500 block mt-1">{{ errors.eventDate }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Event <span class="text-red-500">*</span></label>
          <Dropdown v-model="form.eventType" :options="eventTypes" optionLabel="label" optionValue="value" :invalid="triedSubmit && !!errors.eventType" />
          <small v-if="triedSubmit && errors.eventType" class="text-red-500 block mt-1">{{ errors.eventType }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Quantity <span class="text-red-500">*</span></label>
          <InputNumber v-model="form.quantity" mode="decimal" :min="0.01" :step="0.01" :useGrouping="false" :minFractionDigits="2" :maxFractionDigits="4" showButtons buttonLayout="horizontal" :invalid="triedSubmit && !!errors.quantity" :pt="{ root: { class: 'w-40 sm:w-44 overflow-hidden' }, input: { class: 'w-full text-right' }, incrementbutton: { class: 'w-9' }, decrementbutton: { class: 'w-9' } }">
            <template #incrementbuttonicon><span class="pi pi-plus" /></template>
            <template #decrementbuttonicon><span class="pi pi-minus" /></template>
          </InputNumber>
          <small v-if="triedSubmit && errors.quantity" class="text-red-500 block mt-1">{{ errors.quantity }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Purchase price</label>
          <InputNumber v-model="form.purchasePrice" mode="decimal" :min="0" :useGrouping="false" :allowEmpty="true" :step="0.01" :minFractionDigits="2" :maxFractionDigits="2" :invalid="triedSubmit && !!errors.purchasePrice" />
          <small v-if="triedSubmit && errors.purchasePrice" class="text-red-500 block mt-1">{{ errors.purchasePrice }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">From currency <span class="text-red-500">*</span></label>
          <InputText v-model="form.fromCurrency" placeholder="BRL" @input="onCurrencyUpper('from')" :invalid="triedSubmit && !!errors.fromCurrency" />
          <small v-if="triedSubmit && errors.fromCurrency" class="text-red-500 block mt-1">{{ errors.fromCurrency }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">To currency <span class="text-red-500">*</span></label>
          <InputText v-model="form.toCurrency" placeholder="USD" @input="onCurrencyUpper('to')" :invalid="triedSubmit && !!errors.toCurrency" />
          <small v-if="triedSubmit && errors.toCurrency" class="text-red-500 block mt-1">{{ errors.toCurrency }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Exchange rate <span class="text-red-500">*</span></label>
          <InputNumber v-model="form.exchangeRate" :min="0" :useGrouping="false" :step="0.0001" :minFractionDigits="2" :maxFractionDigits="6" :invalid="triedSubmit && !!errors.exchangeRate" />
          <small class="text-muted-color block mt-1">Auto-filled from PTAX by date</small>
          <small v-if="triedSubmit && errors.exchangeRate" class="text-red-500 block mt-1">{{ errors.exchangeRate }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Broker <span class="text-red-500">*</span></label>
          <InputText v-model="form.broker" placeholder="TD Ameritrade" :invalid="triedSubmit && !!errors.broker" />
          <small v-if="triedSubmit && errors.broker" class="text-red-500 block mt-1">{{ errors.broker }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Exchange <span class="text-red-500">*</span></label>
          <InputText :modelValue="form.exchange" placeholder="NYSE/NASDAQ" @input="onExchangeInput" :invalid="triedSubmit && !!errors.exchange" />
          <small class="text-muted-color block mt-1">Auto-filled from ticker (if available)</small>
          <small v-if="triedSubmit && errors.exchange" class="text-red-500 block mt-1">{{ errors.exchange }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Other costs</label>
          <InputNumber v-model="form.otherCosts" :min="0" :useGrouping="false" mode="decimal" :step="0.01" :minFractionDigits="2" :maxFractionDigits="2" :invalid="triedSubmit && !!errors.otherCosts" />
          <small v-if="triedSubmit && errors.otherCosts" class="text-red-500 block mt-1">{{ errors.otherCosts }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Costs currency</label>
          <InputText v-model="form.otherCostsCurrency" placeholder="(leave empty if 0)" @input="onCurrencyUpper('other')" :invalid="triedSubmit && !!errors.otherCostsCurrency" />
          <small v-if="triedSubmit && errors.otherCostsCurrency" class="text-red-500 block mt-1">{{ errors.otherCostsCurrency }}</small>
        </div>
      </div>

      <template #footer>
        <div class="flex items-center justify-between w-full">
          <Button type="button" label="Get rate" icon="pi pi-refresh" :loading="rateLoading" @click="autofillExchangeRate(form.eventDate)" />
          <div class="space-x-2">
            <Button label="Cancel" text @click="addVisible = false" />
            <Button label="Save" icon="pi pi-check" :loading="saving" @click="submit()" />
          </div>
        </div>
      </template>
    </Dialog>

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
