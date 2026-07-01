// src/composables/UseIdealAllocation.ts
import { ref } from 'vue'
import { AllocationService, type MacroAllocation, type AllocationResponse } from '@/services/AllocationService'

/**
 * Convert a backend fraction (0..1) to an integer percent (0..100).
 * Accepts undefined/null and returns 0 for those.
 */
const toPct = (f: number | null | undefined) => Math.round((Number(f) || 0) * 100)

/** Shape returned by this composable */
export interface IdealBuckets {
  /** Brazilian Stocks = HomeStocks only (percent 0..100) */
  brazil: number
  /** Brazilian FIIs (percent 0..100) */
  fii: number
  /** Fixed Income = FixedIncome (percent 0..100) */
  fixed: number
  /** American Stocks = InternationalStocks only (percent 0..100) */
  american: number
  /** American REITs (percent 0..100) */
  reit: number
  /** Cryptocurrencies (percent 0..100) */
  crypto: number
}

export function UseIdealAllocation() {
  const ideal = ref<IdealBuckets | null>(null)
  const raw = ref<MacroAllocation | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function load(portfolioId: string) {
    if (!portfolioId) {
      ideal.value = null
      raw.value = null
      return
    }

    loading.value = true
    error.value = null
    try {
      const res: AllocationResponse | null = await AllocationService.getAllocation(portfolioId)

      // Normalize to a typed object with zeros when missing
      const m: MacroAllocation = {
        portfolioId,
        alternativeAssetsAllocation: res?.macroAllocation?.alternativeAssetsAllocation ?? 0,
        cashAllocation: res?.macroAllocation?.cashAllocation ?? 0,
        cryptoAllocation: res?.macroAllocation?.cryptoAllocation ?? 0,
        directRealEstateAllocation: res?.macroAllocation?.directRealEstateAllocation ?? 0,
        fiiAllocation: res?.macroAllocation?.fiiAllocation ?? 0,
        fixedIncomeAllocation: res?.macroAllocation?.fixedIncomeAllocation ?? 0,
        homeETFAllocation: res?.macroAllocation?.homeETFAllocation ?? 0,
        homeStocksAllocation: res?.macroAllocation?.homeStocksAllocation ?? 0,
        internationalETFAllocation: res?.macroAllocation?.internationalETFAllocation ?? 0,
        internationalStocksAllocation: res?.macroAllocation?.internationalStocksAllocation ?? 0,
        reitAllocation: res?.macroAllocation?.reitAllocation ?? 0,
        privateEquityAllocation: res?.macroAllocation?.privateEquityAllocation ?? 0,
        includesInternationalExposure: !!res?.macroAllocation?.includesInternationalExposure,
        followsESGPrinciples: !!res?.macroAllocation?.followsESGPrinciples,
        notes: res?.macroAllocation?.notes ?? 'Buy and hold macro allocation',
      }

      raw.value = m

      ideal.value = {
        // Brazilian Stocks = HomeStocks only
        brazil: toPct(m.homeStocksAllocation),
        // Brazilian FIIs
        fii: toPct(m.fiiAllocation),
        // Fixed Income = FixedIncome
        fixed: toPct(m.fixedIncomeAllocation),
        // American Stocks = InternationalStocks only
        american: toPct(m.internationalStocksAllocation),
        // American REITs
        reit: toPct(m.reitAllocation),
        // Cryptocurrencies
        crypto: toPct(m.cryptoAllocation),
      }
    } catch (e: any) {
      error.value = e?.message ?? 'Failed to load ideal allocation'
      ideal.value = null
      raw.value = null
    } finally {
      loading.value = false
    }
  }

  return { ideal, raw, loading, error, load }
}
