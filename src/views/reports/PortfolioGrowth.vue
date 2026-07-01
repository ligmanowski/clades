<script setup lang="ts">
import { ref, watch, onMounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Chart from 'primevue/chart'
import SelectButton from 'primevue/selectbutton'
import FinancePortfolioSelector from '@/components/dropdown/FinancePortfolioSelector.vue'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { PortfolioService, type PortfolioResponse, type PortfolioHistoricalValueResponse, type AssetLedgerResponse } from '@/services/PortfolioService'
import { FixedIncomeService, type FixedIncomeAsset } from '@/services/FixedIncomeService'
import { ExchangeRateService } from '@/services/ExchangeRateService'
import UserService from '@/services/UserService'

const { t } = useI18n()

/* ---------- Helpers ---------- */
const num = (v: unknown, d = 0): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : d
}

/* ---------- Portfolio selection ---------- */
const pf = UsePortfolioSelection()

/* ---------- State ---------- */
const portfolio = ref<PortfolioResponse | null>(null)
const fiAssets = ref<FixedIncomeAsset[] | null>(null)
const historicalData = ref<PortfolioHistoricalValueResponse | null>(null)
const loading = ref(false)

/* ---------- Today's USD→BRL from PTAX ---------- */
const usdBrlToday = ref<number | null>(null)

async function loadFxToday() {
  try {
    usdBrlToday.value = await ExchangeRateService.usdToBrlOn(new Date())
  } catch {
    usdBrlToday.value = null
  }
}

/* ---------- Average USD→BRL (VWAP from USD positions) ---------- */
const avgUsdBrlVWAP = computed(() => {
  if (!portfolio.value) return 0
  const usRows = (portfolio.value.americanStockSummaries as AssetLedgerResponse[] || [])
    .filter(r => num((r as any)?.quantity) > 0)

  let totalInvestedUSD = 0
  let totalInvestedBRL = 0

  for (const r of usRows) {
    const investedUSD = num((r as any)?.totalInvested)
    const fxAvg = num((r as any)?.averageExchangeRate)
    if (investedUSD > 0 && fxAvg > 0) {
      totalInvestedUSD += investedUSD
      totalInvestedBRL += investedUSD * fxAvg
    }
  }

  return totalInvestedUSD > 0 ? totalInvestedBRL / totalInvestedUSD : 0
})

/* ---------- KPI Calculations (matching Dashboard.vue logic exactly) ---------- */
const INVESTED_KEYS = ['totalInvested', 'invested', 'investmentValue', 'totalInvestment', 'investedValue']

function stockRowCurrentValue(s: AssetLedgerResponse): number {
  const backend = num((s as any)?.totalCurrentValue)
  if (backend !== 0) return backend
  return num(s?.quantity) * num(s?.currentPrice)
}

function stockRowCurrentValueUSD(r: AssetLedgerResponse): number {
  const backendUSD = num((r as any)?.totalCurrentValue)
  return backendUSD !== 0 ? backendUSD : num(r?.quantity) * num(r?.currentPrice)
}

/* Brazilian stocks (excluding FIIs) */
const brAllRows = computed<AssetLedgerResponse[]>(() =>
  Array.isArray(portfolio.value?.brazilianStockSummaries)
    ? portfolio.value!.brazilianStockSummaries.filter(r => num(r?.quantity) > 0)
    : []
)
const brRows = computed<AssetLedgerResponse[]>(() =>
  brAllRows.value.filter(r => (r as any)?.assetType !== 'fii')
)
const brTotal = computed(() => brRows.value.reduce((sum, r) => sum + stockRowCurrentValue(r), 0))
const brInvested = computed(() =>
  brRows.value.reduce((sum, r: any) => {
    for (const k of INVESTED_KEYS) {
      const val = num(r?.[k])
      if (val) return sum + val
    }
    return sum + num(r?.quantity) * num(r?.averagePrice)
  }, 0)
)

/* Brazilian FIIs */
const fiiRows = computed<AssetLedgerResponse[]>(() =>
  brAllRows.value.filter(r => (r as any)?.assetType === 'fii')
)
const fiiTotal = computed(() => fiiRows.value.reduce((sum, r) => sum + stockRowCurrentValue(r), 0))
const fiiInvested = computed(() =>
  fiiRows.value.reduce((sum, r: any) => {
    for (const k of INVESTED_KEYS) {
      const val = num(r?.[k])
      if (val) return sum + val
    }
    return sum + num(r?.quantity) * num(r?.averagePrice)
  }, 0)
)

/* Fixed income */
const fiTotal = computed(() =>
  (fiAssets.value ?? []).reduce((s, r) => s + (num(r?.quantity) > 0 ? num(r?.currentValue) : 0), 0)
)
const fiInvested = computed(() =>
  (fiAssets.value ?? []).reduce((s, r) => s + (num(r?.quantity) > 0 ? num((r as any)?.totalInvested) : 0), 0)
)

/* American stocks (excluding REITs) */
const usAllRows = computed<AssetLedgerResponse[]>(() =>
  Array.isArray(portfolio.value?.americanStockSummaries)
    ? (portfolio.value!.americanStockSummaries as any[]).filter(r => num((r as any)?.quantity) > 0) as AssetLedgerResponse[]
    : []
)
const usRows = computed<AssetLedgerResponse[]>(() =>
  usAllRows.value.filter(r => (r as any)?.assetType !== 'reit')
)
const usInvestedBRL = computed(() =>
  usRows.value.reduce((sum, r: any) => {
    const investedUSD = num(r?.totalInvested)
    const fxAvg = num(r?.averageExchangeRate)
    return sum + (fxAvg > 0 ? investedUSD * fxAvg : 0)
  }, 0)
)
const usTotalBRL = computed(() =>
  usRows.value.reduce((sum, r: any) => {
    const rowUSD = stockRowCurrentValueUSD(r)
    const fxToday = num(usdBrlToday.value, 0)
    const fxRow = num(r?.currentExchangeRate) || num(r?.averageExchangeRate)
    const fx = fxToday > 0 ? fxToday : fxRow
    return sum + (fx > 0 ? rowUSD * fx : 0)
  }, 0)
)

/* American REITs */
const reitRows = computed<AssetLedgerResponse[]>(() =>
  usAllRows.value.filter(r => (r as any)?.assetType === 'reit')
)
const reitInvestedBRL = computed(() =>
  reitRows.value.reduce((sum, r: any) => {
    const investedUSD = num(r?.totalInvested)
    const fxAvg = num(r?.averageExchangeRate)
    return sum + (fxAvg > 0 ? investedUSD * fxAvg : 0)
  }, 0)
)
const reitTotalBRL = computed(() =>
  reitRows.value.reduce((sum, r: any) => {
    const rowUSD = stockRowCurrentValueUSD(r)
    const fxToday = num(usdBrlToday.value, 0)
    const fxRow = num(r?.currentExchangeRate) || num(r?.averageExchangeRate)
    const fx = fxToday > 0 ? fxToday : fxRow
    return sum + (fx > 0 ? rowUSD * fx : 0)
  }, 0)
)

/* Total KPIs (same calculation as Dashboard.vue) */
const clientInvestedBRL = computed(() => brInvested.value + fiiInvested.value + fiInvested.value + usInvestedBRL.value + reitInvestedBRL.value)
const clientCurrentBRL = computed(() => brTotal.value + fiiTotal.value + fiTotal.value + usTotalBRL.value + reitTotalBRL.value)
const totalPnL = computed(() => clientCurrentBRL.value - clientInvestedBRL.value)

// Dividends: Calculate properly per asset type
// - Brazilian Stocks, FIIs, Fixed Income: dividends are in BRL (no conversion needed)
// - American Stocks, REITs: dividends are in USD (convert using today's FX rate)
const brDividends = computed(() =>
  brRows.value.reduce((sum, r) => sum + num((r as any)?.dividendEarnings), 0)
)
const fiiDividends = computed(() =>
  fiiRows.value.reduce((sum, r) => sum + num((r as any)?.dividendEarnings), 0)
)
const fiDividends = computed(() =>
  (fiAssets.value ?? []).reduce((s, r) => s + (num(r?.quantity) > 0 ? num((r as any)?.dividendEarnings) : 0), 0)
)
const usDividendsUSD = computed(() =>
  usRows.value.reduce((sum, r) => sum + num((r as any)?.dividendEarnings), 0)
)
const reitDividendsUSD = computed(() =>
  reitRows.value.reduce((sum, r) => sum + num((r as any)?.dividendEarnings), 0)
)

// Convert USD dividends to BRL using today's FX rate
const usDividendsBRL = computed(() => {
  const fxRate = num(usdBrlToday.value, 0)
  return fxRate > 0 ? usDividendsUSD.value * fxRate : usDividendsUSD.value
})
const reitDividendsBRL = computed(() => {
  const fxRate = num(usdBrlToday.value, 0)
  return fxRate > 0 ? reitDividendsUSD.value * fxRate : reitDividendsUSD.value
})

// Total dividends in BRL (BR assets already in BRL + US assets converted)
const totalDividends = computed(() =>
  brDividends.value + fiiDividends.value + fiDividends.value + usDividendsBRL.value + reitDividendsBRL.value
)

/* ---------- Period selection ---------- */
type PeriodType = 'month' | 'week'
const periodOptions = computed(() => [
  { label: t('report1.monthly'), value: 'month' },
  { label: t('report1.weekly'), value: 'week' }
])
const selectedPeriod = ref<PeriodType>('month')

/* ---------- Chart data ---------- */
const chartData = ref<any>(null)
const chartOptions = ref<any>(null)

/* ---------- Fetch portfolio data ---------- */
async function loadData(portfolioId: string) {
  loading.value = true
  try {
    // Calculate date range: 2 years back from today
    const toDate = new Date()
    const fromDate = new Date()
    fromDate.setFullYear(fromDate.getFullYear() - 2)

    // Fetch portfolio summary, fixed income, FX rate, and historical values in parallel
    const [portfolioData, fiData, historicalResult] = await Promise.all([
      PortfolioService.getAssets(UserService.ownerId, portfolioId),
      FixedIncomeService.list(portfolioId), // Pre-calculated by overnight service
      PortfolioService.getHistoricalValue(portfolioId, fromDate, toDate, selectedPeriod.value)
    ])

    // Also load today's FX rate
    await loadFxToday()

    portfolio.value = portfolioData
    fiAssets.value = fiData
    historicalData.value = historicalResult

    // Build chart
    buildChart()
  } catch (e) {
    console.error('[PortfolioGrowth] load error:', e)
    portfolio.value = null
    fiAssets.value = null
    historicalData.value = null
  } finally {
    loading.value = false
  }
}

function buildChart() {
  if (!portfolio.value) return

  // Use historical data from backend if available, otherwise show empty
  const snapshots = historicalData.value?.snapshots || []

  if (snapshots.length === 0) {
    chartData.value = null
    return
  }

  // Build Chart.js datasets from historical snapshots
  const documentStyle = getComputedStyle(document.documentElement)

  const labels = snapshots.map(s => s.periodLabel)

  // Use dividends from historical snapshots as-is
  // Note: Backend returns mixed BRL/USD dividends in their original currency
  // For chart display, we use raw values; proper FX conversion is applied to KPI totals
  const dividendsDataBRL = snapshots.map(s => num(s.dividends))

  // Variation = MarketValue - InvestedValue (can be positive or negative)
  // Gains are positive values (stacked above invested)
  const variationPositive = snapshots.map(s => s.variation > 0 ? s.variation : 0)
  // Losses are now POSITIVE values (absolute) to stack at the bottom
  const variationNegativeAbs = snapshots.map(s => s.variation < 0 ? Math.abs(s.variation) : 0)

  // Invested value stays as-is (full invested amount)
  const investedData = snapshots.map(s => Math.max(0, s.investedValue))

  // Single stacked bar chart per period:
  // - Losses (red) at the BOTTOM of the stack (drawn first)
  // - Invested (cyan) in the middle
  // - Gains (green) next
  // - Dividends (orange) at the TOP
  // All values are positive, stacked in the same stack group

  chartData.value = {
    labels,
    datasets: [
      // Losses (red) - at the BOTTOM of the stack
      {
        type: 'bar',
        label: t('report1.negative-variation'),
        backgroundColor: documentStyle.getPropertyValue('--p-red-500'),
        data: variationNegativeAbs,
        stack: 'main',
        order: 1
      },
      // Invested value (cyan) - MIDDLE of the stack
      {
        type: 'bar',
        label: t('report1.invested'),
        backgroundColor: documentStyle.getPropertyValue('--p-cyan-500'),
        data: investedData,
        stack: 'main',
        order: 2
      },
      // Gains (green) - next in the stack
      {
        type: 'bar',
        label: t('report1.positive-variation'),
        backgroundColor: documentStyle.getPropertyValue('--p-green-500'),
        data: variationPositive,
        stack: 'main',
        order: 3
      },
      // Dividends (orange) - at the TOP of the stack
      {
        type: 'bar',
        label: t('report1.dividends'),
        backgroundColor: documentStyle.getPropertyValue('--p-orange-500'),
        data: dividendsDataBRL,
        stack: 'main',
        order: 4
      }
    ]
  }

  const textColor = documentStyle.getPropertyValue('--p-text-color')
  const textColorSecondary = documentStyle.getPropertyValue('--p-text-muted-color')
  const surfaceBorder = documentStyle.getPropertyValue('--p-content-border-color')

  chartOptions.value = {
    maintainAspectRatio: false,
    aspectRatio: 0.8,
    plugins: {
      tooltip: {
        mode: 'index',
        intersect: false,
        callbacks: {
          label: function(context: any) {
            const value = context.raw || 0
            return `${context.dataset.label}: ${formatCurrency(value)}`
          }
        }
      },
      legend: {
        labels: {
          color: textColor
        }
      }
    },
    scales: {
      x: {
        stacked: true,
        ticks: {
          color: textColorSecondary
        },
        grid: {
          color: surfaceBorder
        }
      },
      y: {
        stacked: true,
        position: 'left',
        beginAtZero: true,
        min: 0,
        ticks: {
          color: textColorSecondary,
          callback: function(value: number) {
            return formatCurrency(value)
          }
        },
        grid: {
          color: surfaceBorder
        }
      }
    }
  }
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(value)
}

/* ---------- Lifecycle ---------- */
onMounted(async () => {
  await pf.whenReady()
  if (pf.selectedId.value) {
    await loadData(pf.selectedId.value)
  }
})

watch(
  () => pf.selectedId.value,
  async (id) => {
    if (!pf.ready.value) return
    portfolio.value = null
    fiAssets.value = null
    historicalData.value = null
    chartData.value = null
    if (id) await loadData(id)
  }
)

watch(selectedPeriod, async () => {
  if (pf.selectedId.value) {
    await loadData(pf.selectedId.value)
  }
})

/* ---------- Portfolio selector handler ---------- */
function onPortfolioChange(payload: any) {
  if (typeof payload === 'string') pf.selectedId.value = payload
  else if (payload && typeof payload === 'object') pf.selectedId.value = payload.id ?? payload.value ?? null
  else pf.selectedId.value = null as any
}
</script>

<template>
  <div class="p-4 space-y-4">
    <!-- Title -->
    <h1 class="text-2xl font-semibold">{{ t('report1.title') }}</h1>

    <!-- Controls: Portfolio selector and Period selector -->
    <div class="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
      <!-- Portfolio selector -->
      <FinancePortfolioSelector
        :model-value="pf.selectedId.value"
        @update:model-value="onPortfolioChange"
      />

      <!-- Period selector -->
      <SelectButton
        v-model="selectedPeriod"
        :options="periodOptions"
        optionLabel="label"
        optionValue="value"
        :allowEmpty="false"
      />
    </div>

    <!-- Loading state -->
    <div v-if="!pf.ready.value || loading" class="text-center py-8">
      <i class="pi pi-spin pi-spinner text-4xl text-primary"></i>
      <p class="mt-2">{{ t('report1.loading') }}</p>
    </div>

    <!-- No portfolio selected -->
    <div v-else-if="!pf.selectedId.value" class="text-center py-8">
      <i class="pi pi-info-circle text-4xl text-color-secondary"></i>
      <p class="mt-2">{{ t('report1.select-portfolio') }}</p>
    </div>

    <!-- No data -->
    <div v-else-if="!chartData || chartData.labels?.length === 0" class="text-center py-8">
      <i class="pi pi-chart-bar text-4xl text-color-secondary"></i>
      <p class="mt-2">{{ t('report1.no-data') }}</p>
    </div>

    <!-- Chart -->
    <div v-else class="card">
      <Chart type="bar" :data="chartData" :options="chartOptions" class="h-[30rem]" />

      <!-- Summary cards (using client-calculated KPIs matching Dashboard.vue) -->
      <div class="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6">
        <div class="p-4 rounded-lg" style="background: var(--p-cyan-500); color: white">
          <div class="text-sm opacity-80">{{ t('report1.total-invested') }}</div>
          <div class="text-xl font-bold">{{ formatCurrency(clientInvestedBRL) }}</div>
        </div>
        <div class="p-4 rounded-lg" style="background: var(--p-orange-500); color: white">
          <div class="text-sm opacity-80">{{ t('report1.total-dividends') }}</div>
          <div class="text-xl font-bold">{{ formatCurrency(totalDividends) }}</div>
        </div>
        <div class="p-4 rounded-lg" :style="{
          background: totalPnL >= 0
            ? 'var(--p-green-500)'
            : 'var(--p-red-500)',
          color: 'white'
        }">
          <div class="text-sm opacity-80">{{ t('report1.total-variation') }}</div>
          <div class="text-xl font-bold">
            {{ formatCurrency(totalPnL) }}
          </div>
        </div>
        <div class="p-4 rounded-lg" style="background: var(--p-primary-500); color: white">
          <div class="text-sm opacity-80">{{ t('report1.current-value') }}</div>
          <div class="text-xl font-bold">{{ formatCurrency(clientCurrentBRL) }}</div>
        </div>
      </div>
    </div>
  </div>
</template>
