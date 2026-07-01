import { ref, computed, watch } from 'vue'
import { UsePortfolioSelection } from './UsePortfolioSelection'
import { AllocationService, type MacroAllocation } from '@/services/AllocationService'
import AssetRatioService from '@/services/AssetRatioService'

export type SetupStep = 'portfolio' | 'macro-allocation' | 'asset-allocation' | 'complete'

/**
 * Global portfolio setup status tracker.
 * Tracks whether the user has completed:
 * 1. Created at least one portfolio
 * 2. Set macro allocation for the portfolio
 * 3. Set asset allocation (target ratios) for the portfolio
 */
const loading = ref(false)
const hasPortfolio = ref(false)
const hasMacroAllocation = ref(false)
const hasAssetAllocation = ref(false)
const rebalanceMode = ref<'AssetAllocation' | 'SectorAllocation' | 'MacroOnly' | null>(null)
const lastCheckedPortfolioId = ref<string | null>(null)

let _checkPromise: Promise<void> | null = null

/**
 * Check if macro allocation has meaningful values set
 */
function isMacroAllocationSet(macro: MacroAllocation | undefined | null): boolean {
  if (!macro) return false

  // Check if any allocation percentage is greater than 0
  const allocationFields = [
    macro.fixedIncomeAllocation,
    macro.alternativeAssetsAllocation,
    macro.cashAllocation,
    macro.fiiAllocation,
    macro.reitAllocation,
    macro.homeStocksAllocation,
    macro.internationalStocksAllocation,
    macro.privateEquityAllocation,
    macro.directRealEstateAllocation,
    macro.cryptoAllocation,
    macro.homeETFAllocation,
    macro.internationalETFAllocation,
  ]

  return allocationFields.some(v => Number(v) > 0)
}

async function checkSetupStatus(portfolioId: string | null) {
  // Skip if already checking or same portfolio
  if (_checkPromise && lastCheckedPortfolioId.value === portfolioId) {
    return _checkPromise
  }

  _checkPromise = (async () => {
    loading.value = true
    lastCheckedPortfolioId.value = portfolioId

    try {
      const pf = UsePortfolioSelection()
      await pf.whenReady()

      // Step 1: Check if user has any portfolio
      hasPortfolio.value = pf.portfolios.value.length > 0

      if (!hasPortfolio.value || !portfolioId) {
        hasMacroAllocation.value = false
        hasAssetAllocation.value = false
        return
      }

      // Step 2: Check macro allocation
      const allocation = await AllocationService.getAllocation(portfolioId)
      hasMacroAllocation.value = isMacroAllocationSet(allocation?.macroAllocation)
      rebalanceMode.value = allocation?.macroAllocation?.rebalanceMode ?? null

      if (!hasMacroAllocation.value) {
        hasAssetAllocation.value = false
        return
      }

      // Step 3: Check asset allocation (target ratios)
      // Only required when rebalanceMode is 'AssetAllocation'
      if (rebalanceMode.value === 'MacroOnly' || rebalanceMode.value === 'SectorAllocation') {
        // Asset allocation not required for these modes
        hasAssetAllocation.value = true
        return
      }

      const ratios = await AssetRatioService.queryAssetTargetRatios(portfolioId)
      // Consider asset allocation set if there's at least one asset with targetRatio > 0
      hasAssetAllocation.value = ratios.some(r => Number(r.targetRatio) > 0)

    } catch (e) {
      console.error('[UsePortfolioSetupStatus] Error checking setup status:', e)
    } finally {
      loading.value = false
    }
  })()

  return _checkPromise
}

export function UsePortfolioSetupStatus() {
  const pf = UsePortfolioSelection()

  // Watch for portfolio selection changes
  watch(
    () => pf.selectedId.value,
    (newId) => {
      if (newId !== lastCheckedPortfolioId.value) {
        void checkSetupStatus(newId)
      }
    },
    { immediate: true }
  )

  // Also re-check when portfolios list changes
  watch(
    () => pf.portfolios.value.length,
    () => {
      hasPortfolio.value = pf.portfolios.value.length > 0
    }
  )

  /**
   * The current step the user needs to complete
   */
  const currentStep = computed<SetupStep>(() => {
    if (!hasPortfolio.value) return 'portfolio'
    if (!hasMacroAllocation.value) return 'macro-allocation'
    if (!hasAssetAllocation.value) return 'asset-allocation'
    return 'complete'
  })

  /**
   * Check if setup is complete (all steps done)
   */
  const isSetupComplete = computed(() => currentStep.value === 'complete')

  /**
   * Force refresh the setup status
   */
  async function refresh() {
    _checkPromise = null
    await checkSetupStatus(pf.selectedId.value)
  }

  return {
    loading,
    hasPortfolio,
    hasMacroAllocation,
    hasAssetAllocation,
    currentStep,
    isSetupComplete,
    refresh,
  }
}
