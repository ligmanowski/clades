// src/composables/UsePortfolioKpis.ts
// Shared composable that provides KPI calculations matching Dashboard and EarningsReport
// This ensures Goals view displays the exact same numbers as those views

import { ref, computed, type Ref, type ComputedRef } from 'vue'
import { PortfolioService, type PortfolioResponse, type AssetLedgerResponse } from '@/services/PortfolioService'
import { FixedIncomeService, type FixedIncomeAsset } from '@/services/FixedIncomeService'
import { EarningsService, type EarningEntry } from '@/services/EarningsService'
import { ExchangeRateService } from '@/services/ExchangeRateService'
import UserService from '@/services/UserService'

/* ---------- Helper ---------- */
const num = (v: unknown, d = 0): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : d
}

/* ---------- Types ---------- */
export interface PortfolioKpis {
  // Loading states
  loading: Ref<boolean>

  // Core KPIs (matching Dashboard)
  invested: ComputedRef<number>           // Total invested (cost basis) in BRL
  currentValue: ComputedRef<number>       // Current portfolio value in BRL
  variation: ComputedRef<number>          // P/L % = (current - invested) / invested * 100
  earnings: ComputedRef<number>           // Total earnings = variation + dividends
  totalDividends: ComputedRef<number>     // All-time dividends in BRL

  // FX KPIs
  avgUsdBrl: ComputedRef<number>          // Average entry FX rate (VWAP)
  currentUsdBrl: ComputedRef<number>      // Today's FX rate
  fxDeltaPct: ComputedRef<number>         // FX % change vs average

  // Dividend KPIs (matching EarningsReport)
  monthlyDividendsAvg: ComputedRef<number>    // Last 12 months / 12
  last12MonthsDividends: ComputedRef<number>  // Sum of last 12 months
  avgYield: ComputedRef<number>               // Last 12m / current value * 100
  avgYieldOnCost: ComputedRef<number>         // Last 12m / invested * 100
  portfolioCagr: ComputedRef<number>     // Annualized portfolio variation (CAGR %)

  // Investment pace
  monthsInvesting: ComputedRef<number>         // Months since first investment
  avgMonthlyInvestment: ComputedRef<number>    // Total invested / months investing

  // Actions
  load: (portfolioId: string) => Promise<void>
  reset: () => void
}

export function UsePortfolioKpis(): PortfolioKpis {
  /* ---------- State ---------- */
  const loading = ref(false)
  const portfolio = ref<PortfolioResponse | null>(null)
  const fiAssets = ref<FixedIncomeAsset[]>([])
  const earnings = ref<EarningEntry[]>([])
  const usdBrlToday = ref<number>(5.0)

  /* ---------- Row value helpers (same as Dashboard) ---------- */
  function stockRowCurrentValue(s: AssetLedgerResponse): number {
    const backend = num((s as any)?.totalCurrentValue)
    if (backend !== 0) return backend
    return num(s?.quantity) * num(s?.currentPrice)
  }

  function stockRowCurrentValueUSD(r: AssetLedgerResponse): number {
    const backendUSD = num((r as any)?.totalCurrentValue)
    return backendUSD !== 0 ? backendUSD : num(r?.quantity) * num(r?.currentPrice)
  }

  const INVESTED_KEYS = ['totalInvested', 'invested', 'investmentValue', 'totalInvestment', 'investedValue']

  /* ---------- Brazilian stocks ---------- */
  const brAllRows = computed<AssetLedgerResponse[]>(() =>
    Array.isArray(portfolio.value?.brazilianStockSummaries)
      ? portfolio.value!.brazilianStockSummaries.filter(r => num(r?.quantity) > 0)
      : []
  )

  const brRows = computed(() => brAllRows.value.filter(r => (r as any)?.assetType !== 'fii'))
  const fiiRows = computed(() => brAllRows.value.filter(r => (r as any)?.assetType === 'fii'))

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
  const brDividends = computed(() => brRows.value.reduce((sum, r) => sum + num((r as any)?.dividendEarnings), 0))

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
  const fiiDividends = computed(() => fiiRows.value.reduce((sum, r) => sum + num((r as any)?.dividendEarnings), 0))

  /* ---------- Fixed income ---------- */
  const fiTotal = computed(() =>
    fiAssets.value.reduce((s, r) => s + (num(r?.quantity) > 0 ? num(r?.currentValue) : 0), 0)
  )
  const fiInvested = computed(() =>
    fiAssets.value.reduce((s, r) => s + (num(r?.quantity) > 0 ? num((r as any)?.totalInvested) : 0), 0)
  )
  const fiDividends = computed(() =>
    fiAssets.value.reduce((s, r) => s + (num(r?.quantity) > 0 ? num((r as any)?.dividendEarnings) : 0), 0)
  )

  /* ---------- American stocks ---------- */
  const usAllRows = computed<AssetLedgerResponse[]>(() =>
    Array.isArray(portfolio.value?.americanStockSummaries)
      ? (portfolio.value!.americanStockSummaries as any[]).filter(r => num((r as any)?.quantity) > 0) as AssetLedgerResponse[]
      : []
  )

  const usRows = computed(() => usAllRows.value.filter(r => (r as any)?.assetType !== 'reit'))
  const reitRows = computed(() => usAllRows.value.filter(r => (r as any)?.assetType === 'reit'))

  // US Stocks - USD values
  const usInvestedUSD = computed(() => usRows.value.reduce((sum, r: any) => sum + num(r?.totalInvested), 0))
  const usTotalUSD = computed(() => usRows.value.reduce((sum, r) => sum + stockRowCurrentValueUSD(r), 0))
  const usDividendsUSD = computed(() => usRows.value.reduce((sum, r) => sum + num((r as any)?.dividendEarnings), 0))

  // US Stocks - BRL conversion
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
  const usDividendsBRL = computed(() => {
    const fxRate = num(usdBrlToday.value, 0)
    return fxRate > 0 ? usDividendsUSD.value * fxRate : usDividendsUSD.value
  })

  // REITs - USD values
  const reitInvestedUSD = computed(() => reitRows.value.reduce((sum, r: any) => sum + num(r?.totalInvested), 0))
  const reitTotalUSD = computed(() => reitRows.value.reduce((sum, r) => sum + stockRowCurrentValueUSD(r), 0))
  const reitDividendsUSD = computed(() => reitRows.value.reduce((sum, r) => sum + num((r as any)?.dividendEarnings), 0))

  // REITs - BRL conversion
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
  const reitDividendsBRL = computed(() => {
    const fxRate = num(usdBrlToday.value, 0)
    return fxRate > 0 ? reitDividendsUSD.value * fxRate : reitDividendsUSD.value
  })

  /* ---------- Core KPIs (matching Dashboard) ---------- */
  const invested = computed(() =>
    brInvested.value + fiiInvested.value + fiInvested.value + usInvestedBRL.value + reitInvestedBRL.value
  )

  const currentValue = computed(() =>
    brTotal.value + fiiTotal.value + fiTotal.value + usTotalBRL.value + reitTotalBRL.value
  )

  const variation = computed(() =>
    invested.value > 0 ? ((currentValue.value - invested.value) / invested.value) * 100 : 0
  )

  const totalDividends = computed(() =>
    brDividends.value + fiiDividends.value + fiDividends.value + usDividendsBRL.value + reitDividendsBRL.value
  )

  // Earnings = capital gains + dividends (same as Dashboard "Ganhos")
  const totalEarnings = computed(() => {
    const capitalGains = currentValue.value - invested.value
    return capitalGains + totalDividends.value
  })

  /* ---------- FX KPIs ---------- */
  const avgUsdBrl = computed(() => {
    const usd = usInvestedUSD.value + reitInvestedUSD.value
    const brl = usInvestedBRL.value + reitInvestedBRL.value
    return usd > 0 ? brl / usd : 0
  })

  const currentUsdBrl = computed(() => usdBrlToday.value)

  const fxDeltaPct = computed(() => {
    if (avgUsdBrl.value <= 0 || currentUsdBrl.value <= 0) return 0
    return ((currentUsdBrl.value / avgUsdBrl.value) - 1) * 100
  })

  /* ---------- Dividend KPIs (matching EarningsReport) ---------- */
  // FI monthly average returns (annualized per-asset using monthsHeld)
  const fiMonthlyAvg = computed(() => {
    const now = new Date()
    return fiAssets.value
      .filter(a => num(a.quantity) > 0 && num((a as any).dividendEarnings) > 0)
      .reduce((sum, a) => {
        const purchase = new Date(a.purchaseDate)
        const mh = Math.max(1,
          (now.getFullYear() - purchase.getFullYear()) * 12 + (now.getMonth() - purchase.getMonth())
        )
        return sum + num((a as any).dividendEarnings) / mh
      }, 0)
  })

  const last12MonthsDividends = computed(() => {
    const now = new Date()
    const twelveMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 11, 1)

    const stockDivs = earnings.value
      .filter(e => new Date(e.eventDate) >= twelveMonthsAgo)
      .reduce((sum, e) => {
        const val = e.currency === 'USD' ? e.netValue * usdBrlToday.value : e.netValue
        return sum + val
      }, 0)

    // Include FI estimated annual returns (fiMonthlyAvg * 12)
    return stockDivs + fiMonthlyAvg.value * 12
  })

  const monthlyDividendsAvg = computed(() => last12MonthsDividends.value / 12)

  const avgYield = computed(() =>
    currentValue.value > 0 ? (last12MonthsDividends.value / currentValue.value) * 100 : 0
  )

  const avgYieldOnCost = computed(() =>
    invested.value > 0 ? (last12MonthsDividends.value / invested.value) * 100 : 0
  )

  /** Annualized portfolio variation (CAGR) — proxy for portfolio income growth */
  const portfolioCagr = computed(() => {
    if (variation.value <= 0 || monthsInvesting.value <= 0) return 0
    const years = monthsInvesting.value / 12
    if (years > 1) {
      return (Math.pow(1 + variation.value / 100, 1 / years) - 1) * 100
    }
    return variation.value
  })

  /* ---------- Investment pace ---------- */
  const firstInvestmentDate = computed(() => {
    const d = (portfolio.value as any)?.firstInvestmentDate
    if (d) {
      const dt = new Date(d)
      if (!isNaN(dt.getTime())) return dt
    }
    return null
  })

  const monthsInvesting = computed(() => {
    if (!firstInvestmentDate.value) return 0
    const now = new Date()
    return Math.max(1,
      (now.getFullYear() - firstInvestmentDate.value.getFullYear()) * 12 +
      (now.getMonth() - firstInvestmentDate.value.getMonth())
    )
  })

  const avgMonthlyInvestment = computed(() => {
    if (monthsInvesting.value <= 0 || invested.value <= 0) return 0
    return invested.value / monthsInvesting.value
  })

  /* ---------- Actions ---------- */
  async function load(portfolioId: string) {
    loading.value = true
    try {
      // Load FX rate first
      try {
        usdBrlToday.value = await ExchangeRateService.usdToBrlOn(new Date()) || 5.0
      } catch {
        usdBrlToday.value = 5.0
      }

      // Load all data in parallel
      const [portfolioData, fiData, earningsData] = await Promise.all([
        PortfolioService.getAssets(UserService.ownerId, portfolioId),
        FixedIncomeService.list(portfolioId),
        EarningsService.getEarningsDetailed(portfolioId).catch(() => ({ earnings: [], totalValueBRL: 0, totalValueUSD: 0, totalCount: 0 }))
      ])

      portfolio.value = portfolioData
      fiAssets.value = fiData
      earnings.value = earningsData.earnings
    } catch (e) {
      console.error('[UsePortfolioKpis] load error:', e)
      portfolio.value = null
      fiAssets.value = []
      earnings.value = []
    } finally {
      loading.value = false
    }
  }

  function reset() {
    portfolio.value = null
    fiAssets.value = []
    earnings.value = []
  }

  return {
    loading,
    invested,
    currentValue,
    variation,
    earnings: totalEarnings,
    totalDividends,
    avgUsdBrl,
    currentUsdBrl,
    fxDeltaPct,
    monthlyDividendsAvg,
    last12MonthsDividends,
    avgYield,
    avgYieldOnCost,
    portfolioCagr,
    monthsInvesting,
    avgMonthlyInvestment,
    load,
    reset
  }
}
