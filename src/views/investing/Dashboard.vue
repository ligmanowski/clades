<script setup lang="ts">
import { ref, watch, onMounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

/* Selector */
import FinancePortfolioSelector from '@/components/dropdown/FinancePortfolioSelector.vue'
import PortfolioKpis from '@/components/PortfolioKpis.vue'
/* Tables */
import BrazilianStocksTable from '@/views/investing/BrazilianStocksTable.vue'
import FixedIncomeTable from '@/views/investing/FixedIncomeTable.vue'
import AmericanStocksTable from '@/views/investing/AmericanStocksTable.vue'
import CryptoTable from '@/views/investing/CryptoTable.vue'

/* Proven accordion + buttons */
import FinanceAccordion from '@/components/accordion/FinanceAccordion.vue'
import FinanceIconButton from '@/components/button/FinanceIconButton.vue'
import FinanceProgressSpinner from '@/components/progress/FinanceProgressSpinner.vue'

/* Services / composables */
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { UseIdealAllocation } from '@/composables/UseIdealAllocation'
import { PortfolioService, type PortfolioResponse, type AssetLedgerResponse } from '@/services/PortfolioService'
import { CryptoService } from '@/services/CryptoService'
import { FixedIncomeService, type FixedIncomeAsset } from '@/services/FixedIncomeService'
import { ExchangeRateService } from '@/services/ExchangeRateService'
import { BenchmarkService, type BenchmarkReturnsResponse } from '@/services/BenchmarkService'
import UserService from '@/services/UserService'

/* ---------- state ---------- */
const pf = UsePortfolioSelection()
const ideal = UseIdealAllocation()

const portfolio = ref<PortfolioResponse | null>(null)
const fiAssets = ref<FixedIncomeAsset[] | null>(null)
const cryptoAssets = ref<AssetLedgerResponse[] | null>(null)
const loading = ref(false)

/* Granular loading states for visual troubleshooting */
const stocksLoading = ref(false)
const fiLoading = ref(false)
const cryptoLoading = ref(false)
const idealLoading = ref(false)

/* Benchmark data (CDI and IBOV actual returns) */
const benchmarkData = ref<BenchmarkReturnsResponse | null>(null)
const benchmarkLoading = ref(false)

/* First investment date from historical data API (accurate calculation) */
const historicalFirstDate = ref<Date | null>(null)

/* helpers to format the "Alloc current / ideal" piece */
/* Show whole percents cleanly (40%) but keep 1 decimal for small/fractional allocations
 * (e.g. crypto at 0.5%) so they don't misleadingly round up to "1%". */
const fmtPct1 = (n: number) => {
  const v = Number.isFinite(n) ? n : 0
  const r = Math.round(v * 10) / 10
  return Number.isInteger(r) ? r.toFixed(0) : r.toFixed(1)
}
const fmtAlloc = (cur: number, idealPct: number | null) =>
  `${fmtPct1(cur)}%${idealPct === null ? '' : ` / ${fmtPct1(idealPct)}%`}`

/* Today’s USD→BRL from PTAX (with fallbacks inside the service) */
const usdBrlToday = ref<number | null>(null)
const fxLoading = ref(false)
async function loadFxToday() {
  try {
    fxLoading.value = true
    usdBrlToday.value = await ExchangeRateService.usdToBrlOn(new Date())
  } catch {
    usdBrlToday.value = null
  } finally {
    fxLoading.value = false
  }
}

/* ---------- fetch ---------- */
async function loadPortfolio(id: string) {
  loading.value = true
  stocksLoading.value = true
  fiLoading.value = true
  cryptoLoading.value = true
  idealLoading.value = true

  // Load all data in parallel so each accordion can display as its data arrives
  // This helps with visual troubleshooting - spinners show which data source is slow
  const stocksPromise = PortfolioService.getAssets(UserService.ownerId, id)
    .then(data => {
      portfolio.value = data
      stocksLoading.value = false
    })
    .catch(e => {
      console.error('[Dashboard] portfolio load error:', e)
      portfolio.value = null
      stocksLoading.value = false
    })

  // Fixed Income: values are pre-calculated by overnight service
  // Just fetch stored values for instant response
  const fiPromise = FixedIncomeService.list(id)
    .then(data => {
      fiAssets.value = data
      fiLoading.value = false
      console.log('[Dashboard] Fixed income loaded:', data.length, 'assets')
    })
    .catch(e => {
      console.error('[Dashboard] fixed income load error:', e)
      fiAssets.value = []
      fiLoading.value = false
    })

  // Crypto: isolated load (own current prices scraped server-side). Totals only for now.
  const cryptoPromise = CryptoService.list(id)
    .then(data => {
      cryptoAssets.value = data
      cryptoLoading.value = false
    })
    .catch(e => {
      console.error('[Dashboard] crypto load error:', e)
      cryptoAssets.value = []
      cryptoLoading.value = false
    })

  const idealPromise = ideal.load(id)
    .then(() => {
      idealLoading.value = false
    })
    .catch(e => {
      console.error('[Dashboard] ideal allocation load error:', e)
      idealLoading.value = false
    })

  // Wait for all to complete before setting main loading to false
  await Promise.all([stocksPromise, fiPromise, cryptoPromise, idealPromise])
  loading.value = false
}

onMounted(async () => {
  await pf.whenReady()
  await loadFxToday()
  if (pf.selectedId.value) await loadPortfolio(pf.selectedId.value)
})

watch(
  () => pf.selectedId.value,
  async (id) => {
    if (!pf.ready.value) return
    portfolio.value = null
    fiAssets.value = null
    cryptoAssets.value = null
    benchmarkData.value = null // reset benchmark data when switching portfolio
    await loadFxToday() // refresh FX when switching portfolio/day
    if (id) await loadPortfolio(id)
  }
)

/* Load benchmark returns when portfolio data is loaded (firstInvestmentDate becomes available) */
watch(
  () => portfolio.value,
  async () => {
    // Wait a tick to ensure computed values are updated
    await new Promise(resolve => setTimeout(resolve, 100))
    if (portfolio.value) {
      await loadBenchmarkReturns()
    }
  }
)

/* refresh portfolio data after move/delete operations */
async function refreshPortfolio() {
  if (pf.selectedId.value) {
    await loadPortfolio(pf.selectedId.value)
  }
}

/* normalize selector payloads */
function onPortfolioChange(payload: any) {
  if (typeof payload === 'string') pf.selectedId.value = payload
  else if (payload && typeof payload === 'object') pf.selectedId.value = payload.id ?? payload.value ?? null
  else pf.selectedId.value = null as any
}

// --- collapse/expand all ---
const allOpen = ref(false)
const accKey = ref(0)
function expandAll() { allOpen.value = true;  accKey.value++ }
function collapseAll() { allOpen.value = false; accKey.value++ }
// --- collapse/expand all ---

/* expose a *string* for AmericanStocksTable prop (avoids TS error) */
const portfolioIdStr = computed(() => pf.selectedId.value ?? '')

/* ---------- helpers / aggregates ---------- */
const brl = (v: number) =>
  (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 2 })

const usdFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
const usd = (v: number) => usdFmt.format(Number(v) || 0)

const num = (v: unknown, d = 0) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : d
}

function stockRowCurrentValue(s: AssetLedgerResponse): number {
  const backend = num((s as any)?.totalCurrentValue)
  if (backend !== 0) return backend
  return num(s?.quantity) * num(s?.currentPrice)
}

function stockRowCurrentValueUSD(r: AssetLedgerResponse): number {
  // For American rows, backend totalCurrentValue must be USD; otherwise fall back.
  const backendUSD = num((r as any)?.totalCurrentValue)
  return backendUSD !== 0 ? backendUSD : num(r?.quantity) * num(r?.currentPrice)
}

/* ---------- Brazilian stocks ---------- */
const brAllRows = computed<AssetLedgerResponse[]>(() =>
  Array.isArray(portfolio.value?.brazilianStockSummaries)
    ? portfolio.value!.brazilianStockSummaries.filter(r => num(r?.quantity) > 0)
    : []
)

// Filter Brazilian stocks (exclude FIIs)
const brRows = computed<AssetLedgerResponse[]>(() =>
  brAllRows.value.filter(r => (r as any)?.assetType !== 'fii')
)
const brCount  = computed(() => brRows.value.length)
const brTotal  = computed(() => brRows.value.reduce((sum, r) => sum + stockRowCurrentValue(r), 0))
const INVESTED_KEYS = ['totalInvested', 'invested', 'investmentValue', 'totalInvestment', 'investedValue']
const brInvested = computed(() =>
  brRows.value.reduce((sum, r: any) => {
    for (const k of INVESTED_KEYS) {
      const val = num(r?.[k])
      if (val) return sum + val
    }
    return sum + num(r?.quantity) * num(r?.averagePrice)
  }, 0)
)
const brPLPct  = computed(() => (brInvested.value ? ((brTotal.value - brInvested.value) / brInvested.value) * 100 : 0))

/* ---------- Brazilian FIIs ---------- */
const fiiRows = computed<AssetLedgerResponse[]>(() =>
  brAllRows.value.filter(r => (r as any)?.assetType === 'fii')
)
const fiiCount = computed(() => fiiRows.value.length)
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
const fiiPLPct = computed(() => (fiiInvested.value ? ((fiiTotal.value - fiiInvested.value) / fiiInvested.value) * 100 : 0))

/* ---------- Fixed income ---------- */
const fiGroupedCount = computed(() => {
  const codes = new Set<string>()
  for (const r of fiAssets.value ?? []) if (num(r?.quantity) > 0 && r?.bondCode) codes.add(String(r.bondCode))
  return codes.size
})
const fiTotal    = computed(() =>
  (fiAssets.value ?? []).reduce((s, r) => s + (num(r?.quantity) > 0 ? num(r?.currentValue) : 0), 0)
)
const fiInvested = computed(() =>
  (fiAssets.value ?? []).reduce((s, r) => s + (num(r?.quantity) > 0 ? num((r as any)?.totalInvested) : 0), 0)
)
const fiPLPct    = computed(() => (fiInvested.value ? ((fiTotal.value - fiInvested.value) / fiInvested.value) * 100 : 0))

/* ---------- American stocks ---------- */
const usAllRows = computed<AssetLedgerResponse[]>(() =>
  Array.isArray(portfolio.value?.americanStockSummaries)
    ? (portfolio.value!.americanStockSummaries as any[]).filter(r => num((r as any)?.quantity) > 0) as AssetLedgerResponse[]
    : []
)

// Filter American stocks (exclude REITs)
const usRows = computed<AssetLedgerResponse[]>(() =>
  usAllRows.value.filter(r => (r as any)?.assetType !== 'reit')
)
const usCount = computed(() => usRows.value.length)

/* USD view (for display) */
const usTotalUSD = computed(() =>
  usRows.value.reduce((sum, r) => sum + stockRowCurrentValueUSD(r), 0)
)

const usInvestedUSD = computed(() =>
  usRows.value.reduce((sum, r: any) => sum + num(r?.totalInvested), 0)
)
const usPLPctUSD = computed(() =>
  usInvestedUSD.value ? ((usTotalUSD.value - usInvestedUSD.value) / usInvestedUSD.value) * 100 : 0
)

/* Invested in BRL uses average FX (cost basis) */
const usInvestedBRL = computed(() =>
  usRows.value.reduce((sum, r: any) => {
    const investedUSD = num(r?.totalInvested)
    const fxAvg = num(r?.averageExchangeRate)   // purchase-time FX
    return sum + (fxAvg > 0 ? investedUSD * fxAvg : 0)
  }, 0)
)

/* Current in BRL uses today’s PTAX when available, else row FX fallbacks */
const usTotalBRL = computed(() =>
  usRows.value.reduce((sum, r: any) => {
    const rowUSD = stockRowCurrentValueUSD(r)
    const fxToday = num(usdBrlToday.value, 0)
    const fxRow = num(r?.currentExchangeRate) || num(r?.averageExchangeRate)
    const fx = fxToday > 0 ? fxToday : fxRow
    return sum + (fx > 0 ? rowUSD * fx : 0)
  }, 0)
)

/* P/L for US in BRL so it aligns with the global KPIs */
const usPLPctBRL = computed(() =>
  usInvestedBRL.value ? ((usTotalBRL.value - usInvestedBRL.value) / usInvestedBRL.value) * 100 : 0
)

/* ---------- American REITs ---------- */
const reitRows = computed<AssetLedgerResponse[]>(() =>
  usAllRows.value.filter(r => (r as any)?.assetType === 'reit')
)
const reitCount = computed(() => reitRows.value.length)

/* USD view (for display) */
const reitTotalUSD = computed(() =>
  reitRows.value.reduce((sum, r) => sum + stockRowCurrentValueUSD(r), 0)
)

const reitInvestedUSD = computed(() =>
  reitRows.value.reduce((sum, r: any) => sum + num(r?.totalInvested), 0)
)
const reitPLPctUSD = computed(() =>
  reitInvestedUSD.value ? ((reitTotalUSD.value - reitInvestedUSD.value) / reitInvestedUSD.value) * 100 : 0
)

/* Invested in BRL uses average FX (cost basis) */
const reitInvestedBRL = computed(() =>
  reitRows.value.reduce((sum, r: any) => {
    const investedUSD = num(r?.totalInvested)
    const fxAvg = num(r?.averageExchangeRate)   // purchase-time FX
    return sum + (fxAvg > 0 ? investedUSD * fxAvg : 0)
  }, 0)
)

/* Current in BRL uses today's PTAX when available, else row FX fallbacks */
const reitTotalBRL = computed(() =>
  reitRows.value.reduce((sum, r: any) => {
    const rowUSD = stockRowCurrentValueUSD(r)
    const fxToday = num(usdBrlToday.value, 0)
    const fxRow = num(r?.currentExchangeRate) || num(r?.averageExchangeRate)
    const fx = fxToday > 0 ? fxToday : fxRow
    return sum + (fx > 0 ? rowUSD * fx : 0)
  }, 0)
)

/* P/L for REITs in BRL so it aligns with the global KPIs */
const reitPLPctBRL = computed(() =>
  reitInvestedBRL.value ? ((reitTotalBRL.value - reitInvestedBRL.value) / reitInvestedBRL.value) * 100 : 0
)

/* ---------- Crypto (isolated; totals only — not yet in allocation/KPIs) ---------- */
const cryptoRows = computed<AssetLedgerResponse[]>(() =>
  Array.isArray(cryptoAssets.value)
    ? cryptoAssets.value.filter(r => num((r as any)?.quantity) > 0)
    : []
)
const cryptoCount = computed(() => cryptoRows.value.length)

/* USD view (Investidor10 prices are USD) */
const cryptoTotalUSD = computed(() =>
  cryptoRows.value.reduce((sum, r) => sum + stockRowCurrentValueUSD(r), 0)
)

/* Invested in BRL uses average FX (cost basis) */
const cryptoInvestedBRL = computed(() =>
  cryptoRows.value.reduce((sum, r: any) => {
    const investedUSD = num(r?.totalInvested)
    const fxAvg = num(r?.averageExchangeRate)
    return sum + (fxAvg > 0 ? investedUSD * fxAvg : 0)
  }, 0)
)

/* Current in BRL uses today's PTAX when available, else row FX fallbacks */
const cryptoTotalBRL = computed(() =>
  cryptoRows.value.reduce((sum, r: any) => {
    const rowUSD = stockRowCurrentValueUSD(r)
    const fxToday = num(usdBrlToday.value, 0)
    const fxRow = num(r?.currentExchangeRate) || num(r?.averageExchangeRate)
    const fx = fxToday > 0 ? fxToday : fxRow
    return sum + (fx > 0 ? rowUSD * fx : 0)
  }, 0)
)
const cryptoPLPctBRL = computed(() =>
  cryptoInvestedBRL.value ? ((cryptoTotalBRL.value - cryptoInvestedBRL.value) / cryptoInvestedBRL.value) * 100 : 0
)

/* ---------- Allocation (BRL-denominated) ---------- */
const allocTotalBRL = computed(() => brTotal.value + fiiTotal.value + fiTotal.value + usTotalBRL.value + reitTotalBRL.value + cryptoTotalBRL.value)
const brAllocPct = computed(() => (allocTotalBRL.value ? (brTotal.value / allocTotalBRL.value) * 100 : 0))
const fiiAllocPct = computed(() => (allocTotalBRL.value ? (fiiTotal.value / allocTotalBRL.value) * 100 : 0))
const fiAllocPct = computed(() => (allocTotalBRL.value ? (fiTotal.value / allocTotalBRL.value) * 100 : 0))
const usAllocPct = computed(() => (allocTotalBRL.value ? (usTotalBRL.value / allocTotalBRL.value) * 100 : 0))
const reitAllocPct = computed(() => (allocTotalBRL.value ? (reitTotalBRL.value / allocTotalBRL.value) * 100 : 0))
const cryptoAllocPct = computed(() => (allocTotalBRL.value ? (cryptoTotalBRL.value / allocTotalBRL.value) * 100 : 0))

/* Ideal allocation */
const idealBrazil   = computed(() => ideal.ideal.value?.brazil ?? null)
const idealFii      = computed(() => ideal.ideal.value?.fii ?? null)
const idealFixed    = computed(() => ideal.ideal.value?.fixed ?? null)
const idealAmerican = computed(() => ideal.ideal.value?.american ?? null)
const idealReit     = computed(() => ideal.ideal.value?.reit ?? null)
const idealCrypto   = computed(() => ideal.ideal.value?.crypto ?? null)

/* ---------- KPIs ---------- */
const clientInvestedBRL = computed(() => brInvested.value + fiiInvested.value + fiInvested.value + usInvestedBRL.value + reitInvestedBRL.value + cryptoInvestedBRL.value)
const clientCurrentBRL  = computed(() => brTotal.value + fiiTotal.value + fiTotal.value + usTotalBRL.value + reitTotalBRL.value + cryptoTotalBRL.value)

const totalInvested = computed(() => clientInvestedBRL.value)
const currentValue  = computed(() => clientCurrentBRL.value)

const totalPnL      = computed(() => currentValue.value - totalInvested.value)
const totalVarPct   = computed(() => (totalInvested.value ? (totalPnL.value / totalInvested.value) * 100 : 0))
const profitabilityPct = computed(() => num(portfolio.value?.totalWeightedProfitability))

/* ---------- Dividends ---------- */
// Calculate dividends per asset type:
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
const totalDividendsBRL = computed(() =>
  brDividends.value + fiiDividends.value + fiDividends.value + usDividendsBRL.value + reitDividendsBRL.value
)

/* ---------- 🆕 FX KPI inputs for <portfolio-kpis> ---------- */
/** Average entry FX (VWAP) across USD positions */
const avgUsdBrlVWAP = computed(() => {
  const usd = usInvestedUSD.value
  return usd > 0 ? usInvestedBRL.value / usd : 0
})
/** Current PTAX (or null) */
const currentUsdBrl = computed(() => usdBrlToday.value ?? undefined)
/** BRL value currently exposed to USD */
const usdExposureBrl = computed(() => usTotalBRL.value + reitTotalBRL.value + cryptoTotalBRL.value)

/* ---------- Enhanced KPI inputs ---------- */

/** Earliest investment date across all assets - from backend (accurate calculation from all ledger entries) */
const firstInvestmentDate = computed(() => {
  // Use backend-calculated firstInvestmentDate (considers all individual transactions, not summaries)
  const backendDate = portfolio.value?.firstInvestmentDate
  if (backendDate) {
    const d = new Date(backendDate)
    if (!isNaN(d.getTime())) return d
  }
  return undefined
})

/** Total unique assets count */
const totalAssetsCount = computed(() => {
  return brCount.value + fiiCount.value + usCount.value + reitCount.value + fiGroupedCount.value + cryptoCount.value
})

/** Best performing asset (highest P/L %) */
const bestPerformer = computed(() => {
  let best: { ticker: string; plPct: number } | null = null

  // Check Brazilian stocks
  for (const r of brRows.value) {
    const invested = num((r as any)?.totalInvested) || num(r?.quantity) * num(r?.averagePrice)
    const current = stockRowCurrentValue(r)
    if (invested > 0) {
      const plPct = ((current - invested) / invested) * 100
      if (!best || plPct > best.plPct) {
        best = { ticker: r?.ticker || '', plPct }
      }
    }
  }

  // Check FIIs
  for (const r of fiiRows.value) {
    const invested = num((r as any)?.totalInvested) || num(r?.quantity) * num(r?.averagePrice)
    const current = stockRowCurrentValue(r)
    if (invested > 0) {
      const plPct = ((current - invested) / invested) * 100
      if (!best || plPct > best.plPct) {
        best = { ticker: r?.ticker || '', plPct }
      }
    }
  }

  // Check US stocks
  for (const r of usRows.value) {
    const invested = num((r as any)?.totalInvested)
    const current = stockRowCurrentValueUSD(r)
    if (invested > 0) {
      const plPct = ((current - invested) / invested) * 100
      if (!best || plPct > best.plPct) {
        best = { ticker: r?.ticker || '', plPct }
      }
    }
  }

  // Check REITs
  for (const r of reitRows.value) {
    const invested = num((r as any)?.totalInvested)
    const current = stockRowCurrentValueUSD(r)
    if (invested > 0) {
      const plPct = ((current - invested) / invested) * 100
      if (!best || plPct > best.plPct) {
        best = { ticker: r?.ticker || '', plPct }
      }
    }
  }

  return best ? `${best.ticker} +${best.plPct.toFixed(1)}%` : undefined
})

/**
 * Load actual benchmark returns (CDI and IBOV) from the API.
 * Uses firstInvestmentDate as the start date and today as the end date.
 */
async function loadBenchmarkReturns() {
  if (!firstInvestmentDate.value) {
    benchmarkData.value = null
    return
  }

  benchmarkLoading.value = true
  try {
    const fromDate = firstInvestmentDate.value
    const toDate = new Date()

    // Only fetch if period is at least 1 day
    if (toDate.getTime() - fromDate.getTime() < 24 * 60 * 60 * 1000) {
      benchmarkData.value = null
      return
    }

    benchmarkData.value = await BenchmarkService.getBenchmarkReturns(fromDate, toDate)
    console.log('[Dashboard] Benchmark data loaded:', benchmarkData.value)
  } catch (e) {
    console.error('[Dashboard] Failed to load benchmark returns:', e)
    benchmarkData.value = null
  } finally {
    benchmarkLoading.value = false
  }
}

/** CDI accumulated return for the investment period (actual data from BCB API) */
const cdiPeriodPct = computed(() => {
  // Use actual data if available
  if (benchmarkData.value?.cdiReturnPct !== null && benchmarkData.value?.cdiReturnPct !== undefined) {
    return benchmarkData.value.cdiReturnPct
  }

  // Fallback to estimate if API data not available
  if (!firstInvestmentDate.value) return null
  const months = (new Date().getTime() - firstInvestmentDate.value.getTime()) / (1000 * 60 * 60 * 24 * 30)
  if (months <= 0) return null
  // CDI ~12% annual = ~0.95% monthly (compound)
  const monthlyRate = 0.0095
  return (Math.pow(1 + monthlyRate, months) - 1) * 100
})

/** IBOV accumulated return for the investment period (actual data from BRAPI) */
const ibovPeriodPct = computed(() => {
  // Use actual data if available
  if (benchmarkData.value?.ibovReturnPct !== null && benchmarkData.value?.ibovReturnPct !== undefined) {
    return benchmarkData.value.ibovReturnPct
  }

  // Fallback to estimate if API data not available
  if (!firstInvestmentDate.value) return null
  const months = (new Date().getTime() - firstInvestmentDate.value.getTime()) / (1000 * 60 * 60 * 24 * 30)
  if (months <= 0) return null
  // IBOV ~15% annual average = ~1.17% monthly (compound)
  const monthlyRate = 0.0117
  return (Math.pow(1 + monthlyRate, months) - 1) * 100
})
</script>

<template>
  <div class="space-y-6">
    <!-- Portfolio selector -->
    <FinancePortfolioSelector class="w-full" @change="onPortfolioChange" />

    <!-- Load states -->
    <div v-if="!pf.ready" class="flex items-center gap-2">
      <FinanceProgressSpinner size="small" :centered="false" />
      <span class="text-muted-color">{{ t('dashboard.loading-portfolios') }}</span>
    </div>
    <div v-else-if="!pf.selectedId" class="text-muted-color">{{ t('dashboard.select-portfolio') }}</div>

    <!-- KPIs (FX-aware) - show spinner until ALL data is loaded since KPIs need totals -->
    <div v-if="pf.selectedId">
      <div v-if="stocksLoading || fiLoading" class="card p-4">
        <FinanceProgressSpinner size="medium" :label="t('dashboard.loading-kpis')" />
      </div>
      <portfolio-kpis
        v-else
        :total-value="currentValue"
        :invested-value="totalInvested"
        :total-p-l="totalPnL"
        :total-var-pct="totalVarPct"
        :profitability-pct="profitabilityPct"
        :dividends-value="totalDividendsBRL"
        :avg-usd-brl="avgUsdBrlVWAP || undefined"
        :current-usd-brl="currentUsdBrl"
        :usd-exposure-brl="usdExposureBrl"
        :first-investment-date="firstInvestmentDate"
        :total-assets="totalAssetsCount"
        :best-performer="bestPerformer"
        :cdi-period-pct="cdiPeriodPct"
        :ibov-period-pct="ibovPeriodPct"
      />
    </div>

    <!-- Global expand/collapse -->
    <div class="flex justify-end gap-3 mt-4" v-if="pf.selectedId && !loading">
      <FinanceIconButton icon="pi pi-plus" :aria-label="t('dashboard.expand-all')" class="text-xl" v-tooltip.bottom="t('dashboard.expand-all')" @click="expandAll" />
      <FinanceIconButton icon="pi pi-minus" :aria-label="t('dashboard.collapse-all')" class="text-xl" v-tooltip.bottom="t('dashboard.collapse-all')" @click="collapseAll" />
    </div>

    <!-- Tables (accordion) with "Alloc current / ideal" - each accordion shows as its data is available -->
    <div v-if="pf.selectedId">
      <!-- Brazilian Stocks accordion -->
      <div v-if="stocksLoading" class="card p-4 mb-2">
        <FinanceProgressSpinner size="small" :label="t('dashboard.loading-brazilian-stocks')" />
      </div>
      <FinanceAccordion
        v-else
        :key="`br-${accKey}`"
        :title="t('dashboard.brazilian-stocks')"
        :badge="brCount"
        :rightText="`${t('dashboard.total')} ${brl(brTotal)} • P/L ${brPLPct.toFixed(2)}% • ${t('dashboard.alloc')} ${fmtAlloc(brAllocPct, idealBrazil)}`"
        :defaultOpen="allOpen"
      >
        <BrazilianStocksTable :portfolioId="portfolioIdStr" :data="brRows" @refresh="refreshPortfolio" />
      </FinanceAccordion>

      <!-- FIIs accordion -->
      <div v-if="stocksLoading" class="card p-4 mb-2">
        <FinanceProgressSpinner size="small" :label="t('dashboard.loading-fiis')" />
      </div>
      <FinanceAccordion
        v-else
        :key="`fii-${accKey}`"
        :title="t('dashboard.brazilian-fiis')"
        :badge="fiiCount"
        :rightText="`${t('dashboard.total')} ${brl(fiiTotal)} • P/L ${fiiPLPct.toFixed(2)}% • ${t('dashboard.alloc')} ${fmtAlloc(fiiAllocPct, idealFii)}`"
        :defaultOpen="allOpen"
      >
        <BrazilianStocksTable :portfolioId="portfolioIdStr" :data="fiiRows" @refresh="refreshPortfolio" />
      </FinanceAccordion>

      <!-- Fixed Income accordion -->
      <div v-if="fiLoading" class="card p-4 mb-2">
        <FinanceProgressSpinner size="small" :label="t('dashboard.loading-fixed-income')" />
      </div>
      <FinanceAccordion
        v-else
        :key="`fi-${accKey}`"
        :title="t('dashboard.fixed-income')"
        :badge="fiGroupedCount"
        :rightText="`${t('dashboard.total')} ${brl(fiTotal)} • P/L ${fiPLPct.toFixed(2)}% • ${t('dashboard.alloc')} ${fmtAlloc(fiAllocPct, idealFixed)}`"
        :defaultOpen="allOpen"
      >
        <div class="mt-2">
          <FixedIncomeTable :data="fiAssets ?? []" :portfolioId="portfolioIdStr" @refresh="refreshPortfolio" />
        </div>
      </FinanceAccordion>

      <!-- American Stocks accordion -->
      <div v-if="stocksLoading" class="card p-4 mb-2">
        <FinanceProgressSpinner size="small" :label="t('dashboard.loading-american-stocks')" />
      </div>
      <FinanceAccordion
        v-else
        :key="`us-${accKey}`"
        :title="t('dashboard.american-stocks')"
        :badge="usCount"
        :rightText="`${t('dashboard.total')} ${usd(usTotalUSD)} • ≈ ${brl(usTotalBRL)} • P/L ${usPLPctBRL.toFixed(2)}% • ${t('dashboard.alloc')} ${fmtAlloc(usAllocPct, idealAmerican)}`"
        :defaultOpen="allOpen"
      >
        <div class="mt-2">
          <AmericanStocksTable :portfolioId="portfolioIdStr || undefined" :data="usRows" @refresh="refreshPortfolio" />
        </div>
      </FinanceAccordion>

      <!-- REITs accordion -->
      <div v-if="stocksLoading" class="card p-4 mb-2">
        <FinanceProgressSpinner size="small" :label="t('dashboard.loading-reits')" />
      </div>
      <FinanceAccordion
        v-else
        :key="`reit-${accKey}`"
        :title="t('dashboard.american-reits')"
        :badge="reitCount"
        :rightText="`${t('dashboard.total')} ${usd(reitTotalUSD)} • ≈ ${brl(reitTotalBRL)} • P/L ${reitPLPctBRL.toFixed(2)}% • ${t('dashboard.alloc')} ${fmtAlloc(reitAllocPct, idealReit)}`"
        :defaultOpen="allOpen"
      >
        <div class="mt-2">
          <AmericanStocksTable :portfolioId="portfolioIdStr || undefined" :data="reitRows" @refresh="refreshPortfolio" />
        </div>
      </FinanceAccordion>

      <!-- Crypto accordion -->
      <div v-if="cryptoLoading" class="card p-4 mb-2">
        <FinanceProgressSpinner size="small" :label="t('dashboard.loading-crypto')" />
      </div>
      <FinanceAccordion
        v-else
        :key="`crypto-${accKey}`"
        :title="t('dashboard.crypto')"
        :badge="cryptoCount"
        :rightText="`${t('dashboard.total')} ${usd(cryptoTotalUSD)} • ≈ ${brl(cryptoTotalBRL)} • P/L ${cryptoPLPctBRL.toFixed(2)}% • ${t('dashboard.alloc')} ${fmtAlloc(cryptoAllocPct, idealCrypto)}`"
        :defaultOpen="allOpen"
      >
        <div class="mt-2">
          <CryptoTable :portfolioId="portfolioIdStr || undefined" :data="cryptoRows" @refresh="refreshPortfolio" />
        </div>
      </FinanceAccordion>
    </div>
  </div>
</template>
