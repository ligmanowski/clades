<script setup lang="ts">
import { ref, watch, onMounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Chart from 'primevue/chart'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Select from 'primevue/select'
import Calendar from 'primevue/calendar'
import InputText from 'primevue/inputtext'
import Card from 'primevue/card'
import SelectButton from 'primevue/selectbutton'
import FinancePortfolioSelector from '@/components/dropdown/FinancePortfolioSelector.vue'
import FinancePeriodSelector from '@/components/dropdown/FinancePeriodSelector.vue'
import FinanceMoney from '@/components/money/FinanceMoney.vue'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { EarningsService, type EarningEntry, type EarningsByAsset } from '@/services/EarningsService'
import { FixedIncomeService, type FixedIncomeAsset } from '@/services/FixedIncomeService'
import { ExchangeRateService } from '@/services/ExchangeRateService'
import { PortfolioService } from '@/services/PortfolioService'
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
const loading = ref(false)
const earnings = ref<EarningEntry[]>([])
const totalBRL = ref(0)
const totalUSD = ref(0)
const usdBrlRate = ref(5.0)
const portfolioInvested = ref(0)
const portfolioCurrentValue = ref(0)
const portfolioInvestedUSD = ref(0)
const portfolioCurrentValueUSD = ref(0)

/* ---------- Fixed Income State ---------- */
const fiAssets = ref<FixedIncomeAsset[]>([])

const hasFIEarnings = computed(() => fiTotalEarnings.value > 0)

const fiTotalEarnings = computed(() =>
  fiAssets.value
    .filter(a => num(a.quantity) > 0)
    .reduce((sum, a) => sum + num(a.dividendEarnings), 0)
)

const fiTotalInvested = computed(() =>
  fiAssets.value
    .filter(a => num(a.quantity) > 0)
    .reduce((sum, a) => sum + num(a.totalInvested), 0)
)

const fiTotalCurrentValue = computed(() =>
  fiAssets.value
    .filter(a => num(a.quantity) > 0)
    .reduce((sum, a) => sum + num(a.currentValue), 0)
)

// Monthly average FI earnings = sum of each asset's (dividendEarnings / monthsHeld)
const fiMonthlyAvgEarnings = computed(() => {
  const now = new Date()
  return fiAssets.value
    .filter(a => num(a.quantity) > 0 && num(a.dividendEarnings) > 0)
    .reduce((sum, a) => {
      const purchase = new Date(a.purchaseDate)
      const monthsHeld = Math.max(1,
        (now.getFullYear() - purchase.getFullYear()) * 12 + (now.getMonth() - purchase.getMonth())
      )
      return sum + num(a.dividendEarnings) / monthsHeld
    }, 0)
})

const fiLast12MonthsEstimate = computed(() => fiMonthlyAvgEarnings.value * 12)

// FI Yield = estimated last 12 months FI earnings / FI current value * 100
const fiAvgYield = computed(() => {
  if (fiTotalCurrentValue.value <= 0) return 0
  return (fiLast12MonthsEstimate.value / fiTotalCurrentValue.value) * 100
})

// FI Yield on Cost = estimated last 12 months FI earnings / FI total invested * 100
const fiAvgYieldOnCost = computed(() => {
  if (fiTotalInvested.value <= 0) return 0
  return (fiLast12MonthsEstimate.value / fiTotalInvested.value) * 100
})

/* ---------- Period selector ---------- */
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

/** Dynamic label for the period total card (e.g., "Last 12 Months", "All Time") */
const periodLabel = computed(() => {
  const key = `report3.period-${selectedPeriod.value}`
  return t(key)
})

/* ---------- Filters ---------- */
const searchQuery = ref('')
const selectedEventType = ref<string | null>(null)
const dateRange = ref<Date[] | null>(null)

const eventTypeOptions = [
  { label: 'All Types', value: null },
  { label: 'Dividend', value: 'Dividend' },
  { label: 'JCP', value: 'JCP' },
  { label: 'Interest', value: 'Interest' },
  { label: 'Rendimento', value: 'Rendimento' }
]

/* ---------- Evolution Chart Filters ---------- */
const evolutionPeriod = ref<string>('all')
const evolutionMode = ref<string>('monthly')

const evolutionPeriodOptions = [
  { label: 'Last 12 Months', value: '12m' },
  { label: 'Last 24 Months', value: '24m' },
  { label: 'Since Start', value: 'all' }
]

const evolutionModeOptions = [
  { label: 'Monthly', value: 'monthly' },
  { label: 'Yearly', value: 'yearly' }
]

/* ---------- Computed values ---------- */
const filteredEarnings = computed(() => {
  let result = [...earnings.value]

  // Filter by search query (ticker)
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase()
    result = result.filter(e => e.assetTicker.toLowerCase().includes(q))
  }

  // Filter by event type
  if (selectedEventType.value) {
    result = result.filter(e => e.eventType === selectedEventType.value)
  }

  // Filter by date range
  if (dateRange.value && dateRange.value.length === 2) {
    const [start, end] = dateRange.value
    result = result.filter(e => {
      const d = new Date(e.eventDate)
      return d >= start && d <= end
    })
  }

  return result
})

// Total in BRL (converting USD with current rate)
const totalInBRL = computed(() => {
  return totalBRL.value + (totalUSD.value * usdBrlRate.value)
})

// Monthly average (period-aware) - separated by currency
const monthlyAverageBRL = computed(() => {
  const cutoff = periodCutoffDate.value
  const months = periodMonths.value === Infinity ? null : periodMonths.value

  const filtered = earnings.value
    .filter(e => e.currency === 'BRL' && (!cutoff || new Date(e.eventDate) >= cutoff))

  if (filtered.length === 0) return 0

  const total = filtered.reduce((sum, e) => sum + e.netValue, 0)

  if (months) return total / months

  // 'all' period: compute months from first to last earning
  const dates = filtered.map(e => new Date(e.eventDate))
  const earliest = new Date(Math.min(...dates.map(d => d.getTime())))
  const now = new Date()
  const allMonths = Math.max(1,
    (now.getFullYear() - earliest.getFullYear()) * 12 + (now.getMonth() - earliest.getMonth()) + 1
  )
  return total / allMonths
})

const monthlyAverageUSD = computed(() => {
  const cutoff = periodCutoffDate.value
  const months = periodMonths.value === Infinity ? null : periodMonths.value

  const filtered = earnings.value
    .filter(e => e.currency === 'USD' && (!cutoff || new Date(e.eventDate) >= cutoff))

  if (filtered.length === 0) return 0

  const total = filtered.reduce((sum, e) => sum + e.netValue, 0)

  if (months) return total / months

  const dates = filtered.map(e => new Date(e.eventDate))
  const earliest = new Date(Math.min(...dates.map(d => d.getTime())))
  const now = new Date()
  const allMonths = Math.max(1,
    (now.getFullYear() - earliest.getFullYear()) * 12 + (now.getMonth() - earliest.getMonth()) + 1
  )
  return total / allMonths
})

// Period total - separated by currency
const last12MonthsTotalBRL = computed(() => {
  const cutoff = periodCutoffDate.value
  return earnings.value
    .filter(e => e.currency === 'BRL' && (!cutoff || new Date(e.eventDate) >= cutoff))
    .reduce((sum, e) => sum + e.netValue, 0)
})

const last12MonthsTotalUSD = computed(() => {
  const cutoff = periodCutoffDate.value
  return earnings.value
    .filter(e => e.currency === 'USD' && (!cutoff || new Date(e.eventDate) >= cutoff))
    .reduce((sum, e) => sum + e.netValue, 0)
})

// Combined period total (for yield calculations)
const last12MonthsTotal = computed(() => {
  return last12MonthsTotalBRL.value + (last12MonthsTotalUSD.value * usdBrlRate.value)
})

// Annualization factor: to normalize any period to annual rate
const annualizationFactor = computed(() => {
  if (periodMonths.value === Infinity) {
    // For 'all', compute from actual data range
    const dates = earnings.value.map(e => new Date(e.eventDate))
    if (dates.length === 0) return 1
    const earliest = new Date(Math.min(...dates.map(d => d.getTime())))
    const now = new Date()
    const months = Math.max(1,
      (now.getFullYear() - earliest.getFullYear()) * 12 + (now.getMonth() - earliest.getMonth()) + 1
    )
    return 12 / months
  }
  return 12 / periodMonths.value
})

// Average Yield = period dividends annualized / Current Portfolio Value * 100
const avgYield = computed(() => {
  if (portfolioCurrentValue.value <= 0) return 0
  return (last12MonthsTotal.value * annualizationFactor.value / portfolioCurrentValue.value) * 100
})

// Average Yield on Cost = period dividends annualized / Total Invested * 100
const avgYieldOnCost = computed(() => {
  if (portfolioInvested.value <= 0) return 0
  return (last12MonthsTotal.value * annualizationFactor.value / portfolioInvested.value) * 100
})

// USD-specific yield metrics (annualized)
const avgYieldUSD = computed(() => {
  if (portfolioCurrentValueUSD.value <= 0) return 0
  return (last12MonthsTotalUSD.value * annualizationFactor.value / portfolioCurrentValueUSD.value) * 100
})

const avgYieldOnCostUSD = computed(() => {
  if (portfolioInvestedUSD.value <= 0) return 0
  return (last12MonthsTotalUSD.value * annualizationFactor.value / portfolioInvestedUSD.value) * 100
})

// Period-filtered earnings for charts
const periodFilteredEarnings = computed(() => {
  const cutoff = periodCutoffDate.value
  if (!cutoff) return earnings.value
  return earnings.value.filter(e => new Date(e.eventDate) >= cutoff)
})

// Earnings by asset for pie chart (includes FI as a single segment)
const earningsByAsset = computed((): EarningsByAsset[] => {
  const result = EarningsService.computeByAsset(periodFilteredEarnings.value, usdBrlRate.value)

  // Add Fixed Income as a single segment if there are FI earnings
  if (fiTotalEarnings.value > 0) {
    const allBRL = result.reduce((s, a) => s + a.totalBRL + a.totalUSD * usdBrlRate.value, 0)
    const grandTotal = allBRL + fiTotalEarnings.value
    // Recalculate percentages including FI
    for (const a of result) {
      const totalInBRL = a.totalBRL + a.totalUSD * usdBrlRate.value
      a.percentage = grandTotal > 0 ? (totalInBRL / grandTotal) * 100 : 0
    }
    result.push({
      assetTicker: t('report3.fixed-income'),
      totalBRL: fiTotalEarnings.value,
      totalUSD: 0,
      count: fiAssets.value.filter(a => num(a.quantity) > 0).length,
      percentage: grandTotal > 0 ? (fiTotalEarnings.value / grandTotal) * 100 : 0,
    })
  }

  return result
})

// Monthly evolution data for bar chart (filtered by period)
const monthlyEvolution = computed(() => {
  const monthly = EarningsService.computeMonthlyBreakdown(earnings.value)

  // Apply period filter
  let filtered = monthly
  if (evolutionPeriod.value === '12m') {
    filtered = monthly.slice(0, 12)
  } else if (evolutionPeriod.value === '24m') {
    filtered = monthly.slice(0, 24)
  }
  // 'all' keeps everything

  // Reverse for chronological order
  return filtered.reverse()
})

// Yearly evolution data
const yearlyEvolution = computed(() => {
  const byYear = new Map<number, number>()

  for (const e of earnings.value) {
    const year = new Date(e.eventDate).getFullYear()
    const val = e.currency === 'USD' ? e.netValue * usdBrlRate.value : e.netValue
    byYear.set(year, (byYear.get(year) || 0) + val)
  }

  return Array.from(byYear.entries())
    .map(([year, total]) => ({ year, total }))
    .sort((a, b) => a.year - b.year)
})

// Yearly breakdown with achievements - separated by currency
const yearlyBreakdownBRL = computed(() => {
  const brlEarnings = earnings.value.filter(e => e.currency === 'BRL')
  return EarningsService.computeYearlyMonthlyBreakdown(brlEarnings, 1) // No conversion needed
})

const yearlyBreakdownUSD = computed(() => {
  const usdEarnings = earnings.value.filter(e => e.currency === 'USD')
  return EarningsService.computeYearlyMonthlyBreakdown(usdEarnings, 1) // Keep in USD
})

// Check if there are USD earnings
const hasUSDEarnings = computed(() => totalUSD.value > 0)

/* ---------- Chart data ---------- */
const distributionChartData = ref<any>(null)
const distributionChartOptions = ref<any>(null)
const evolutionChartData = ref<any>(null)
const evolutionChartOptions = ref<any>(null)

function buildCharts() {
  const documentStyle = getComputedStyle(document.documentElement)
  const textColor = documentStyle.getPropertyValue('--p-text-color')
  const surfaceBorder = documentStyle.getPropertyValue('--p-surface-border')

  // Distribution pie chart
  const topAssets = earningsByAsset.value.slice(0, 10)
  const colors = [
    '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899',
    '#06B6D4', '#84CC16', '#F97316', '#6366F1', '#14B8A6'
  ]

  distributionChartData.value = {
    labels: topAssets.map(a => a.assetTicker),
    datasets: [{
      data: topAssets.map(a => a.percentage),
      backgroundColor: colors.slice(0, topAssets.length),
      borderColor: colors.slice(0, topAssets.length)
    }]
  }

  distributionChartOptions.value = {
    plugins: {
      legend: {
        labels: { color: textColor },
        position: 'right'
      },
      tooltip: {
        callbacks: {
          label: (ctx: any) => `${ctx.label}: ${ctx.raw.toFixed(1)}%`
        }
      }
    }
  }

  // Evolution bar chart - monthly or yearly mode
  buildEvolutionChart()
}

function buildEvolutionChart() {
  const documentStyle = getComputedStyle(document.documentElement)
  const textColor = documentStyle.getPropertyValue('--p-text-color')
  const surfaceBorder = documentStyle.getPropertyValue('--p-surface-border')

  if (evolutionMode.value === 'monthly') {
    const months = monthlyEvolution.value
    const monthLabels = months.map(m => {
      const date = new Date(m.year, m.month - 1)
      return date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
    })

    evolutionChartData.value = {
      labels: monthLabels,
      datasets: [{
        label: t('report3.dividends'),
        backgroundColor: documentStyle.getPropertyValue('--p-green-500'),
        data: months.map(m => m.totalBRL + m.totalUSD * usdBrlRate.value)
      }]
    }
  } else {
    // Yearly mode
    const years = yearlyEvolution.value
    evolutionChartData.value = {
      labels: years.map(y => y.year.toString()),
      datasets: [{
        label: t('report3.dividends'),
        backgroundColor: documentStyle.getPropertyValue('--p-green-500'),
        data: years.map(y => y.total)
      }]
    }
  }

  evolutionChartOptions.value = {
    plugins: {
      legend: { display: false }
    },
    scales: {
      x: {
        ticks: { color: textColor },
        grid: { color: surfaceBorder }
      },
      y: {
        ticks: {
          color: textColor,
          callback: (v: number) => formatCurrencyShort(v)
        },
        grid: { color: surfaceBorder }
      }
    }
  }
}

/* ---------- Fetch data ---------- */
async function loadData(portfolioId: string) {
  loading.value = true
  try {
    // Load FX rate
    try {
      usdBrlRate.value = await ExchangeRateService.usdToBrlOn(new Date()) || 5.0
    } catch {
      usdBrlRate.value = 5.0
    }

    // Load earnings, FI assets, and portfolio data in parallel
    const [result, fiData, portfolio] = await Promise.all([
      EarningsService.getEarningsDetailed(portfolioId),
      FixedIncomeService.list(portfolioId).catch(() => [] as FixedIncomeAsset[]),
      PortfolioService.getAssets(UserService.ownerId, portfolioId).catch(() => null),
    ])

    earnings.value = result.earnings
    totalBRL.value = result.totalValueBRL
    totalUSD.value = result.totalValueUSD
    fiAssets.value = fiData

    // Load portfolio data for yield calculations
    if (portfolio) {
      const brStocks = portfolio.brazilianStockSummaries || []
      const usStocks = portfolio.americanStockSummaries || []

      let invested = 0
      let current = 0

      for (const s of brStocks) {
        invested += num(s.totalInvested) || (num(s.quantity) * num(s.averagePrice))
        current += num(s.totalCurrentValue) || (num(s.quantity) * num(s.currentPrice))
      }

      let investedUSD = 0
      let currentUSD = 0
      for (const s of usStocks) {
        const fx = usdBrlRate.value
        const invUSD = num(s.totalInvested) || (num(s.quantity) * num(s.averagePrice))
        const curUSD = num(s.totalCurrentValue) || (num(s.quantity) * num(s.currentPrice))
        investedUSD += invUSD
        currentUSD += curUSD
        invested += invUSD * (num(s.averageExchangeRate) || fx)
        current += curUSD * fx
      }

      portfolioInvested.value = invested
      portfolioCurrentValue.value = current
      portfolioInvestedUSD.value = investedUSD
      portfolioCurrentValueUSD.value = currentUSD
    }

    buildCharts()
  } catch (e) {
    console.error('[EarningsReport] load error:', e)
    earnings.value = []
    totalBRL.value = 0
    totalUSD.value = 0
  } finally {
    loading.value = false
  }
}

/* ---------- Formatting ---------- */
function formatCurrency(value: number, currency: string = 'BRL'): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value)
}

function formatCurrencyShort(value: number): string {
  if (value >= 1000) {
    return `R$ ${(value / 1000).toFixed(1)}k`
  }
  return `R$ ${value.toFixed(0)}`
}

function formatCurrencyShortUSD(value: number): string {
  if (value >= 1000) {
    return `$ ${(value / 1000).toFixed(1)}k`
  }
  return `$ ${value.toFixed(0)}`
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr)
  return date.toLocaleDateString('pt-BR')
}

function getMonthName(month: number): string {
  const date = new Date(2000, month - 1)
  return date.toLocaleDateString('en-US', { month: 'short' })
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
    earnings.value = []
    totalBRL.value = 0
    totalUSD.value = 0
    portfolioInvested.value = 0
    portfolioCurrentValue.value = 0
    portfolioInvestedUSD.value = 0
    portfolioCurrentValueUSD.value = 0
    fiAssets.value = []
    distributionChartData.value = null
    evolutionChartData.value = null
    if (id) await loadData(id)
  }
)

// Watch evolution filters to rebuild chart
watch([evolutionPeriod, evolutionMode], () => {
  if (earnings.value.length > 0) {
    buildEvolutionChart()
  }
})

/* ---------- Portfolio selector handler ---------- */
function onPortfolioChange(payload: any) {
  if (typeof payload === 'string') pf.selectedId.value = payload
  else if (payload && typeof payload === 'object') pf.selectedId.value = payload.id ?? payload.value ?? null
  else pf.selectedId.value = null as any
}

/* ---------- Period change handler ---------- */
function onPeriodChange() {
  if (earnings.value.length > 0) {
    buildCharts()
  }
}
</script>

<template>
  <div class="p-4 space-y-4">
    <!-- Title -->
    <h1 class="text-2xl font-semibold">{{ t('report3.title') }}</h1>
    <p class="text-color-secondary">{{ t('report3.description') }}</p>

    <!-- Selectors -->
    <div class="flex flex-col sm:flex-row gap-4 items-start sm:items-end">
      <div class="w-full sm:flex-1">
        <FinancePortfolioSelector
          :model-value="pf.selectedId.value"
          @update:model-value="onPortfolioChange"
        />
      </div>
      <div class="w-full sm:flex-1">
        <FinancePeriodSelector
          v-model="selectedPeriod"
          :options="periodOptions"
          @change="onPeriodChange"
        />
      </div>
    </div>

    <!-- Loading state -->
    <div v-if="!pf.ready.value || loading" class="text-center py-8">
      <i class="pi pi-spin pi-spinner text-4xl text-primary"></i>
      <p class="mt-2">{{ t('report3.loading') }}</p>
    </div>

    <!-- No portfolio selected -->
    <div v-else-if="!pf.selectedId.value" class="text-center py-8">
      <i class="pi pi-info-circle text-4xl text-color-secondary"></i>
      <p class="mt-2">{{ t('report3.select-portfolio') }}</p>
    </div>

    <!-- No data -->
    <div v-else-if="earnings.length === 0 && !hasFIEarnings" class="text-center py-8">
      <i class="pi pi-dollar text-4xl text-color-secondary"></i>
      <p class="mt-2">{{ t('report3.no-data') }}</p>
    </div>

    <!-- Content -->
    <div v-else class="space-y-6">
      <!-- BRL Summary Cards -->
      <div class="space-y-2">
        <h3 class="text-lg font-semibold flex items-center gap-2">
          <span class="px-2 py-0.5 rounded text-sm bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">BRL</span>
          {{ t('report3.brazilian-assets') }}
        </h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <!-- Monthly Average BRL -->
          <Card class="h-full border border-surface border-l-4 border-l-green-500 shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('report3.monthly-average') }}</span>
                  <span class="font-bold text-lg text-primary">
                    <FinanceMoney :value="monthlyAverageBRL" />
                  </span>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #3B82F6; color: #ffffff;">
                  <i class="pi pi-calendar" />
                </span>
              </div>
            </template>
          </Card>

          <!-- Last 12 Months BRL -->
          <Card class="h-full border border-surface border-l-4 border-l-green-500 shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ periodLabel }}</span>
                  <span class="font-bold text-lg text-emerald-600">
                    <FinanceMoney :value="last12MonthsTotalBRL" />
                  </span>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #10B981; color: #ffffff;">
                  <i class="pi pi-chart-line" />
                </span>
              </div>
            </template>
          </Card>

          <!-- Total Dividends BRL -->
          <Card class="h-full border border-surface border-l-4 border-l-green-500 shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('report3.total-dividends') }}</span>
                  <span class="font-bold text-lg">
                    <FinanceMoney :value="totalBRL" />
                  </span>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #8B5CF6; color: #ffffff;">
                  <i class="pi pi-dollar" />
                </span>
              </div>
            </template>
          </Card>

          <!-- Yield Metrics (Combined - uses BRL equivalent) -->
          <Card class="h-full border border-surface border-l-4 border-l-green-500 shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('report3.avg-yield') }}</span>
                  <span class="font-bold text-lg text-amber-600">{{ avgYield.toFixed(2) }}%</span>
                  <div class="text-xs text-surface-500 dark:text-surface-400 mt-1">
                    <span>{{ t('report3.yield-on-cost') }}: </span>
                    <span class="font-medium">{{ avgYieldOnCost.toFixed(2) }}%</span>
                  </div>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #F59E0B; color: #ffffff;">
                  <i class="pi pi-percentage" />
                </span>
              </div>
            </template>
          </Card>
        </div>
      </div>

      <!-- USD Summary Cards (only shown if there are USD earnings) -->
      <div v-if="hasUSDEarnings" class="space-y-2">
        <h3 class="text-lg font-semibold flex items-center gap-2">
          <span class="px-2 py-0.5 rounded text-sm bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">USD</span>
          {{ t('report3.american-assets') }}
        </h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <!-- Monthly Average USD -->
          <Card class="h-full border border-surface border-l-4 border-l-blue-500 shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('report3.monthly-average') }}</span>
                  <span class="font-bold text-lg text-primary">
                    {{ formatCurrency(monthlyAverageUSD, 'USD') }}
                  </span>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #3B82F6; color: #ffffff;">
                  <i class="pi pi-calendar" />
                </span>
              </div>
            </template>
          </Card>

          <!-- Last 12 Months USD -->
          <Card class="h-full border border-surface border-l-4 border-l-blue-500 shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ periodLabel }}</span>
                  <span class="font-bold text-lg text-emerald-600">
                    {{ formatCurrency(last12MonthsTotalUSD, 'USD') }}
                  </span>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #10B981; color: #ffffff;">
                  <i class="pi pi-chart-line" />
                </span>
              </div>
            </template>
          </Card>

          <!-- Total Dividends USD -->
          <Card class="h-full border border-surface border-l-4 border-l-blue-500 shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('report3.total-dividends') }}</span>
                  <span class="font-bold text-lg">
                    {{ formatCurrency(totalUSD, 'USD') }}
                  </span>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #8B5CF6; color: #ffffff;">
                  <i class="pi pi-dollar" />
                </span>
              </div>
            </template>
          </Card>

          <!-- Yield Metrics USD -->
          <Card class="h-full border border-surface border-l-4 border-l-blue-500 shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('report3.avg-yield') }}</span>
                  <span class="font-bold text-lg text-amber-600">{{ avgYieldUSD.toFixed(2) }}%</span>
                  <div class="text-xs text-surface-500 dark:text-surface-400 mt-1">
                    <span>{{ t('report3.yield-on-cost') }}: </span>
                    <span class="font-medium">{{ avgYieldOnCostUSD.toFixed(2) }}%</span>
                  </div>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #F59E0B; color: #ffffff;">
                  <i class="pi pi-percentage" />
                </span>
              </div>
            </template>
          </Card>
        </div>
      </div>

      <!-- Fixed Income Summary Cards (only shown if there are FI earnings) -->
      <div v-if="hasFIEarnings" class="space-y-2">
        <h3 class="text-lg font-semibold flex items-center gap-2">
          <span class="px-2 py-0.5 rounded text-sm bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200">RF</span>
          {{ t('report3.fixed-income') }}
        </h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <!-- Monthly Average FI -->
          <Card class="h-full border border-surface border-l-4 border-l-orange-500 shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('report3.monthly-average') }}</span>
                  <span class="font-bold text-lg text-primary">
                    <FinanceMoney :value="fiMonthlyAvgEarnings" />
                  </span>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #3B82F6; color: #ffffff;">
                  <i class="pi pi-calendar" />
                </span>
              </div>
            </template>
          </Card>

          <!-- Last 12 Months FI -->
          <Card class="h-full border border-surface border-l-4 border-l-orange-500 shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ periodLabel }}</span>
                  <span class="font-bold text-lg text-emerald-600">
                    <FinanceMoney :value="fiLast12MonthsEstimate" />
                  </span>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #10B981; color: #ffffff;">
                  <i class="pi pi-chart-line" />
                </span>
              </div>
            </template>
          </Card>

          <!-- Total FI Earnings -->
          <Card class="h-full border border-surface border-l-4 border-l-orange-500 shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('report3.total-earnings') }}</span>
                  <span class="font-bold text-lg">
                    <FinanceMoney :value="fiTotalEarnings" />
                  </span>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #8B5CF6; color: #ffffff;">
                  <i class="pi pi-dollar" />
                </span>
              </div>
            </template>
          </Card>

          <!-- FI Yield Metrics -->
          <Card class="h-full border border-surface border-l-4 border-l-orange-500 shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('report3.avg-yield') }}</span>
                  <span class="font-bold text-lg text-amber-600">{{ fiAvgYield.toFixed(2) }}%</span>
                  <div class="text-xs text-surface-500 dark:text-surface-400 mt-1">
                    <span>{{ t('report3.yield-on-cost') }}: </span>
                    <span class="font-medium">{{ fiAvgYieldOnCost.toFixed(2) }}%</span>
                  </div>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #F59E0B; color: #ffffff;">
                  <i class="pi pi-percentage" />
                </span>
              </div>
            </template>
          </Card>
        </div>
      </div>

      <!-- Charts Row -->
      <div class="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <!-- Distribution Chart -->
        <div v-if="distributionChartData" class="card p-4 min-w-0">
          <h3 class="text-lg font-semibold mb-4 flex items-center gap-2">
            {{ t('report3.distribution-by-asset') }}
            <i class="pi pi-info-circle text-surface-400 text-sm cursor-help" v-tooltip.bottom="t('report3.distribution-by-asset-tooltip')" />
          </h3>
          <div class="flex justify-center">
            <Chart type="doughnut" :data="distributionChartData" :options="distributionChartOptions" style="width: 100%; max-width: 400px;" />
          </div>
        </div>

        <!-- Evolution Chart with filters -->
        <div v-if="evolutionChartData" class="card p-4 min-w-0">
          <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
            <h3 class="text-lg font-semibold">{{ t('report3.monthly-evolution') }}</h3>
            <div class="flex gap-2">
              <SelectButton v-model="evolutionMode" :options="evolutionModeOptions" optionLabel="label" optionValue="value" size="small" />
              <Select v-model="evolutionPeriod" :options="evolutionPeriodOptions" optionLabel="label" optionValue="value" size="small" class="w-36" :disabled="evolutionMode === 'yearly'" />
            </div>
          </div>
          <Chart type="bar" :data="evolutionChartData" :options="evolutionChartOptions" style="width: 100%; height: 300px;" />
        </div>
      </div>

      <!-- BRL Yearly Breakdown -->
      <div v-if="yearlyBreakdownBRL.length > 0" class="card p-4">
        <h3 class="text-lg font-semibold mb-4 flex items-center gap-2">
          <span class="px-2 py-0.5 rounded text-sm bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">BRL</span>
          {{ t('report3.yearly-breakdown') }}
        </h3>

        <!-- MOBILE: Stacked cards (below sm) -->
        <div class="md:hidden space-y-3">
          <div
            v-for="year in yearlyBreakdownBRL"
            :key="'mob-brl-' + year.year"
            class="rounded-lg border border-surface-200 dark:border-surface-700 overflow-hidden"
          >
            <!-- Year header -->
            <div class="flex justify-between items-center px-3 py-2 bg-surface-100 dark:bg-surface-800">
              <span class="font-bold text-sm">{{ year.year }}</span>
              <span class="font-bold text-sm text-green-600 dark:text-green-400">{{ formatCurrency(year.yearTotal) }}</span>
            </div>
            <!-- Month grid (3 columns) -->
            <div class="grid grid-cols-3 gap-px bg-surface-200 dark:bg-surface-700">
              <div
                v-for="month in year.months"
                :key="month.month"
                class="flex flex-col items-center py-2 px-1 bg-surface-0 dark:bg-surface-900 relative"
              >
                <span class="text-[10px] text-color-secondary">{{ getMonthName(month.month) }}</span>
                <span class="text-xs" :class="month.total > 0 ? 'font-semibold text-color' : 'text-color-secondary'">
                  {{ month.total > 0 ? formatCurrencyShort(month.total) : '-' }}
                </span>
                <span v-if="month.isOverallRecord" class="absolute top-0 right-0.5 text-yellow-500 text-[10px]">&#9733;</span>
                <span v-else-if="month.isRecordMonth" class="absolute top-0 right-0.5 text-blue-500 text-[10px]">&#9734;</span>
                <span v-if="month.isFirstEver" class="absolute bottom-0 right-0.5 text-green-500 text-[8px]">&#10003;</span>
              </div>
            </div>
          </div>
        </div>

        <!-- DESKTOP: Table (sm and above) -->
        <div class="hidden md:block overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
          <table class="text-base min-w-[900px] w-full">
            <thead>
              <tr class="border-b border-surface-200 dark:border-surface-700">
                <th class="text-left p-2 sm:p-3 font-semibold whitespace-nowrap" style="width: 60px;">{{ t('report3.year') }}</th>
                <th v-for="m in 12" :key="m" class="text-center p-2 sm:p-3 font-semibold whitespace-nowrap" style="min-width: 55px;">{{ getMonthName(m) }}</th>
                <th class="text-right p-2 sm:p-3 font-semibold whitespace-nowrap" style="width: 100px;">{{ t('report3.total') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="year in yearlyBreakdownBRL" :key="year.year" class="border-b border-surface-100 dark:border-surface-800">
                <td class="p-2 sm:p-3 font-semibold whitespace-nowrap">{{ year.year }}</td>
                <td v-for="month in year.months" :key="month.month" class="text-center p-2 sm:p-3 relative whitespace-nowrap">
                  <span :class="{ 'font-semibold': month.total > 0 }">
                    {{ month.total > 0 ? formatCurrencyShort(month.total) : '-' }}
                  </span>
                  <span v-if="month.isOverallRecord" class="absolute -top-1 -right-1 text-yellow-500" title="Overall Record">&#9733;</span>
                  <span v-else-if="month.isRecordMonth" class="absolute -top-1 -right-1 text-blue-500" title="Year Record">&#9734;</span>
                  <span v-if="month.isFirstEver" class="absolute -bottom-1 -right-1 text-green-500 text-xs" title="First Dividend">&#10003;</span>
                </td>
                <td class="text-right p-2 sm:p-3 font-bold whitespace-nowrap">{{ formatCurrency(year.yearTotal) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="flex flex-wrap gap-4 sm:gap-6 mt-4 text-sm text-color-secondary">
          <span><span class="text-yellow-500">&#9733;</span> {{ t('report3.overall-record') }}</span>
          <span><span class="text-blue-500">&#9734;</span> {{ t('report3.year-record') }}</span>
          <span><span class="text-green-500">&#10003;</span> {{ t('report3.first-dividend') }}</span>
        </div>
      </div>

      <!-- USD Yearly Breakdown (only shown if there are USD earnings) -->
      <div v-if="hasUSDEarnings && yearlyBreakdownUSD.length > 0" class="card p-4">
        <h3 class="text-lg font-semibold mb-4 flex items-center gap-2">
          <span class="px-2 py-0.5 rounded text-sm bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">USD</span>
          {{ t('report3.yearly-breakdown') }}
        </h3>

        <!-- MOBILE: Stacked cards (below sm) -->
        <div class="md:hidden space-y-3">
          <div
            v-for="year in yearlyBreakdownUSD"
            :key="'mob-usd-' + year.year"
            class="rounded-lg border border-surface-200 dark:border-surface-700 overflow-hidden"
          >
            <!-- Year header -->
            <div class="flex justify-between items-center px-3 py-2 bg-surface-100 dark:bg-surface-800">
              <span class="font-bold text-sm">{{ year.year }}</span>
              <span class="font-bold text-sm text-blue-600 dark:text-blue-400">{{ formatCurrency(year.yearTotal, 'USD') }}</span>
            </div>
            <!-- Month grid (3 columns) -->
            <div class="grid grid-cols-3 gap-px bg-surface-200 dark:bg-surface-700">
              <div
                v-for="month in year.months"
                :key="month.month"
                class="flex flex-col items-center py-2 px-1 bg-surface-0 dark:bg-surface-900 relative"
              >
                <span class="text-[10px] text-color-secondary">{{ getMonthName(month.month) }}</span>
                <span class="text-xs" :class="month.total > 0 ? 'font-semibold text-color' : 'text-color-secondary'">
                  {{ month.total > 0 ? formatCurrencyShortUSD(month.total) : '-' }}
                </span>
                <span v-if="month.isOverallRecord" class="absolute top-0 right-0.5 text-yellow-500 text-[10px]">&#9733;</span>
                <span v-else-if="month.isRecordMonth" class="absolute top-0 right-0.5 text-blue-500 text-[10px]">&#9734;</span>
                <span v-if="month.isFirstEver" class="absolute bottom-0 right-0.5 text-green-500 text-[8px]">&#10003;</span>
              </div>
            </div>
          </div>
        </div>

        <!-- DESKTOP: Table (sm and above) -->
        <div class="hidden md:block overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
          <table class="text-base min-w-[900px] w-full">
            <thead>
              <tr class="border-b border-surface-200 dark:border-surface-700">
                <th class="text-left p-2 sm:p-3 font-semibold whitespace-nowrap" style="width: 60px;">{{ t('report3.year') }}</th>
                <th v-for="m in 12" :key="m" class="text-center p-2 sm:p-3 font-semibold whitespace-nowrap" style="min-width: 55px;">{{ getMonthName(m) }}</th>
                <th class="text-right p-2 sm:p-3 font-semibold whitespace-nowrap" style="width: 100px;">{{ t('report3.total') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="year in yearlyBreakdownUSD" :key="year.year" class="border-b border-surface-100 dark:border-surface-800">
                <td class="p-2 sm:p-3 font-semibold whitespace-nowrap">{{ year.year }}</td>
                <td v-for="month in year.months" :key="month.month" class="text-center p-2 sm:p-3 relative whitespace-nowrap">
                  <span :class="{ 'font-semibold': month.total > 0 }">
                    {{ month.total > 0 ? formatCurrencyShortUSD(month.total) : '-' }}
                  </span>
                  <span v-if="month.isOverallRecord" class="absolute -top-1 -right-1 text-yellow-500" title="Overall Record">&#9733;</span>
                  <span v-else-if="month.isRecordMonth" class="absolute -top-1 -right-1 text-blue-500" title="Year Record">&#9734;</span>
                  <span v-if="month.isFirstEver" class="absolute -bottom-1 -right-1 text-green-500 text-xs" title="First Dividend">&#10003;</span>
                </td>
                <td class="text-right p-2 sm:p-3 font-bold whitespace-nowrap">{{ formatCurrency(year.yearTotal, 'USD') }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="flex flex-wrap gap-4 sm:gap-6 mt-4 text-sm text-color-secondary">
          <span><span class="text-yellow-500">&#9733;</span> {{ t('report3.overall-record') }}</span>
          <span><span class="text-blue-500">&#9734;</span> {{ t('report3.year-record') }}</span>
          <span><span class="text-green-500">&#10003;</span> {{ t('report3.first-dividend') }}</span>
        </div>
      </div>

      <!-- Filters -->
      <div class="card p-4">
        <h3 class="text-lg font-semibold mb-4">{{ t('report3.transactions') }}</h3>
        <div class="flex flex-col sm:flex-row gap-4 mb-4">
          <!-- Search -->
          <div class="flex-1">
            <InputText
              v-model="searchQuery"
              :placeholder="t('report3.search-placeholder')"
              class="w-full"
            />
          </div>

          <!-- Event Type Filter -->
          <Select
            v-model="selectedEventType"
            :options="eventTypeOptions"
            optionLabel="label"
            optionValue="value"
            :placeholder="t('report3.filter-type')"
            class="w-full sm:w-48"
          />

          <!-- Date Range -->
          <Calendar
            v-model="dateRange"
            selectionMode="range"
            :placeholder="t('report3.date-range')"
            dateFormat="dd/mm/yy"
            showIcon
            class="w-full sm:w-64"
          />
        </div>

        <!-- MOBILE: Stacked cards (below md) -->
        <div class="md:hidden">
          <div v-if="filteredEarnings.length === 0" class="text-center text-color-secondary py-4 text-sm">
            {{ t('report3.no-data') }}
          </div>
          <div class="space-y-2">
            <div
              v-for="(e, idx) in filteredEarnings"
              :key="idx"
              class="p-3 rounded-lg border border-surface-200 dark:border-surface-700"
            >
              <!-- Row 1: Ticker + Type badge + Net Value -->
              <div class="flex justify-between items-center mb-1">
                <div class="flex items-center gap-2">
                  <span class="font-semibold text-sm">{{ e.assetTicker }}</span>
                  <span class="px-1.5 py-0.5 rounded text-[10px]" :class="{
                    'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200': e.eventType === 'Dividend',
                    'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200': e.eventType === 'JCP',
                    'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200': e.eventType === 'Interest',
                    'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200': e.eventType === 'Rendimento'
                  }">{{ e.eventType }}</span>
                </div>
                <span class="font-semibold text-sm text-green-600 dark:text-green-400">
                  {{ formatCurrency(e.netValue, e.currency) }}
                </span>
              </div>
              <!-- Row 2: Date | Qty × Value/Unit = Gross -->
              <div class="text-xs text-color-secondary">
                {{ formatDate(e.eventDate) }} &middot; {{ e.quantity.toFixed(0) }} × {{ formatCurrency(e.valuePerUnit, e.currency) }} = {{ formatCurrency(e.totalValue, e.currency) }}
              </div>
            </div>
          </div>
        </div>

        <!-- DESKTOP: Transactions Table (md and above) -->
        <DataTable
          class="hidden md:block"
          :value="filteredEarnings"
          paginator
          :rows="20"
          :rowsPerPageOptions="[10, 20, 50, 100]"
          responsiveLayout="scroll"
          stripedRows
          sortField="eventDate"
          :sortOrder="-1"
        >
          <Column field="assetTicker" :header="t('report3.ticker')" sortable style="width: 100px">
            <template #body="{ data }">
              <span class="font-semibold">{{ data.assetTicker }}</span>
            </template>
          </Column>
          <Column field="eventType" :header="t('report3.type')" sortable style="width: 100px">
            <template #body="{ data }">
              <span class="px-2 py-1 rounded text-xs" :class="{
                'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200': data.eventType === 'Dividend',
                'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200': data.eventType === 'JCP',
                'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200': data.eventType === 'Interest',
                'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200': data.eventType === 'Rendimento'
              }">
                {{ data.eventType }}
              </span>
            </template>
          </Column>
          <Column field="eventDate" :header="t('report3.date')" sortable style="width: 110px">
            <template #body="{ data }">
              {{ formatDate(data.eventDate) }}
            </template>
          </Column>
          <Column field="quantity" :header="t('report3.quantity')" sortable style="width: 80px">
            <template #body="{ data }">
              {{ data.quantity.toFixed(0) }}
            </template>
          </Column>
          <Column field="valuePerUnit" :header="t('report3.value-per-unit')" sortable style="width: 100px">
            <template #body="{ data }">
              {{ formatCurrency(data.valuePerUnit, data.currency) }}
            </template>
          </Column>
          <Column field="totalValue" :header="t('report3.gross-value')" sortable style="width: 120px">
            <template #body="{ data }">
              {{ formatCurrency(data.totalValue, data.currency) }}
            </template>
          </Column>
          <Column field="netValue" :header="t('report3.net-value')" sortable style="width: 120px">
            <template #body="{ data }">
              <span class="font-semibold text-green-600 dark:text-green-400">
                {{ formatCurrency(data.netValue, data.currency) }}
              </span>
            </template>
          </Column>
        </DataTable>
      </div>
    </div>
  </div>
</template>
