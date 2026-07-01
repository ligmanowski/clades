<script setup lang="ts">
import { ref, watch, onMounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Chart from 'primevue/chart'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import SelectButton from 'primevue/selectbutton'
import Card from 'primevue/card'
import FinancePortfolioSelector from '@/components/dropdown/FinancePortfolioSelector.vue'
import FinancePeriodSelector from '@/components/dropdown/FinancePeriodSelector.vue'
import FinanceMoney from '@/components/money/FinanceMoney.vue'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { PortfolioService } from '@/services/PortfolioService'
import { AmericanStockService } from '@/services/AmericanStockService'
import { CryptoService } from '@/services/CryptoService'
import { FixedIncomeService, type FixedIncomeAsset } from '@/services/FixedIncomeService'
import { ExchangeRateService } from '@/services/ExchangeRateService'
import UserService from '@/services/UserService'

const { t } = useI18n()

const num = (v: unknown, d = 0): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : d
}

/* ---------- Portfolio selection ---------- */
const pf = UsePortfolioSelection()

/* ---------- State ---------- */
const loading = ref(false)
const usdBrlRate = ref(5.0)

interface Flow {
  date: Date
  amountBRL: number          // always positive
  direction: 'in' | 'out'    // in = money added (BUY), out = money removed (SELL)
  source: string             // "Brazilian Stocks" | "American Stocks" | "Crypto" | "Fixed Income"
  ticker: string
}
const flows = ref<Flow[]>([])

/* ---------- Granularity (day/week/month) ---------- */
const granularity = ref<'day' | 'week' | 'month'>('month')
const granularityOptions = computed(() => [
  { label: t('report4.granularity-daily'), value: 'day' },
  { label: t('report4.granularity-weekly'), value: 'week' },
  { label: t('report4.granularity-monthly'), value: 'month' },
])

/* ---------- Period (time span) ---------- */
const selectedPeriod = ref<string>('12m')
const periodOptions = computed(() => [
  { label: t('report3.period-1m'), value: '1m' },
  { label: t('report3.period-3m'), value: '3m' },
  { label: t('report3.period-6m'), value: '6m' },
  { label: t('report3.period-12m'), value: '12m' },
  { label: t('report3.period-24m'), value: '24m' },
  { label: t('report3.period-36m'), value: '36m' },
  { label: t('report3.period-all'), value: 'all' },
])
const periodMonths = computed(() => {
  if (selectedPeriod.value === 'all') return Infinity
  return parseInt(selectedPeriod.value.replace('m', ''), 10) || 12
})
const periodCutoffDate = computed(() => {
  if (periodMonths.value === Infinity) return null
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth() - periodMonths.value + 1, 1)
})

/* ---------- Direction classification ---------- */
function directionOf(eventType: string): 'in' | 'out' | null {
  const t = (eventType || '').toUpperCase()
  if (t === 'BUY' || t === 'SUBSCRIPTION') return 'in'
  if (t === 'SELL') return 'out'
  return null // BONUS, SPLIT, MERGE, DIVIDEND… are not cash contributions
}

/* ---------- Build flows from all asset-class events ---------- */
async function loadData(portfolioId: string) {
  loading.value = true
  flows.value = []
  try {
    try {
      usdBrlRate.value = await ExchangeRateService.usdToBrlOn(new Date()) || 5.0
    } catch {
      usdBrlRate.value = 5.0
    }
    const fx = usdBrlRate.value

    const [brEvents, usEvents, cryptoEvents, fiList] = await Promise.all([
      PortfolioService.getBrazilianStockEvents(portfolioId, '').catch(() => []),
      AmericanStockService.events(portfolioId).catch(() => []),
      CryptoService.events(portfolioId).catch(() => []),
      FixedIncomeService.list(portfolioId).catch(() => [] as FixedIncomeAsset[]),
    ])

    const out: Flow[] = []

    // Brazilian stocks/FIIs (BRL)
    for (const e of (brEvents || [])) {
      const dir = directionOf((e as any).eventType)
      if (!dir) continue
      const amount = num((e as any).quantity) * num((e as any).currentPrice)
      if (amount <= 0) continue
      out.push({ date: new Date((e as any).date), amountBRL: amount, direction: dir, source: 'Brazilian Stocks', ticker: (e as any).assetTicker || '' })
    }

    // American stocks/REITs (USD -> BRL at the event's historical rate when available)
    for (const e of (usEvents || [])) {
      const dir = directionOf(e.eventType)
      if (!dir) continue
      const rate = num(e.exchangeRate) > 0 ? num(e.exchangeRate) : fx
      const amount = num(e.quantity) * num(e.currentPrice) * rate
      if (amount <= 0) continue
      out.push({ date: new Date(e.date), amountBRL: amount, direction: dir, source: 'American Stocks', ticker: e.assetTicker || '' })
    }

    // Crypto (USD -> BRL at the event's historical rate when available)
    for (const e of (cryptoEvents || [])) {
      const dir = directionOf(e.eventType)
      if (!dir) continue
      const rate = num(e.exchangeRate) > 0 ? num(e.exchangeRate) : fx
      const amount = num(e.quantity) * num(e.currentPrice) * rate
      if (amount <= 0) continue
      out.push({ date: new Date(e.date), amountBRL: amount, direction: dir, source: 'Crypto', ticker: e.assetTicker || '' })
    }

    // Fixed Income purchases (BRL). Redemptions aren't tracked as events yet.
    for (const a of (fiList || [])) {
      const invested = num((a as any).totalInvested)
      const d = (a as any).purchaseDate
      if (invested <= 0 || !d) continue
      out.push({ date: new Date(d), amountBRL: invested, direction: 'in', source: 'Fixed Income', ticker: (a as any).index || (a as any).bondCode || 'Fixed Income' })
    }

    flows.value = out.filter(f => f.date instanceof Date && !isNaN(f.date.getTime()))
  } catch (e) {
    console.error('[MoneyAddedReport] load error:', e)
    flows.value = []
  } finally {
    loading.value = false
  }
}

/* ---------- Period-filtered flows ---------- */
const periodFlows = computed(() => {
  const cutoff = periodCutoffDate.value
  if (!cutoff) return flows.value
  return flows.value.filter(f => f.date >= cutoff)
})

/* ---------- Bucketing ---------- */
function startOfWeek(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const day = (x.getDay() + 6) % 7 // Monday = 0
  x.setDate(x.getDate() - day)
  return x
}
function bucketKey(d: Date): string {
  const y = d.getFullYear()
  if (granularity.value === 'month') {
    return `${y}-${String(d.getMonth() + 1).padStart(2, '0')}`
  }
  const b = granularity.value === 'week' ? startOfWeek(d) : new Date(y, d.getMonth(), d.getDate())
  const m = String(b.getMonth() + 1).padStart(2, '0')
  const day = String(b.getDate()).padStart(2, '0')
  return `${b.getFullYear()}-${m}-${day}`
}
function bucketLabel(key: string): string {
  const parts = key.split('-').map(Number)
  if (granularity.value === 'month') {
    const date = new Date(parts[0], parts[1] - 1, 1)
    return date.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' })
  }
  const date = new Date(parts[0], parts[1] - 1, parts[2])
  return granularity.value === 'week'
    ? date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
    : date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: '2-digit' })
}

interface Bucket { key: string; moneyIn: number; moneyOut: number; net: number; cumulative: number }

const buckets = computed<Bucket[]>(() => {
  const map = new Map<string, { moneyIn: number; moneyOut: number }>()
  for (const f of periodFlows.value) {
    const k = bucketKey(f.date)
    const cur = map.get(k) || { moneyIn: 0, moneyOut: 0 }
    if (f.direction === 'in') cur.moneyIn += f.amountBRL
    else cur.moneyOut += f.amountBRL
    map.set(k, cur)
  }
  const sorted = Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]))
  let cumulative = 0
  return sorted.map(([key, v]) => {
    const net = v.moneyIn - v.moneyOut
    cumulative += net
    return { key, moneyIn: v.moneyIn, moneyOut: v.moneyOut, net, cumulative }
  })
})

/* ---------- Summary ---------- */
const totalIn = computed(() => periodFlows.value.filter(f => f.direction === 'in').reduce((s, f) => s + f.amountBRL, 0))
const totalOut = computed(() => periodFlows.value.filter(f => f.direction === 'out').reduce((s, f) => s + f.amountBRL, 0))
const netTotal = computed(() => totalIn.value - totalOut.value)

/** Number of CALENDAR periods between the first and last flow (inclusive), per the chosen
 *  granularity. Used for the average so avg × periods ≈ total (matching the Dashboard's
 *  "invested / months" intuition) rather than dividing by only the periods that had trades. */
const spanPeriods = computed(() => {
  const bs = buckets.value
  if (bs.length === 0) return 0
  const first = bs[0].key
  const last = bs[bs.length - 1].key
  if (granularity.value === 'month') {
    const [y1, m1] = first.split('-').map(Number)
    const [y2, m2] = last.split('-').map(Number)
    return (y2 * 12 + m2) - (y1 * 12 + m1) + 1
  }
  const days = Math.round((new Date(last).getTime() - new Date(first).getTime()) / 86400000)
  return granularity.value === 'week' ? Math.floor(days / 7) + 1 : days + 1
})
const avgPerPeriod = computed(() => spanPeriods.value > 0 ? netTotal.value / spanPeriods.value : 0)

/* ---------- Charts ---------- */
const flowChartData = ref<any>(null)
const flowChartOptions = ref<any>(null)
const cumulativeChartData = ref<any>(null)
const cumulativeChartOptions = ref<any>(null)

function formatCurrencyShort(value: number): string {
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (abs >= 1000) return `${sign}R$ ${(abs / 1000).toFixed(1)}k`
  return `${sign}R$ ${abs.toFixed(0)}`
}

function buildCharts() {
  const documentStyle = getComputedStyle(document.documentElement)
  const textColor = documentStyle.getPropertyValue('--p-text-color')
  const surfaceBorder = documentStyle.getPropertyValue('--p-surface-border')

  const labels = buckets.value.map(b => bucketLabel(b.key))

  // Money in (above axis, green) + money out (below axis, red), stacked
  flowChartData.value = {
    labels,
    datasets: [
      {
        type: 'bar',
        label: t('report4.money-in'),
        backgroundColor: '#10B981',
        data: buckets.value.map(b => b.moneyIn),
        stack: 'flow',
      },
      {
        type: 'bar',
        label: t('report4.money-out'),
        backgroundColor: '#EF4444',
        data: buckets.value.map(b => -b.moneyOut),
        stack: 'flow',
      },
      {
        type: 'line',
        label: t('report4.net'),
        borderColor: '#3B82F6',
        backgroundColor: '#3B82F6',
        data: buckets.value.map(b => b.net),
        tension: 0.3,
        fill: false,
      },
    ],
  }
  flowChartOptions.value = {
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { color: textColor } },
      tooltip: { callbacks: { label: (ctx: any) => `${ctx.dataset.label}: ${formatCurrencyShort(ctx.raw)}` } },
    },
    scales: {
      x: { stacked: true, ticks: { color: textColor }, grid: { color: surfaceBorder } },
      y: { stacked: true, ticks: { color: textColor, callback: (v: number) => formatCurrencyShort(v) }, grid: { color: surfaceBorder } },
    },
  }

  // Cumulative net contributions (running total)
  cumulativeChartData.value = {
    labels,
    datasets: [{
      label: t('report4.cumulative-net'),
      borderColor: '#8B5CF6',
      backgroundColor: 'rgba(139,92,246,0.15)',
      data: buckets.value.map(b => b.cumulative),
      tension: 0.3,
      fill: true,
    }],
  }
  cumulativeChartOptions.value = {
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { ticks: { color: textColor }, grid: { color: surfaceBorder } },
      y: { ticks: { color: textColor, callback: (v: number) => formatCurrencyShort(v) }, grid: { color: surfaceBorder } },
    },
  }
}

watch([buckets, granularity], () => { if (flows.value.length > 0) buildCharts() }, { deep: false })

/* ---------- Lifecycle ---------- */
onMounted(async () => {
  await pf.whenReady()
  if (pf.selectedId.value) {
    await loadData(pf.selectedId.value)
    buildCharts()
  }
})

watch(() => pf.selectedId.value, async (id) => {
  if (!pf.ready.value) return
  flows.value = []
  flowChartData.value = null
  cumulativeChartData.value = null
  if (id) {
    await loadData(id)
    buildCharts()
  }
})

function onPortfolioChange(payload: any) {
  if (typeof payload === 'string') pf.selectedId.value = payload
  else if (payload && typeof payload === 'object') pf.selectedId.value = payload.id ?? payload.value ?? null
  else pf.selectedId.value = null as any
}

function formatDate(key: string): string {
  return bucketLabel(key)
}
</script>

<template>
  <div class="p-4 space-y-4">
    <h1 class="text-2xl font-semibold">{{ t('report4.title') }}</h1>
    <p class="text-color-secondary">{{ t('report4.description') }}</p>

    <!-- Selectors -->
    <div class="flex flex-col sm:flex-row gap-4 items-start sm:items-end">
      <div class="w-full sm:flex-1">
        <FinancePortfolioSelector :model-value="pf.selectedId.value" @update:model-value="onPortfolioChange" />
      </div>
      <div class="w-full sm:flex-1">
        <FinancePeriodSelector v-model="selectedPeriod" :options="periodOptions" />
      </div>
      <div class="w-full sm:w-auto">
        <SelectButton v-model="granularity" :options="granularityOptions" optionLabel="label" optionValue="value" :allowEmpty="false" />
      </div>
    </div>

    <!-- Loading -->
    <div v-if="!pf.ready.value || loading" class="text-center py-8">
      <i class="pi pi-spin pi-spinner text-4xl text-primary"></i>
      <p class="mt-2">{{ t('report4.loading') }}</p>
    </div>

    <div v-else-if="!pf.selectedId.value" class="text-center py-8">
      <i class="pi pi-info-circle text-4xl text-color-secondary"></i>
      <p class="mt-2">{{ t('report4.select-portfolio') }}</p>
    </div>

    <div v-else-if="periodFlows.length === 0" class="text-center py-8">
      <i class="pi pi-wallet text-4xl text-color-secondary"></i>
      <p class="mt-2">{{ t('report4.no-data') }}</p>
    </div>

    <div v-else class="space-y-6">
      <!-- Metric explanation -->
      <div class="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 p-3 flex gap-2 text-sm text-blue-800 dark:text-blue-200">
        <i class="pi pi-info-circle mt-0.5" />
        <span>{{ t('report4.metric-note') }}</span>
      </div>

      <!-- Summary Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card class="h-full border border-surface border-l-4 border-l-green-500 shadow-none">
          <template #content>
            <div class="flex justify-between gap-4">
              <div class="flex flex-col gap-1 flex-1 min-w-0">
                <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('report4.total-invested') }}</span>
                <span class="font-bold text-lg text-emerald-600"><FinanceMoney :value="totalIn" /></span>
                <span class="text-xs text-surface-400">{{ t('report4.total-invested-help') }}</span>
              </div>
              <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #10B981; color:#fff;"><i class="pi pi-arrow-down" /></span>
            </div>
          </template>
        </Card>
        <Card class="h-full border border-surface border-l-4 border-l-red-500 shadow-none">
          <template #content>
            <div class="flex justify-between gap-4">
              <div class="flex flex-col gap-1 flex-1 min-w-0">
                <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('report4.total-withdrawn') }}</span>
                <span class="font-bold text-lg text-red-600"><FinanceMoney :value="totalOut" /></span>
                <span class="text-xs text-surface-400">{{ t('report4.total-withdrawn-help') }}</span>
              </div>
              <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #EF4444; color:#fff;"><i class="pi pi-arrow-up" /></span>
            </div>
          </template>
        </Card>
        <Card class="h-full border border-surface border-l-4 border-l-blue-500 shadow-none">
          <template #content>
            <div class="flex justify-between gap-4">
              <div class="flex flex-col gap-1 flex-1 min-w-0">
                <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('report4.net-contributions') }}</span>
                <span class="font-bold text-lg" :class="netTotal >= 0 ? 'text-emerald-600' : 'text-red-600'"><FinanceMoney :value="netTotal" /></span>
                <span class="text-xs text-surface-400">{{ t('report4.net-contributions-help') }}</span>
              </div>
              <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #3B82F6; color:#fff;"><i class="pi pi-dollar" /></span>
            </div>
          </template>
        </Card>
        <Card class="h-full border border-surface border-l-4 border-l-purple-500 shadow-none">
          <template #content>
            <div class="flex justify-between gap-4">
              <div class="flex flex-col gap-1 flex-1 min-w-0">
                <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('report4.avg-per-period') }}</span>
                <span class="font-bold text-lg text-primary"><FinanceMoney :value="avgPerPeriod" /></span>
                <span class="text-xs text-surface-400">{{ t('report4.avg-per-period-help') }}</span>
              </div>
              <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #8B5CF6; color:#fff;"><i class="pi pi-calendar" /></span>
            </div>
          </template>
        </Card>
      </div>

      <!-- Charts -->
      <div class="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div v-if="flowChartData" class="card p-4 min-w-0">
          <h3 class="text-lg font-semibold mb-4">{{ t('report4.flow-chart-title') }}</h3>
          <Chart type="bar" :data="flowChartData" :options="flowChartOptions" style="width: 100%; height: 320px;" />
        </div>
        <div v-if="cumulativeChartData" class="card p-4 min-w-0">
          <h3 class="text-lg font-semibold mb-4">{{ t('report4.cumulative-chart-title') }}</h3>
          <Chart type="line" :data="cumulativeChartData" :options="cumulativeChartOptions" style="width: 100%; height: 320px;" />
        </div>
      </div>

      <!-- Table -->
      <div class="card p-4">
        <h3 class="text-lg font-semibold mb-4">{{ t('report4.breakdown') }}</h3>
        <DataTable :value="[...buckets].reverse()" paginator :rows="20" :rowsPerPageOptions="[10, 20, 50, 100]" stripedRows responsiveLayout="scroll">
          <Column field="key" :header="t('report4.period-col')" sortable style="width: 140px">
            <template #body="{ data }">{{ formatDate(data.key) }}</template>
          </Column>
          <Column field="moneyIn" :header="t('report4.money-in')" sortable headerClass="text-right" bodyClass="text-right">
            <template #body="{ data }"><span class="text-emerald-600 font-semibold"><FinanceMoney :value="data.moneyIn" /></span></template>
          </Column>
          <Column field="moneyOut" :header="t('report4.money-out')" sortable headerClass="text-right" bodyClass="text-right">
            <template #body="{ data }"><span class="text-red-600 font-semibold"><FinanceMoney :value="data.moneyOut" /></span></template>
          </Column>
          <Column field="net" :header="t('report4.net')" sortable headerClass="text-right" bodyClass="text-right">
            <template #body="{ data }"><span :class="data.net >= 0 ? 'text-emerald-600' : 'text-red-600'" class="font-semibold"><FinanceMoney :value="data.net" /></span></template>
          </Column>
          <Column field="cumulative" :header="t('report4.cumulative-net')" sortable headerClass="text-right" bodyClass="text-right">
            <template #body="{ data }"><FinanceMoney :value="data.cumulative" /></template>
          </Column>
        </DataTable>
        <p class="text-xs text-color-secondary mt-3">{{ t('report4.fi-note') }}</p>
      </div>
    </div>
  </div>
</template>
