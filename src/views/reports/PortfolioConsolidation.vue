<script setup lang="ts">
import { ref, watch, onMounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Chart from 'primevue/chart'
import ToggleSwitch from 'primevue/toggleswitch'
import FinancePortfolioSelector from '@/components/dropdown/FinancePortfolioSelector.vue'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { UseIdealAllocation } from '@/composables/UseIdealAllocation'
import { PortfolioService, type PortfolioResponse, type AssetLedgerResponse } from '@/services/PortfolioService'
import { FixedIncomeService, type FixedIncomeAsset } from '@/services/FixedIncomeService'
import { ExchangeRateService } from '@/services/ExchangeRateService'
import { SectorAllocationService, type SectorComposition, type SectorAllocation } from '@/services/SectorAllocationService'
import { AllocationService } from '@/services/AllocationService'
import UserService from '@/services/UserService'

const { t } = useI18n()

/* ---------- Helpers ---------- */
const num = (v: unknown, d = 0): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : d
}

/* ---------- Portfolio selection ---------- */
const pf = UsePortfolioSelection()
const ideal = UseIdealAllocation()

/* ---------- State ---------- */
const portfolio = ref<PortfolioResponse | null>(null)
const fiAssets = ref<FixedIncomeAsset[] | null>(null)
const sectorComposition = ref<SectorComposition[]>([])
const sectorTargetAllocations = ref<SectorAllocation[]>([])
const assetRatios = ref<any[]>([]) // Per-asset target ratios for AssetAllocation mode
const rebalanceMode = ref<string>('MacroOnly')
const loading = ref(false)
const showIdealAllocation = ref(false)

/* ---------- Computed: Is Asset Allocation Mode ---------- */
const isAssetAllocationMode = computed(() => rebalanceMode.value === 'AssetAllocation')

/* ---------- Computed: Is Sector Allocation Mode ---------- */
const isSectorMode = computed(() => rebalanceMode.value === 'SectorAllocation')

/* ---------- Today's USD→BRL from PTAX ---------- */
const usdBrlToday = ref<number | null>(null)

async function loadFxToday() {
  try {
    usdBrlToday.value = await ExchangeRateService.usdToBrlOn(new Date())
  } catch {
    usdBrlToday.value = null
  }
}

/* ---------- Asset calculations (same as Dashboard.vue) ---------- */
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

/* Brazilian FIIs */
const fiiRows = computed<AssetLedgerResponse[]>(() =>
  brAllRows.value.filter(r => (r as any)?.assetType === 'fii')
)
const fiiTotal = computed(() => fiiRows.value.reduce((sum, r) => sum + stockRowCurrentValue(r), 0))

/* Fixed income */
const fiTotal = computed(() =>
  (fiAssets.value ?? []).reduce((s, r) => s + (num(r?.quantity) > 0 ? num(r?.currentValue) : 0), 0)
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
const reitTotalBRL = computed(() =>
  reitRows.value.reduce((sum, r: any) => {
    const rowUSD = stockRowCurrentValueUSD(r)
    const fxToday = num(usdBrlToday.value, 0)
    const fxRow = num(r?.currentExchangeRate) || num(r?.averageExchangeRate)
    const fx = fxToday > 0 ? fxToday : fxRow
    return sum + (fx > 0 ? rowUSD * fx : 0)
  }, 0)
)

/* Total allocation */
const allocTotalBRL = computed(() => brTotal.value + fiiTotal.value + fiTotal.value + usTotalBRL.value + reitTotalBRL.value)

/* Current allocation percentages */
const brAllocPct = computed(() => (allocTotalBRL.value ? (brTotal.value / allocTotalBRL.value) * 100 : 0))
const fiiAllocPct = computed(() => (allocTotalBRL.value ? (fiiTotal.value / allocTotalBRL.value) * 100 : 0))
const fiAllocPct = computed(() => (allocTotalBRL.value ? (fiTotal.value / allocTotalBRL.value) * 100 : 0))
const usAllocPct = computed(() => (allocTotalBRL.value ? (usTotalBRL.value / allocTotalBRL.value) * 100 : 0))
const reitAllocPct = computed(() => (allocTotalBRL.value ? (reitTotalBRL.value / allocTotalBRL.value) * 100 : 0))

/* Ideal allocation */
const idealBrazil = computed(() => ideal.ideal.value?.brazil ?? null)
const idealFii = computed(() => ideal.ideal.value?.fii ?? null)
const idealFixed = computed(() => ideal.ideal.value?.fixed ?? null)
const idealAmerican = computed(() => ideal.ideal.value?.american ?? null)
const idealReit = computed(() => ideal.ideal.value?.reit ?? null)

/* ---------- Chart data ---------- */
const macroChartData = ref<any>(null)
const macroChartOptions = ref<any>(null)
const idealMacroChartData = ref<any>(null)

/* ---------- Asset allocation chart and list data (per asset type) ---------- */
interface AssetAllocationItem {
  ticker: string
  percentage: number
  idealPercentage?: number // For comparing current vs ideal
  value: number
  color: string
}

// Separate lists per asset type
const brStocksAllocationList = ref<AssetAllocationItem[]>([])
const fiiAllocationList = ref<AssetAllocationItem[]>([])
const fiAllocationList = ref<AssetAllocationItem[]>([])
const usStocksAllocationList = ref<AssetAllocationItem[]>([])
const reitAllocationList = ref<AssetAllocationItem[]>([])

// Chart data per asset type (current allocation)
const brStocksChartData = ref<any>(null)
const fiiChartData = ref<any>(null)
const fiChartData = ref<any>(null)
const usStocksChartData = ref<any>(null)
const reitChartData = ref<any>(null)

// Ideal allocation chart data per asset type (for side-by-side comparison)
const brStocksIdealChartData = ref<any>(null)
const fiiIdealChartData = ref<any>(null)
const fiIdealChartData = ref<any>(null)
const usStocksIdealChartData = ref<any>(null)
const reitIdealChartData = ref<any>(null)

// Sector allocation chart data
const sectorChartData = ref<any>(null)
interface SectorAllocationItem {
  sector: string
  value: number
  percentage: number
  idealPercentage?: number // Target percentage from sector allocation settings
  assetCount: number
  color: string
}
const sectorAllocationList = ref<SectorAllocationItem[]>([])

/* Generate colors for asset chart */
function generateColors(count: number): string[] {
  const baseColors = [
    '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899',
    '#06B6D4', '#84CC16', '#F97316', '#6366F1', '#14B8A6',
    '#EAB308', '#A855F7', '#22C55E', '#0EA5E9', '#D946EF',
    '#EF4444', '#64748B', '#78716C', '#0D9488', '#7C3AED'
  ]
  const colors: string[] = []
  for (let i = 0; i < count; i++) {
    colors.push(baseColors[i % baseColors.length])
  }
  return colors
}

/* ---------- Fetch portfolio data ---------- */
async function loadData(portfolioId: string) {
  loading.value = true
  try {
    const [portfolioData, fiData, sectorData, allocationData, sectorTargets] = await Promise.all([
      PortfolioService.getAssets(UserService.ownerId, portfolioId),
      FixedIncomeService.list(portfolioId), // Pre-calculated by overnight service
      SectorAllocationService.getSectorComposition(portfolioId),
      AllocationService.getAllocation(portfolioId),
      SectorAllocationService.getSectorAllocation(portfolioId)
    ])

    await loadFxToday()
    await ideal.load(portfolioId)

    portfolio.value = portfolioData
    fiAssets.value = fiData
    sectorComposition.value = sectorData
    rebalanceMode.value = allocationData?.macroAllocation?.rebalanceMode ?? 'MacroOnly'
    sectorTargetAllocations.value = sectorTargets
    assetRatios.value = allocationData?.assetRatios ?? []

    buildCharts()
  } catch (e) {
    console.error('[PortfolioConsolidation] load error:', e)
    portfolio.value = null
    fiAssets.value = null
    sectorComposition.value = []
    rebalanceMode.value = 'MacroOnly'
    sectorTargetAllocations.value = []
    assetRatios.value = []
  } finally {
    loading.value = false
  }
}

function buildCharts() {
  if (!portfolio.value) return

  const documentStyle = getComputedStyle(document.documentElement)
  const textColor = documentStyle.getPropertyValue('--p-text-color')

  // Colors for macro allocation
  const macroColors = [
    documentStyle.getPropertyValue('--p-blue-500'),    // BR Stocks
    documentStyle.getPropertyValue('--p-green-500'),   // FIIs
    documentStyle.getPropertyValue('--p-orange-500'),  // Fixed Income
    documentStyle.getPropertyValue('--p-purple-500'),  // US Stocks
    documentStyle.getPropertyValue('--p-pink-500')     // REITs
  ]

  // Macro allocation chart data
  macroChartData.value = {
    labels: [
      t('report2.brazilian-stocks'),
      t('report2.brazilian-fiis'),
      t('report2.fixed-income'),
      t('report2.american-stocks'),
      t('report2.american-reits')
    ],
    datasets: [
      {
        data: [
          brAllocPct.value,
          fiiAllocPct.value,
          fiAllocPct.value,
          usAllocPct.value,
          reitAllocPct.value
        ],
        backgroundColor: macroColors,
        borderColor: macroColors
      }
    ]
  }

  // Ideal macro allocation chart data
  idealMacroChartData.value = {
    labels: [
      t('report2.brazilian-stocks'),
      t('report2.brazilian-fiis'),
      t('report2.fixed-income'),
      t('report2.american-stocks'),
      t('report2.american-reits')
    ],
    datasets: [
      {
        data: [
          idealBrazil.value ?? 0,
          idealFii.value ?? 0,
          idealFixed.value ?? 0,
          idealAmerican.value ?? 0,
          idealReit.value ?? 0
        ],
        backgroundColor: macroColors,
        borderColor: macroColors
      }
    ]
  }

  // Build asset-level list data
  buildAssetCharts()

  // Build sector allocation chart
  buildSectorChart()

  // Chart options for pie charts - no legends, hover for details
  macroChartOptions.value = {
    plugins: {
      legend: {
        display: false // Remove legend - user hovers for details
      },
      tooltip: {
        callbacks: {
          label: function(context: any) {
            return `${context.label}: ${context.raw.toFixed(1)}%`
          }
        }
      },
      datalabels: {
        display: false
      }
    }
  }
}

/** Helper to get ideal percentage for an asset from assetRatios (as portfolio %) */
function getIdealPercentageForAsset(ticker: string): number | undefined {
  if (!isAssetAllocationMode.value || assetRatios.value.length === 0) return undefined
  // AssetRatios format: { assetName: 'TICKER', targetRatio: 0.05, ... }
  const ratio = assetRatios.value.find(r =>
    (r?.assetName ?? r?.AssetName ?? '').toUpperCase() === ticker.toUpperCase()
  )
  if (!ratio) return undefined
  const targetRatio = num(ratio?.targetRatio ?? ratio?.TargetRatio ?? 0)
  // targetRatio is 0-1 (portfolio %), convert to percentage
  return targetRatio > 0 ? targetRatio * 100 : undefined
}

/** Helper to build chart data and list for a single asset type, plus ideal chart */
function buildSingleAssetTypeChart(
  assets: { ticker: string; value: number }[],
  listRef: typeof brStocksAllocationList,
  chartRef: typeof brStocksChartData,
  idealChartRef: typeof brStocksIdealChartData
) {
  if (assets.length === 0) {
    listRef.value = []
    chartRef.value = null
    idealChartRef.value = null
    return
  }

  // Sort by value descending
  const sorted = [...assets].sort((a, b) => b.value - a.value)
  const total = sorted.reduce((sum, a) => sum + a.value, 0)
  const colors = generateColors(sorted.length)

  // Build list with percentage, value, and color
  listRef.value = sorted.map((a, i) => ({
    ticker: a.ticker,
    percentage: total > 0 ? (a.value / total) * 100 : 0,
    value: a.value,
    color: colors[i]
  }))

  // Build current allocation donut chart
  chartRef.value = {
    labels: sorted.map(a => a.ticker),
    datasets: [
      {
        data: sorted.map(a => total > 0 ? (a.value / total) * 100 : 0),
        backgroundColor: colors,
        borderColor: colors
      }
    ]
  }

  // Build ideal allocation donut chart (only for AssetAllocation mode)
  if (isAssetAllocationMode.value && assetRatios.value.length > 0) {
    // Get ideal percentages (as portfolio %) for each asset in this type
    const idealData = sorted.map(a => {
      const idealPct = getIdealPercentageForAsset(a.ticker)
      return { ticker: a.ticker, idealPct: idealPct ?? 0 }
    })

    // Sum of ideal percentages for this asset type (portfolio % basis)
    const idealTypeTotal = idealData.reduce((sum, d) => sum + d.idealPct, 0)

    // Normalize: convert portfolio % to within-type %
    // If type total is 0, fall back to equal distribution
    const normalizedData = idealData.map(d => {
      if (idealTypeTotal > 0) {
        return (d.idealPct / idealTypeTotal) * 100
      }
      return 100 / sorted.length // Equal distribution fallback
    })

    idealChartRef.value = {
      labels: sorted.map(a => a.ticker),
      datasets: [
        {
          data: normalizedData,
          backgroundColor: colors,
          borderColor: colors
        }
      ]
    }
  } else {
    idealChartRef.value = null
  }
}

function buildAssetCharts() {
  // Brazilian stocks
  const brAssets = brRows.value.map(r => ({
    ticker: r?.assetTicker || 'Unknown',
    value: stockRowCurrentValue(r)
  }))
  buildSingleAssetTypeChart(brAssets, brStocksAllocationList, brStocksChartData, brStocksIdealChartData)

  // FIIs
  const fiiAssetsList = fiiRows.value.map(r => ({
    ticker: r?.assetTicker || 'Unknown',
    value: stockRowCurrentValue(r)
  }))
  buildSingleAssetTypeChart(fiiAssetsList, fiiAllocationList, fiiChartData, fiiIdealChartData)

  // Fixed income (grouped by bondCode)
  const fiGrouped: Record<string, number> = {}
  for (const r of fiAssets.value ?? []) {
    if (num(r?.quantity) > 0 && r?.bondCode) {
      const code = String(r.bondCode)
      fiGrouped[code] = (fiGrouped[code] || 0) + num(r?.currentValue)
    }
  }
  const fiAssetsList = Object.entries(fiGrouped).map(([code, value]) => ({ ticker: code, value }))
  buildSingleAssetTypeChart(fiAssetsList, fiAllocationList, fiChartData, fiIdealChartData)

  // US stocks
  const usAssets = usRows.value.map(r => {
    const rowUSD = stockRowCurrentValueUSD(r)
    const fxToday = num(usdBrlToday.value, 0)
    const fxRow = num((r as any)?.currentExchangeRate) || num((r as any)?.averageExchangeRate)
    const fx = fxToday > 0 ? fxToday : fxRow
    return {
      ticker: r?.assetTicker || 'Unknown',
      value: fx > 0 ? rowUSD * fx : 0
    }
  })
  buildSingleAssetTypeChart(usAssets, usStocksAllocationList, usStocksChartData, usStocksIdealChartData)

  // REITs
  const reitAssets = reitRows.value.map(r => {
    const rowUSD = stockRowCurrentValueUSD(r)
    const fxToday = num(usdBrlToday.value, 0)
    const fxRow = num((r as any)?.currentExchangeRate) || num((r as any)?.averageExchangeRate)
    const fx = fxToday > 0 ? fxToday : fxRow
    return {
      ticker: r?.assetTicker || 'Unknown',
      value: fx > 0 ? rowUSD * fx : 0
    }
  })
  buildSingleAssetTypeChart(reitAssets, reitAllocationList, reitChartData, reitIdealChartData)
}

/** Build sector allocation chart from sector composition data */
function buildSectorChart() {
  if (!sectorComposition.value || sectorComposition.value.length === 0) {
    sectorChartData.value = null
    sectorAllocationList.value = []
    return
  }

  // Aggregate sectors across all asset types
  // Each sector's value is its totalValue from all asset types combined
  const sectorTotals: Record<string, { value: number; assetCount: number }> = {}

  for (const comp of sectorComposition.value) {
    const sector = comp.sector || 'Unknown'
    if (!sectorTotals[sector]) {
      sectorTotals[sector] = { value: 0, assetCount: 0 }
    }
    sectorTotals[sector].value += comp.totalValue
    sectorTotals[sector].assetCount += comp.assetCount
  }

  // Build a map of ideal percentages from sector target allocations
  // Sum up target percentages for each sector across all asset types
  const sectorIdealMap: Record<string, number> = {}
  for (const target of sectorTargetAllocations.value) {
    const sector = target.sector || 'Unknown'
    sectorIdealMap[sector] = (sectorIdealMap[sector] || 0) + (target.targetPercentage * 100)
  }

  // Convert to array and sort by value descending
  const sorted = Object.entries(sectorTotals)
    .map(([sector, data]) => ({ sector, ...data }))
    .sort((a, b) => b.value - a.value)

  if (sorted.length === 0) {
    sectorChartData.value = null
    sectorAllocationList.value = []
    return
  }

  // Calculate total for percentage
  const totalSectorValue = sorted.reduce((sum, s) => sum + s.value, 0)
  const colors = generateColors(sorted.length)

  // Build list with percentages and ideal percentages
  sectorAllocationList.value = sorted.map((s, i) => ({
    sector: s.sector,
    value: s.value,
    percentage: totalSectorValue > 0 ? (s.value / totalSectorValue) * 100 : 0,
    idealPercentage: sectorIdealMap[s.sector] ?? undefined,
    assetCount: s.assetCount,
    color: colors[i]
  }))

  // Build donut chart data
  sectorChartData.value = {
    labels: sorted.map(s => s.sector),
    datasets: [
      {
        data: sorted.map(s => totalSectorValue > 0 ? (s.value / totalSectorValue) * 100 : 0),
        backgroundColor: colors,
        borderColor: colors
      }
    ]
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
    sectorComposition.value = []
    sectorTargetAllocations.value = []
    rebalanceMode.value = 'MacroOnly'
    macroChartData.value = null
    // Reset all asset type charts
    brStocksChartData.value = null
    fiiChartData.value = null
    fiChartData.value = null
    usStocksChartData.value = null
    reitChartData.value = null
    sectorChartData.value = null
    brStocksAllocationList.value = []
    fiiAllocationList.value = []
    fiAllocationList.value = []
    usStocksAllocationList.value = []
    reitAllocationList.value = []
    sectorAllocationList.value = []
    if (id) await loadData(id)
  }
)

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
    <h1 class="text-2xl font-semibold">{{ t('report2.title') }}</h1>

    <!-- Controls: Portfolio selector and Toggle -->
    <div class="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
      <!-- Portfolio selector -->
      <FinancePortfolioSelector
        :model-value="pf.selectedId.value"
        @update:model-value="onPortfolioChange"
      />

      <!-- Toggle for ideal allocation -->
      <div class="flex items-center gap-2">
        <ToggleSwitch v-model="showIdealAllocation" />
        <label class="text-sm">{{ t('report2.show-ideal') }}</label>
      </div>
    </div>

    <!-- Loading state -->
    <div v-if="!pf.ready.value || loading" class="text-center py-8">
      <i class="pi pi-spin pi-spinner text-4xl text-primary"></i>
      <p class="mt-2">{{ t('report2.loading') }}</p>
    </div>

    <!-- No portfolio selected -->
    <div v-else-if="!pf.selectedId.value" class="text-center py-8">
      <i class="pi pi-info-circle text-4xl text-color-secondary"></i>
      <p class="mt-2">{{ t('report2.select-portfolio') }}</p>
    </div>

    <!-- No data -->
    <div v-else-if="!macroChartData || allocTotalBRL === 0" class="text-center py-8">
      <i class="pi pi-chart-pie text-4xl text-color-secondary"></i>
      <p class="mt-2">{{ t('report2.no-data') }}</p>
    </div>

    <!-- Charts -->
    <div v-else class="space-y-8">
      <!-- Macro Allocation Section -->
      <div class="card">
        <h2 class="text-xl font-semibold mb-4">{{ t('report2.macro-allocation') }}</h2>
        <div :class="showIdealAllocation ? 'grid grid-cols-1 md:grid-cols-2 gap-6' : ''">
          <!-- Current Allocation -->
          <div>
            <h3 class="text-lg font-medium mb-2 text-center">{{ t('report2.current') }}</h3>
            <div class="flex justify-center">
              <Chart type="pie" :data="macroChartData" :options="macroChartOptions" class="w-full max-w-md" />
            </div>
          </div>

          <!-- Ideal Allocation -->
          <div v-if="showIdealAllocation">
            <h3 class="text-lg font-medium mb-2 text-center">{{ t('report2.ideal') }}</h3>
            <div class="flex justify-center">
              <Chart type="pie" :data="idealMacroChartData" :options="macroChartOptions" class="w-full max-w-md" />
            </div>
          </div>
        </div>

        <!-- Summary -->
        <div class="mt-4 text-center text-sm text-color-secondary">
          {{ t('report2.total-value') }}: {{ formatCurrency(allocTotalBRL) }}
        </div>
      </div>

      <!-- Sector Allocation Section (shown first if in Sector Mode) -->
      <div v-if="isSectorMode && sectorChartData && sectorAllocationList.length > 0" class="card">
        <h2 class="text-xl font-semibold mb-4">{{ t('report2.sector-allocation') }}</h2>
        <p class="text-sm text-color-secondary mb-4">{{ t('report2.sector-allocation-description') }}</p>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <!-- Donut Chart -->
          <div class="flex justify-center items-center">
            <Chart type="doughnut" :data="sectorChartData" :options="macroChartOptions" style="width: 280px; height: 280px;" />
          </div>

          <!-- Sector List with current vs ideal comparison -->
          <div class="w-full">
            <div
              v-for="item in sectorAllocationList"
              :key="item.sector"
              class="flex items-center gap-3 py-2 border-b border-surface-200 dark:border-surface-700 last:border-0"
            >
              <div class="w-3 h-3 rounded-full" :style="{ backgroundColor: item.color }"></div>
              <div class="flex-1 min-w-0">
                <span class="font-medium text-color text-sm">{{ item.sector }}</span>
                <span class="text-color-secondary text-xs ml-1">({{ item.assetCount }})</span>
              </div>
              <span class="text-color font-semibold text-sm w-14 text-right">{{ item.percentage.toFixed(1) }}%</span>
              <span class="text-color-secondary text-xs w-20 text-right">{{ formatCurrency(item.value) }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Asset Allocation by Type Section -->
      <div class="card">
        <h2 class="text-xl font-semibold mb-4">{{ t('report2.asset-allocation') }}</h2>

        <!-- Grid of asset type charts -->
        <div class="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">

          <!-- Brazilian Stocks -->
          <div v-if="brStocksChartData && brStocksAllocationList.length > 0" class="border border-surface-200 dark:border-surface-700 rounded-lg p-4">
            <h3 class="text-lg font-medium mb-3 text-center">{{ t('report2.brazilian-stocks') }}</h3>
            <div class="flex flex-col gap-4">
              <!-- Donut Charts: Current and Ideal side-by-side -->
              <div class="flex justify-center gap-4">
                <div class="text-center">
                  <Chart type="doughnut" :data="brStocksChartData" :options="macroChartOptions" style="width: 140px; height: 140px;" />
                  <p class="text-xs text-color-secondary mt-1">{{ t('report2.current') }}</p>
                </div>
                <div v-if="showIdealAllocation && brStocksIdealChartData" class="text-center">
                  <Chart type="doughnut" :data="brStocksIdealChartData" :options="macroChartOptions" style="width: 140px; height: 140px;" />
                  <p class="text-xs text-color-secondary mt-1">{{ t('report2.ideal') }}</p>
                </div>
              </div>
              <!-- Asset List -->
              <div class="w-full">
                <div
                  v-for="item in brStocksAllocationList"
                  :key="item.ticker"
                  class="flex items-center gap-2 py-1"
                >
                  <span class="font-medium text-color text-xs w-14">{{ item.ticker }}</span>
                  <span class="text-color-secondary text-xs w-12 text-right">{{ item.percentage.toFixed(1) }}%</span>
                  <span class="text-color-secondary text-xs w-20 text-right">{{ formatCurrency(item.value) }}</span>
                  <!-- Proportional bar - width relative to max percentage in this list -->
                  <div class="flex-1 h-2 rounded overflow-hidden">
                    <div class="h-full rounded" :style="{ width: (item.percentage / (brStocksAllocationList[0]?.percentage || 100)) * 100 + '%', backgroundColor: item.color }"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- FIIs -->
          <div v-if="fiiChartData && fiiAllocationList.length > 0" class="border border-surface-200 dark:border-surface-700 rounded-lg p-4">
            <h3 class="text-lg font-medium mb-3 text-center">{{ t('report2.brazilian-fiis') }}</h3>
            <div class="flex flex-col gap-4">
              <!-- Donut Charts: Current and Ideal side-by-side -->
              <div class="flex justify-center gap-4">
                <div class="text-center">
                  <Chart type="doughnut" :data="fiiChartData" :options="macroChartOptions" style="width: 140px; height: 140px;" />
                  <p class="text-xs text-color-secondary mt-1">{{ t('report2.current') }}</p>
                </div>
                <div v-if="showIdealAllocation && fiiIdealChartData" class="text-center">
                  <Chart type="doughnut" :data="fiiIdealChartData" :options="macroChartOptions" style="width: 140px; height: 140px;" />
                  <p class="text-xs text-color-secondary mt-1">{{ t('report2.ideal') }}</p>
                </div>
              </div>
              <!-- Asset List -->
              <div class="w-full">
                <div
                  v-for="item in fiiAllocationList"
                  :key="item.ticker"
                  class="flex items-center gap-2 py-1"
                >
                  <span class="font-medium text-color text-xs w-14">{{ item.ticker }}</span>
                  <span class="text-color-secondary text-xs w-12 text-right">{{ item.percentage.toFixed(1) }}%</span>
                  <span class="text-color-secondary text-xs w-20 text-right">{{ formatCurrency(item.value) }}</span>
                  <div class="flex-1 h-2 rounded overflow-hidden">
                    <div class="h-full rounded" :style="{ width: (item.percentage / (fiiAllocationList[0]?.percentage || 100)) * 100 + '%', backgroundColor: item.color }"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Fixed Income -->
          <div v-if="fiChartData && fiAllocationList.length > 0" class="border border-surface-200 dark:border-surface-700 rounded-lg p-4">
            <h3 class="text-lg font-medium mb-3 text-center">{{ t('report2.fixed-income') }}</h3>
            <div class="flex flex-col gap-4">
              <!-- Donut Charts: Current and Ideal side-by-side -->
              <div class="flex justify-center gap-4">
                <div class="text-center">
                  <Chart type="doughnut" :data="fiChartData" :options="macroChartOptions" style="width: 140px; height: 140px;" />
                  <p class="text-xs text-color-secondary mt-1">{{ t('report2.current') }}</p>
                </div>
                <div v-if="showIdealAllocation && fiIdealChartData" class="text-center">
                  <Chart type="doughnut" :data="fiIdealChartData" :options="macroChartOptions" style="width: 140px; height: 140px;" />
                  <p class="text-xs text-color-secondary mt-1">{{ t('report2.ideal') }}</p>
                </div>
              </div>
              <!-- Asset List -->
              <div class="w-full">
                <div
                  v-for="item in fiAllocationList"
                  :key="item.ticker"
                  class="flex items-center gap-2 py-1"
                >
                  <span class="font-medium text-color text-xs w-14 truncate" :title="item.ticker">{{ item.ticker }}</span>
                  <span class="text-color-secondary text-xs w-12 text-right">{{ item.percentage.toFixed(1) }}%</span>
                  <span class="text-color-secondary text-xs w-20 text-right">{{ formatCurrency(item.value) }}</span>
                  <div class="flex-1 h-2 rounded overflow-hidden">
                    <div class="h-full rounded" :style="{ width: (item.percentage / (fiAllocationList[0]?.percentage || 100)) * 100 + '%', backgroundColor: item.color }"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- US Stocks -->
          <div v-if="usStocksChartData && usStocksAllocationList.length > 0" class="border border-surface-200 dark:border-surface-700 rounded-lg p-4">
            <h3 class="text-lg font-medium mb-3 text-center">{{ t('report2.american-stocks') }}</h3>
            <div class="flex flex-col gap-4">
              <!-- Donut Charts: Current and Ideal side-by-side -->
              <div class="flex justify-center gap-4">
                <div class="text-center">
                  <Chart type="doughnut" :data="usStocksChartData" :options="macroChartOptions" style="width: 140px; height: 140px;" />
                  <p class="text-xs text-color-secondary mt-1">{{ t('report2.current') }}</p>
                </div>
                <div v-if="showIdealAllocation && usStocksIdealChartData" class="text-center">
                  <Chart type="doughnut" :data="usStocksIdealChartData" :options="macroChartOptions" style="width: 140px; height: 140px;" />
                  <p class="text-xs text-color-secondary mt-1">{{ t('report2.ideal') }}</p>
                </div>
              </div>
              <!-- Asset List -->
              <div class="w-full">
                <div
                  v-for="item in usStocksAllocationList"
                  :key="item.ticker"
                  class="flex items-center gap-2 py-1"
                >
                  <span class="font-medium text-color text-xs w-14">{{ item.ticker }}</span>
                  <span class="text-color-secondary text-xs w-12 text-right">{{ item.percentage.toFixed(1) }}%</span>
                  <span class="text-color-secondary text-xs w-20 text-right">{{ formatCurrency(item.value) }}</span>
                  <div class="flex-1 h-2 rounded overflow-hidden">
                    <div class="h-full rounded" :style="{ width: (item.percentage / (usStocksAllocationList[0]?.percentage || 100)) * 100 + '%', backgroundColor: item.color }"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- REITs -->
          <div v-if="reitChartData && reitAllocationList.length > 0" class="border border-surface-200 dark:border-surface-700 rounded-lg p-4">
            <h3 class="text-lg font-medium mb-3 text-center">{{ t('report2.american-reits') }}</h3>
            <div class="flex flex-col gap-4">
              <!-- Donut Charts: Current and Ideal side-by-side -->
              <div class="flex justify-center gap-4">
                <div class="text-center">
                  <Chart type="doughnut" :data="reitChartData" :options="macroChartOptions" style="width: 140px; height: 140px;" />
                  <p class="text-xs text-color-secondary mt-1">{{ t('report2.current') }}</p>
                </div>
                <div v-if="showIdealAllocation && reitIdealChartData" class="text-center">
                  <Chart type="doughnut" :data="reitIdealChartData" :options="macroChartOptions" style="width: 140px; height: 140px;" />
                  <p class="text-xs text-color-secondary mt-1">{{ t('report2.ideal') }}</p>
                </div>
              </div>
              <!-- Asset List -->
              <div class="w-full">
                <div
                  v-for="item in reitAllocationList"
                  :key="item.ticker"
                  class="flex items-center gap-2 py-1"
                >
                  <span class="font-medium text-color text-xs w-14">{{ item.ticker }}</span>
                  <span class="text-color-secondary text-xs w-12 text-right">{{ item.percentage.toFixed(1) }}%</span>
                  <span class="text-color-secondary text-xs w-20 text-right">{{ formatCurrency(item.value) }}</span>
                  <div class="flex-1 h-2 rounded overflow-hidden">
                    <div class="h-full rounded" :style="{ width: (item.percentage / (reitAllocationList[0]?.percentage || 100)) * 100 + '%', backgroundColor: item.color }"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  </div>
</template>
