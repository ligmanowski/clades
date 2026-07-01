<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast'
import Dialog from 'primevue/dialog'
import Dropdown from 'primevue/dropdown'
import Calendar from 'primevue/calendar'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Button from 'primevue/button'
import Toast from 'primevue/toast'

const { t } = useI18n()
const toast = useToast()

import FinanceButton from '@/components/button/FinanceButton.vue'
import FinanceForm from '@/components/form/FinanceForm.vue'
import FinanceInputNumber from '@/components/input/FinanceInputNumber.vue'
import FinanceLabel from '@/components/label/FinanceLabel.vue'
import AssetSuggestionPerType, { type SuggestionRow } from '@/components/table/AssetSuggestionPerType.vue'
import MacroAllocationTable, { type MacroAllocationRow } from '@/components/table/MacroAllocationTable.vue'
import FinanceToggle from '@/components/toggle/FinanceToggle.vue'
import FinanceSlider from '@/components/slider/FinanceSlider.vue'
import FinanceRatingAssets from '@/components/rating/FinanceRatingAssets.vue'

import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { UseIdealAllocation } from '@/composables/UseIdealAllocation'
import { ExchangeRateService } from '@/services/ExchangeRateService'
import { PortfolioService, type AssetLedgerResponse } from '@/services/PortfolioService'
import { FixedIncomeService, type FixedIncomeAsset } from '@/services/FixedIncomeService'
import AssetRatioService, { type AssetTargetRatio } from '@/services/AssetRatioService'
import { AmericanStockService, type AddAmericanStockLedgerRequest } from '@/services/AmericanStockService'
import UserService from '@/services/UserService'
import { QuoteService } from '@/services/QuoteService'
import { AllocationService } from '@/services/AllocationService'
import { SectorAllocationService, type SectorAllocation, type SectorComposition } from '@/services/SectorAllocationService'
import { MacroOnlyRebalanceService, type AssetTypeData, buildCryptoSuggestions, waterFillByNeed } from '@/services/MacroOnlyRebalanceService'
import { SectorRebalanceService } from '@/services/SectorRebalanceService'
import { CryptoService } from '@/services/CryptoService'
import { useBudgetIntegration } from '@/composables/useBudgetIntegration'

/** Rebalance mode enum - matches backend RebalanceMode */
type RebalanceMode = 'AssetAllocation' | 'SectorAllocation' | 'MacroOnly'

/** Props: toast callback provided by the parent */
const props = defineProps<{
  showToast: (severity: string, summary: string, detail?: string) => void
  readonly?: boolean
}>()

/** Selected portfolio id from shared composable */
const pf = UsePortfolioSelection()
const ideal = UseIdealAllocation()
const { recordAssetPurchase } = useBudgetIntegration()
const { selectedId } = pf

/** Inputs */
const amount = ref<number>(0)                              // Main investment amount (can be positive or negative)
const brAccountBalance = ref<number>(0)                    // Brazilian account balance (BRL)
const usdAccountBalance = ref<number>(0)                   // US dollars account balance (USD)

/** Text buffers — lets users type decimals naturally (select-all on focus, parse on blur) */
const amountText = ref('0.00')
const brBalanceText = ref('0.00')
const usdBalanceText = ref('0.00')
const manualFiTexts = reactive<Record<string, string>>({})

function parseNum(raw: string): number {
  const n = parseFloat(raw.replace(/[^\d.,-]/g, '').replace(',', '.'))
  return isNaN(n) ? 0 : n
}
function selectAll(e: FocusEvent) { (e.target as HTMLInputElement).select() }

function onAmountBlur(e: FocusEvent) {
  const n = parseNum((e.target as HTMLInputElement).value)
  amount.value = n
  amountText.value = n.toFixed(2)
}
function onBrBlur(e: FocusEvent) {
  const n = Math.abs(parseNum((e.target as HTMLInputElement).value))
  brAccountBalance.value = n
  brBalanceText.value = n.toFixed(2)
}
function onUsdBlur(e: FocusEvent) {
  const n = Math.abs(parseNum((e.target as HTMLInputElement).value))
  usdAccountBalance.value = n
  usdBalanceText.value = n.toFixed(2)
}
function onFiPriceBlur(key: string, e: FocusEvent) {
  const n = Math.abs(parseNum((e.target as HTMLInputElement).value))
  manualFiPrices.value[key] = n
  manualFiTexts[key] = n > 0 ? n.toFixed(2) : ''
}

watch(amount, v => { amountText.value = v.toFixed(2) })
watch(brAccountBalance, v => { brBalanceText.value = v.toFixed(2) })
watch(usdAccountBalance, v => { usdBalanceText.value = v.toFixed(2) })

/** Results */
const rebalanceSuggestions = ref<any[]>([])
const macroAllocationData = ref<MacroAllocationRow[]>([])
const isDeposit = ref(true)
const totalAfterEvent = ref(0)
const loading = ref(false)

/** Debug info for SectorAllocation mode */
const sectorDebugSteps = ref<{ step: number; description: string; details: string }[]>([])

/** Save Costs mode - limits assets per category to reduce transaction fees */
const saveCosts = ref(false)
/** Per-type asset limits (shown when saveCosts is ON) */
const limitBrStocks = ref(3)
const limitFii = ref(2)
const limitUsStocks = ref(1)
const limitReit = ref(1)

/** Portfolio data (aligned with Dashboard.vue) */
const portfolio = ref<any | null>(null)
const fiAssets = ref<FixedIncomeAsset[] | null>(null)
const cryptoAssets = ref<AssetLedgerResponse[] | null>(null)
const usdBrlToday = ref<number | null>(null)
const assetTargetRatios = ref<AssetTargetRatio[]>([])

/** Manual per-share price for Fixed Income (bank/app prices vary). Keyed by index (uppercase). */
const useManualFiPrices = ref(false)
const manualFiPrices = ref<Record<string, number>>({})

/** Rebalance mode indicator - determined from allocation settings */
const rebalanceMode = ref<RebalanceMode>('AssetAllocation')

/** Sector allocations for sector-based rebalancing */
const sectorAllocations = ref<SectorAllocation[]>([])

/** Sector compositions (includes ETF sector weights) for ETF-aware rebalancing */
const sectorCompositions = ref<SectorComposition[]>([])

/** Computed display text for rebalance mode */
const rebalanceModeDisplay = computed(() => {
  switch (rebalanceMode.value) {
    case 'AssetAllocation':
      return { label: t('rebalance.mode-asset-allocation'), icon: 'pi-list', color: 'green' }
    case 'SectorAllocation':
      return { label: t('rebalance.mode-sector-allocation'), icon: 'pi-chart-pie', color: 'blue' }
    case 'MacroOnly':
      return { label: t('rebalance.mode-macro-only'), icon: 'pi-directions', color: 'orange' }
    default:
      return { label: t('rebalance.mode-asset-allocation'), icon: 'pi-list', color: 'green' }
  }
})

const num = (v: unknown, d = 0) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : d
}

/** Normalize ratio from backend - if > 1, treat as percentage and divide by 100 */
const normalizeRatio = (v: number): number => {
  const n = Number(v) || 0
  return n > 1 ? n / 100 : n // e.g., 15 → 0.15, 0.15 stays 0.15
}

const stockRowCurrentValue = (s: AssetLedgerResponse): number => {
  const backend = num((s as any)?.totalCurrentValue)
  if (backend !== 0) return backend
  return num(s?.quantity) * num(s?.currentPrice)
}

const stockRowCurrentValueUSD = (r: AssetLedgerResponse | any): number => {
  const backendUSD = num((r as any)?.totalCurrentValue)
  return backendUSD !== 0 ? backendUSD : num(r?.quantity) * num(r?.currentPrice)
}

const brAllRows = computed<AssetLedgerResponse[]>(() =>
  Array.isArray(portfolio.value?.brazilianStockSummaries)
    ? portfolio.value!.brazilianStockSummaries.filter(r => num(r?.quantity) > 0)
    : []
)
const brRows = computed<AssetLedgerResponse[]>(() => brAllRows.value.filter(r => {
  const type = ((r as any)?.assetType || '').toLowerCase()
  return type !== 'fii'
}))
const fiiRows = computed<AssetLedgerResponse[]>(() => brAllRows.value.filter(r => {
  const type = ((r as any)?.assetType || '').toLowerCase()
  return type === 'fii'
}))
const usAllRows = computed<AssetLedgerResponse[]>(() =>
  Array.isArray(portfolio.value?.americanStockSummaries)
    ? (portfolio.value!.americanStockSummaries as any[]).filter(r => num((r as any)?.quantity) > 0) as AssetLedgerResponse[]
    : []
)
const usRows = computed<AssetLedgerResponse[]>(() => usAllRows.value.filter(r => {
  const type = ((r as any)?.assetType || '').toLowerCase()
  return type !== 'reit'
}))
const reitRows = computed<AssetLedgerResponse[]>(() => usAllRows.value.filter(r => {
  const type = ((r as any)?.assetType || '').toLowerCase()
  return type === 'reit'
}))

const brTotal = computed(() => brRows.value.reduce((sum, r) => sum + stockRowCurrentValue(r), 0))
const fiiTotal = computed(() => fiiRows.value.reduce((sum, r) => sum + stockRowCurrentValue(r), 0))
const fiTotal = computed(() =>
  (fiAssets.value ?? []).reduce((s, r) => s + (num(r?.quantity) > 0 ? num(r?.currentValue) : 0), 0)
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
const reitTotalBRL = computed(() =>
  reitRows.value.reduce((sum, r: any) => {
    const rowUSD = stockRowCurrentValueUSD(r)
    const fxToday = num(usdBrlToday.value, 0)
    const fxRow = num(r?.currentExchangeRate) || num(r?.averageExchangeRate)
    const fx = fxToday > 0 ? fxToday : fxRow
    return sum + (fx > 0 ? rowUSD * fx : 0)
  }, 0)
)

/** Crypto holdings (priced in USD by the backend, like US assets) */
const cryptoRows = computed<AssetLedgerResponse[]>(() =>
  Array.isArray(cryptoAssets.value) ? cryptoAssets.value.filter(r => num((r as any)?.quantity) > 0) : []
)
const cryptoTotalBRL = computed(() =>
  cryptoRows.value.reduce((sum, r: any) => {
    const rowUSD = stockRowCurrentValueUSD(r)
    const fxToday = num(usdBrlToday.value, 0)
    const fxRow = num(r?.currentExchangeRate) || num(r?.averageExchangeRate)
    const fx = fxToday > 0 ? fxToday : fxRow
    return sum + (fx > 0 ? rowUSD * fx : 0)
  }, 0)
)

const currentTotalValue = computed(() => brTotal.value + fiiTotal.value + fiTotal.value + usTotalBRL.value + reitTotalBRL.value + cryptoTotalBRL.value)

const idealAlloc = computed(() => ({
  brazil: num(ideal.ideal.value?.brazil, 0),
  fii: num(ideal.ideal.value?.fii, 0),
  fixed: num(ideal.ideal.value?.fixed, 0),
  american: num(ideal.ideal.value?.american, 0),
  reit: num(ideal.ideal.value?.reit, 0),
  crypto: num(ideal.ideal.value?.crypto, 0)
}))

/**
 * Fixed Income assets to show in the manual-price list: held FI indices PLUS any FI
 * assets in Asset Allocation with no holdings yet. Keyed by uppercase index/name.
 */
const fiPriceList = computed(() => {
  const map = new Map<string, string>()
  for (const r of (fiAssets.value ?? [])) {
    const idx = String((r as any)?.index || (r as any)?.bondCode || '').trim()
    if (idx) map.set(idx.toUpperCase(), idx)
  }
  for (const r of assetTargetRatios.value) {
    const typeLower = (r.assetType || '').toLowerCase()
    if (typeLower.includes('fixed') || typeLower.includes('income')) {
      const name = String(r.assetName || '').trim()
      if (name) map.set(name.toUpperCase(), name)
    }
  }
  return Array.from(map.entries()).map(([key, label]) => ({ key, label }))
})

watch(fiPriceList, list => {
  for (const { key } of list) {
    if (!(key in manualFiTexts)) manualFiTexts[key] = manualFiPrices.value[key] ? String(manualFiPrices.value[key]) : ''
  }
})

async function loadPortfolio(id: string) {
  loading.value = true
  console.log('[Rebalance] loadPortfolio - id:', id)
  try {
    const [p, fi, fx, ratios, allocation, sectorAllocations_, sectorCompositions_, crypto] = await Promise.all([
      PortfolioService.getAssets(UserService.ownerId, id),
      FixedIncomeService.list(id), // Pre-calculated by overnight service
      ExchangeRateService.usdToBrlOn(new Date()),
      AssetRatioService.queryAssetTargetRatios(id).catch(() => []),
      AllocationService.getAllocation(id).catch(() => null),
      SectorAllocationService.getSectorAllocation(id).catch(() => []),
      SectorAllocationService.getSectorComposition(id).catch(() => []),
      CryptoService.list(id).catch(() => [] as AssetLedgerResponse[])
    ])
    console.log('[Rebalance] loadPortfolio - portfolio:', p)
    console.log('[Rebalance] loadPortfolio - fiAssets:', fi)
    console.log('[Rebalance] loadPortfolio - usdBrl:', fx)
    console.log('[Rebalance] loadPortfolio - assetTargetRatios:', ratios)
    console.log('[Rebalance] loadPortfolio - sectorCompositions:', sectorCompositions_)
    portfolio.value = p
    fiAssets.value = fi
    cryptoAssets.value = crypto
    usdBrlToday.value = typeof fx === 'number' && isFinite(fx) ? fx : null
    assetTargetRatios.value = ratios
    await ideal.load(id)

    // Store sector allocations and compositions for later use
    sectorAllocations.value = sectorAllocations_
    sectorCompositions.value = sectorCompositions_

    // Use rebalanceMode from backend (stored preference), default to MacroOnly
    const storedMode = allocation?.macroAllocation?.rebalanceMode
    if (storedMode === 'AssetAllocation' || storedMode === 'SectorAllocation' || storedMode === 'MacroOnly') {
      rebalanceMode.value = storedMode
    } else {
      // Fallback: infer from available data
      const hasAssetRatios = ratios.length > 0
      const hasSectorAllocations_ = sectorAllocations_.length > 0

      if (hasSectorAllocations_) {
        rebalanceMode.value = 'SectorAllocation'
      } else if (hasAssetRatios) {
        rebalanceMode.value = 'AssetAllocation'
      } else {
        rebalanceMode.value = 'MacroOnly'
      }
    }
    console.log('[Rebalance] rebalanceMode:', rebalanceMode.value)
  } catch (e) {
    console.error('[Rebalance] load', e)
    portfolio.value = null
    fiAssets.value = null
    assetTargetRatios.value = []
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await pf.whenReady()
  if (pf.selectedId.value) await loadPortfolio(pf.selectedId.value)
})

watch(
  () => pf.selectedId.value,
  async (id) => {
    if (!id) return
    await loadPortfolio(id)
  }
)

const GUID_RE = /^[0-9a-fA-F-]{36}$/
const noop = () => {}

/** Convert all inputs to BRL using USD→BRL exchange rate */
async function computeTotalInBRL(): Promise<{ total: number; usdBrl: number | null }> {
  let usdBrl: number | null = null

  // Get current exchange rate if we have USD balance
  if (Number(usdAccountBalance.value) !== 0) {
    try {
      const rate = await ExchangeRateService.usdToBrlOn(new Date())
      if (typeof rate === 'number' && isFinite(rate) && rate > 0) {
        usdBrl = rate
      }
    } catch {
      // If we can't get exchange rate and have USD balance, warn user
      if (Number(usdAccountBalance.value) !== 0) {
        props.showToast('warn', 'Exchange rate unavailable', 'Could not fetch USD/BRL rate. Using portfolio rate.')
        usdBrl = usdBrlToday.value
      }
    }
  }

  // Convert USD account balance to BRL
  const usdInBRL = (Number(usdAccountBalance.value) || 0) * (usdBrl || usdBrlToday.value || 1)

  // Sum all amounts in BRL
  const total =
    (Number(amount.value) || 0) +
    (Number(brAccountBalance.value) || 0) +
    usdInBRL

  return { total, usdBrl }
}

function buildAssetTypes() {
  const alloc = idealAlloc.value
  return [
    { name: 'Brazilian Stocks', total: brTotal.value, target: alloc.brazil, currency: 'BRL', type: 'br-stocks', rows: brRows.value },
    { name: 'Brazilian FIIs', total: fiiTotal.value, target: alloc.fii, currency: 'BRL', type: 'fii', rows: fiiRows.value },
    { name: 'Fixed Income', total: fiTotal.value, target: alloc.fixed, currency: 'BRL', type: 'fixed-income', rows: fiAssets.value || [] },
    { name: 'American Stocks', total: usTotalBRL.value, target: alloc.american, currency: 'USD', type: 'us-stocks', rows: usRows.value },
    { name: 'American REITs', total: reitTotalBRL.value, target: alloc.reit, currency: 'USD', type: 'reit', rows: reitRows.value },
    { name: 'Crypto', total: cryptoTotalBRL.value, target: alloc.crypto, currency: 'USD', type: 'crypto', rows: cryptoRows.value }
  ]
}

/**
 * Mode-agnostic post-process: when the manual-FI-price toggle is on, convert each Fixed Income
 * suggestion's amount into a buyable quantity using the user-entered per-share price
 * (quantity = floor(amount / price) — WHOLE units only, since FI can't be bought in fractions,
 * amount = quantity * price). Blank/0 price falls back to the original amount-based suggestion.
 */
function applyManualFiPrices(suggestions: any[]): any[] {
  if (!useManualFiPrices.value) return suggestions
  return suggestions.map((s) => {
    if (s?.assetTypeCode !== 'fixed-income') return s
    const key = String(s.ticker || s.assetName || '').toUpperCase()
    const price = num(manualFiPrices.value[key])
    if (!(price > 0)) return s
    // Whole units only — a unit can be cheap but can't be bought in fractions
    const qty = Math.floor(num(s.amountBRL) / price)
    if (qty < 1) return s
    return { ...s, shares: qty, currentPrice: price, amountBRL: qty * price }
  })
}

async function onSubmit() {
  if (loading.value) return
  loading.value = true

  const pid = selectedId.value
  if (!pid || !GUID_RE.test(pid)) {
    props.showToast('error', 'Portfolio required', 'Please select a valid portfolio to continue.')
    loading.value = false
    return
  }

  try {
    rebalanceSuggestions.value = []
    macroAllocationData.value = []
    const { total: totalBRL, usdBrl } = await computeTotalInBRL()
    if (totalBRL === 0) {
      props.showToast('warn', 'Enter an amount', 'Enter an amount to rebalance (positive to add money, negative to withdraw).')
      loading.value = false
      return
    }

    // Check if ideal allocation is loaded
    const allocSum = idealAlloc.value.brazil + idealAlloc.value.fii + idealAlloc.value.fixed + idealAlloc.value.american + idealAlloc.value.reit + idealAlloc.value.crypto
    console.log('[Rebalance] Ideal allocation:', idealAlloc.value, 'Sum:', allocSum)

    if (allocSum === 0) {
      props.showToast('error', 'No ideal allocation', 'Please set up your ideal allocation first in Asset Allocation settings.')
      loading.value = false
      return
    }

    const assetTypes = buildAssetTypes()
    console.log('[Rebalance] Asset types:', assetTypes)
    console.log('[Rebalance] Current total value:', currentTotalValue.value)

    const fxRate = usdBrl ?? usdBrlToday.value ?? 6

    // ===== Handle MacroOnly and SectorAllocation modes with dedicated services =====
    if (rebalanceMode.value === 'MacroOnly') {
      console.log('[Rebalance] Using MacroOnlyRebalanceService')
      const result = MacroOnlyRebalanceService.calculate({
        assetTypes: assetTypes as AssetTypeData[],
        idealAlloc: idealAlloc.value,
        currentTotalValue: currentTotalValue.value,
        inputAmountBRL: totalBRL,
        usdBrlRate: fxRate,
      })

      rebalanceSuggestions.value = applyManualFiPrices(result.suggestions)
      macroAllocationData.value = result.macroData
      isDeposit.value = result.isDeposit
      totalAfterEvent.value = result.totalAfterEvent
      sectorDebugSteps.value = result.debugSteps

      console.log('[Rebalance] MacroOnly debug steps:', result.debugSteps)

      const hasSuggestions = result.suggestions.length > 0
      props.showToast(
        hasSuggestions ? 'success' : 'info',
        hasSuggestions ? t('rebalance.success-msg') : t('rebalance.no-suggestions'),
        hasSuggestions ? '' : t('rebalance.already-balanced')
      )
      loading.value = false
      return
    }

    if (rebalanceMode.value === 'SectorAllocation') {
      console.log('[Rebalance] Using SectorRebalanceService (local calculation)')
      console.log('[Rebalance] Asset target ratios:', assetTargetRatios.value)
      console.log('[Rebalance] Sector compositions (for ETF weights):', sectorCompositions.value)
      const result = await SectorRebalanceService.calculate({
        assetTypes: assetTypes as AssetTypeData[],
        idealAlloc: idealAlloc.value,
        currentTotalValue: currentTotalValue.value,
        inputAmountBRL: totalBRL,
        usdBrlRate: fxRate,
        sectorAllocations: sectorAllocations.value,
        assetTargetRatios: assetTargetRatios.value,
        sectorCompositions: sectorCompositions.value,
      })

      rebalanceSuggestions.value = applyManualFiPrices(result.suggestions)
      macroAllocationData.value = result.macroData
      isDeposit.value = result.isDeposit
      totalAfterEvent.value = result.totalAfterEvent
      sectorDebugSteps.value = result.debugSteps

      console.log('[Rebalance] Debug steps:', result.debugSteps)

      const hasSuggestions = result.suggestions.length > 0
      props.showToast(
        hasSuggestions ? 'success' : 'info',
        hasSuggestions ? t('rebalance.success-msg') : t('rebalance.no-suggestions'),
        hasSuggestions ? '' : t('rebalance.already-balanced')
      )
      loading.value = false
      return
    }

    // ===== AssetAllocation mode (existing production code) =====
    console.log('[Rebalance] Using AssetAllocation mode (existing logic)')

    const isAddingMoney = totalBRL > 0
    const newTotalValue = currentTotalValue.value + totalBRL
    console.log('[Rebalance] Total BRL:', totalBRL, 'New total:', newTotalValue)

    const inputAmount = Math.abs(totalBRL)
    const suggestions: any[] = []
    const detailedSuggestions: any[] = []
    const macroData: MacroAllocationRow[] = []

    // Step 1: Calculate how much each asset type needs AND how to allocate the input amount
    // Sort asset types by their "need" (how far below target they are when adding, or above when withdrawing)
    const assetTypeNeeds = assetTypes.map(asset => {
      const currentPct = currentTotalValue.value > 0 ? (asset.total / currentTotalValue.value) * 100 : 0
      // For BUY: calculate need based on NEW portfolio value (after adding money)
      // For SELL: calculate need based on CURRENT portfolio value (what's currently overweight)
      const referenceTotal = isAddingMoney ? newTotalValue : currentTotalValue.value
      const targetValue = (referenceTotal * asset.target) / 100
      const needToReachTarget = targetValue - asset.total // Positive = needs buying, Negative = needs selling
      console.log(`[Rebalance] Type ${asset.name}: currentValue=${asset.total.toFixed(2)}, currentPct=${currentPct.toFixed(2)}%, target=${asset.target}%, targetValue=${targetValue.toFixed(2)}, needToReachTarget=${needToReachTarget.toFixed(2)}`)
      return { ...asset, currentPct, targetValue, needToReachTarget }
    })

    // Sort by need: for BUY, most underweight first; for SELL, most overweight first
    assetTypeNeeds.sort((a, b) => {
      if (isAddingMoney) {
        return b.needToReachTarget - a.needToReachTarget // Most underweight first
      } else {
        return a.needToReachTarget - b.needToReachTarget // Most overweight first (negative values)
      }
    })

    // Step 2: Allocate input amount to asset types
    const allocations: { asset: typeof assetTypeNeeds[0]; allocated: number }[] = []

    if (isAddingMoney) {
      // For BUY: First fill underweight types, then distribute remainder to ALL types by target
      const underweightTypes = assetTypeNeeds.filter(asset => asset.needToReachTarget > 0 && asset.target > 0)
      const totalNeed = underweightTypes.reduce((sum, asset) => sum + asset.needToReachTarget, 0)
      console.log('[Rebalance] BUY mode - Underweight types:', underweightTypes.map(a => `${a.name}(need=${a.needToReachTarget.toFixed(2)})`).join(', '))
      console.log('[Rebalance] BUY mode - Total underweight need:', totalNeed.toFixed(2), 'Input amount:', inputAmount.toFixed(2))

      let remainingToAllocate = inputAmount

      // Phase 1: WATER-FILL underweight types — close the largest gaps first (the most-behind
      // type is filled until it ties the next-behind before they share), so we reduce gaps in
      // priority order instead of distributing proportionally (which would keep US ahead of BR).
      if (underweightTypes.length > 0 && totalNeed > 0) {
        const amountForUnderweight = Math.min(inputAmount, totalNeed)
        const filled = waterFillByNeed(
          underweightTypes.map(a => ({ name: a.name, need: a.needToReachTarget })),
          amountForUnderweight
        )

        for (const asset of underweightTypes) {
          const allocatable = filled[asset.name] || 0
          if (allocatable > 0.01) {
            allocations.push({ asset, allocated: allocatable })
            remainingToAllocate -= allocatable
            console.log(`[Rebalance] Phase 1 (water-fill) - ${asset.name}: need=${asset.needToReachTarget.toFixed(2)}, allocated=${allocatable.toFixed(2)}, remaining=${remainingToAllocate.toFixed(2)}`)
          }
        }
      }

      // Phase 2: If there's remaining money (underweight gaps filled), distribute to ALL types by target
      if (remainingToAllocate > 0.01) {
        console.log('[Rebalance] Phase 2 - Distributing surplus:', remainingToAllocate.toFixed(2))
        const totalTargetPct = assetTypeNeeds.reduce((sum, asset) => sum + asset.target, 0)

        if (totalTargetPct > 0) {
          const surplusPerType: { asset: typeof assetTypeNeeds[0]; amount: number }[] = []
          for (const asset of assetTypeNeeds) {
            if (asset.target <= 0) continue
            const proportion = asset.target / totalTargetPct
            const additional = remainingToAllocate * proportion
            surplusPerType.push({ asset, amount: additional })
          }

          for (const { asset, amount } of surplusPerType) {
            if (amount <= 0.01) continue
            const existingAlloc = allocations.find(a => a.asset.name === asset.name)
            if (existingAlloc) {
              existingAlloc.allocated += amount
              console.log(`[Rebalance] Phase 2 - ${asset.name}: +${amount.toFixed(2)} (total: ${existingAlloc.allocated.toFixed(2)})`)
            } else {
              allocations.push({ asset, allocated: amount })
              console.log(`[Rebalance] Phase 2 - ${asset.name}: +${amount.toFixed(2)} (new)`)
            }
          }
        }
      }
    } else {
      // For SELL: Prioritize overweight → at-target → underweight
      // Phase 1: Sell from overweight types (needToReachTarget < 0)
      // Phase 2: Sell from at-target types (needToReachTarget ~= 0)
      // Phase 3: Sell from underweight types (needToReachTarget > 0)

      const overweightTypes = assetTypeNeeds.filter(asset => asset.needToReachTarget < -0.01 && asset.total > 0)
      const atTargetTypes = assetTypeNeeds.filter(asset => Math.abs(asset.needToReachTarget) <= 0.01 && asset.total > 0)
      const underweightTypes = assetTypeNeeds.filter(asset => asset.needToReachTarget > 0.01 && asset.total > 0)

      const totalOverweight = overweightTypes.reduce((sum, asset) => sum + Math.abs(asset.needToReachTarget), 0)
      let remainingToSell = inputAmount

      console.log('[Rebalance] SELL mode - Overweight types:', overweightTypes.map(a => `${a.name}(excess=${Math.abs(a.needToReachTarget).toFixed(2)})`).join(', '))
      console.log('[Rebalance] SELL mode - At-target types:', atTargetTypes.map(a => a.name).join(', '))
      console.log('[Rebalance] SELL mode - Underweight types:', underweightTypes.map(a => `${a.name}(need=${a.needToReachTarget.toFixed(2)})`).join(', '))
      console.log('[Rebalance] SELL mode - Total overweight:', totalOverweight.toFixed(2), 'Amount to sell:', remainingToSell.toFixed(2))

      // Phase 1: Sell from overweight types proportionally to their excess
      if (overweightTypes.length > 0 && totalOverweight > 0 && remainingToSell > 0.01) {
        for (const asset of overweightTypes) {
          if (remainingToSell <= 0.01) break

          // Proportional share based on how overweight this type is
          const proportion = Math.abs(asset.needToReachTarget) / totalOverweight
          const proportionalAmount = inputAmount * proportion
          // Can sell up to the excess amount or the full value, whichever is less
          const maxFromExcess = Math.abs(asset.needToReachTarget)
          const maxSellable = Math.min(asset.total, Math.max(maxFromExcess, proportionalAmount))
          const toSell = Math.min(proportionalAmount, remainingToSell, maxSellable)

          if (toSell > 0.01) {
            allocations.push({ asset, allocated: toSell })
            remainingToSell -= toSell
            console.log(`[Rebalance] SELL Phase 1 (overweight) ${asset.name}: excess=${maxFromExcess.toFixed(2)}, amount=${toSell.toFixed(2)}, remaining=${remainingToSell.toFixed(2)}`)
          }
        }
      }

      // Phase 2: If we still need more, sell from at-target types proportionally to their value
      if (remainingToSell > 0.01 && atTargetTypes.length > 0) {
        console.log('[Rebalance] SELL Phase 2 (at-target) - Still need to sell:', remainingToSell.toFixed(2))
        const totalAtTargetValue = atTargetTypes.reduce((sum, asset) => sum + asset.total, 0)

        if (totalAtTargetValue > 0) {
          for (const asset of atTargetTypes) {
            if (remainingToSell <= 0.01) break

            const existingAlloc = allocations.find(a => a.asset.name === asset.name)
            const alreadySelling = existingAlloc?.allocated || 0
            const availableToSell = asset.total - alreadySelling
            if (availableToSell <= 0.01) continue

            const proportion = asset.total / totalAtTargetValue
            const proportionalAmount = remainingToSell * proportion
            const toSell = Math.min(proportionalAmount, availableToSell)

            if (toSell > 0.01) {
              if (existingAlloc) {
                existingAlloc.allocated += toSell
              } else {
                allocations.push({ asset, allocated: toSell })
              }
              remainingToSell -= toSell
              console.log(`[Rebalance] SELL Phase 2 (at-target) ${asset.name}: amount=${toSell.toFixed(2)}, remaining=${remainingToSell.toFixed(2)}`)
            }
          }
        }
      }

      // Phase 3: If we still need more, sell from underweight types proportionally to their value
      if (remainingToSell > 0.01 && underweightTypes.length > 0) {
        console.log('[Rebalance] SELL Phase 3 (underweight) - Still need to sell:', remainingToSell.toFixed(2))
        const totalUnderweightValue = underweightTypes.reduce((sum, asset) => sum + asset.total, 0)

        if (totalUnderweightValue > 0) {
          for (const asset of underweightTypes) {
            if (remainingToSell <= 0.01) break

            const existingAlloc = allocations.find(a => a.asset.name === asset.name)
            const alreadySelling = existingAlloc?.allocated || 0
            const availableToSell = asset.total - alreadySelling
            if (availableToSell <= 0.01) continue

            const proportion = asset.total / totalUnderweightValue
            const proportionalAmount = remainingToSell * proportion
            const toSell = Math.min(proportionalAmount, availableToSell)

            if (toSell > 0.01) {
              if (existingAlloc) {
                existingAlloc.allocated += toSell
              } else {
                allocations.push({ asset, allocated: toSell })
              }
              remainingToSell -= toSell
              console.log(`[Rebalance] SELL Phase 3 (underweight) ${asset.name}: amount=${toSell.toFixed(2)}, remaining=${remainingToSell.toFixed(2)}`)
            }
          }
        }
      }
    }

    // Step 3: Build macro allocation table with actual allocations
    for (const assetType of assetTypes) {
      const allocation = allocations.find(a => a.asset.name === assetType.name)
      const allocatedAmount = allocation?.allocated ?? 0
      const currentPct = currentTotalValue.value > 0 ? (assetType.total / currentTotalValue.value) * 100 : 0

      // Calculate the value after this allocation is applied
      const newValue = Math.max(0, isAddingMoney
        ? assetType.total + allocatedAmount
        : assetType.total - allocatedAmount)
      const afterEventPct = newTotalValue > 0 ? (newValue / newTotalValue) * 100 : 0

      macroData.push({
        assetType: assetType.name,
        currentValue: assetType.total,
        currentPct: currentPct,
        targetPct: assetType.target,
        afterEventPct: afterEventPct,
        adjustment: isAddingMoney ? allocatedAmount : -allocatedAmount, // Show actual allocation, not total need
        currency: assetType.currency as 'BRL' | 'USD',
        usdBrlRate: usdBrl ?? usdBrlToday.value ?? 6
      })
    }
    macroAllocationData.value = macroData
    isDeposit.value = totalBRL > 0
    totalAfterEvent.value = newTotalValue

    console.log('[Rebalance] Allocations by type:', JSON.stringify(allocations.map(a => ({
      name: a.asset.name,
      allocated: a.allocated.toFixed(2),
      needToReachTarget: a.asset.needToReachTarget.toFixed(2)
    }))))

    // Step 4: Generate asset-level suggestions based on macro allocations
    // Use STRENGTH/RATING-based proportional allocation (like the reference system)

    console.log('[Rebalance] Starting asset-level suggestions. Allocations:', allocations.length)
    console.log('[Rebalance] All assetTargetRatios:', JSON.stringify(assetTargetRatios.value.map(r => ({
      name: r.assetName,
      type: r.assetType,
      rating: r.rating,
      targetRatio: r.targetRatio
    }))))

    for (const { asset, allocated } of allocations) {
      console.log('[Rebalance] Processing allocation:', asset.name, 'allocated:', allocated)
      if (allocated < 0.01) continue

      // Find the asset type config to get rows
      const assetTypeConfig = assetTypes.find(at => at.name === asset.name)
      if (!assetTypeConfig) {
        console.log('[Rebalance] No assetTypeConfig found for:', asset.name)
        continue
      }
      console.log('[Rebalance] assetTypeConfig rows:', assetTypeConfig.rows.length)

      // For Fixed Income, distribute among specific indices based on ratings
      if (assetTypeConfig.type === 'fixed-income') {
        // Find Fixed Income assets in target ratios
        const fiTargetAssets = assetTargetRatios.value.filter(ratio => {
          if ((ratio.targetRatio || 0) <= 0) return false
          const assetTypeLower = (ratio.assetType || '').toLowerCase()
          return assetTypeLower.includes('fixed') || assetTypeLower.includes('income') ||
                 assetTypeLower === 'fixedincome-br' || assetTypeLower === 'fixedincome-us'
        })

        console.log('[Rebalance] Fixed Income target assets:', fiTargetAssets.length, JSON.stringify(fiTargetAssets.map(r => ({
          name: r.assetName,
          rating: r.rating,
          targetRatio: r.targetRatio,
          assetType: r.assetType
        }))))

        if (fiTargetAssets.length > 0) {
          // Match with fiAssets to get current values
          const fiWithValues = fiTargetAssets.map(a => {
            // Find matching row in fiAssets (Fixed Income from portfolio)
            const matchingRow = (fiAssets.value || []).find((r: any) =>
              (r.index || '').toUpperCase() === (a.assetName || '').toUpperCase()
            )
            const currentValue = matchingRow?.currentValue || a.currentMarketValue || 0
            const rating = a.rating || 0

            // For BUY: use new portfolio value; for SELL: use CURRENT portfolio value
            const referenceTotal = isAddingMoney ? newTotalValue : currentTotalValue.value
            const currentPct = referenceTotal > 0 ? (currentValue / referenceTotal) * 100 : 0
            const idealPct = (a.targetRatio || 0) * 100
            const gap = idealPct - currentPct

            console.log(`[Rebalance] FI ${a.assetName}: currentValue=${currentValue.toFixed(2)}, currentPct=${currentPct.toFixed(2)}%, idealPct=${idealPct.toFixed(2)}%, gap=${gap.toFixed(2)}%, rating=${rating}`)
            return { ...a, currentValue, rating, gap, idealPct, currentPct }
          })

          // Sort by gap: for BUY, most underweight first; for SELL, most overweight first
          fiWithValues.sort((a, b) => {
            if (isAddingMoney) {
              if (Math.abs(a.gap - b.gap) > 0.001) return b.gap - a.gap
              return b.rating - a.rating
            } else {
              if (Math.abs(a.gap - b.gap) > 0.001) return a.gap - b.gap
              return a.rating - b.rating
            }
          })

          // Filter eligible assets
          let eligibleFi: typeof fiWithValues
          if (isAddingMoney) {
            eligibleFi = fiWithValues.filter(a => a.gap > 0)
          } else {
            // SELL: can sell from ANY FI asset with value
            eligibleFi = fiWithValues.filter(a => a.currentValue > 0)
          }

          if (isAddingMoney) {
            // BUY: proportional allocation based on gap
            const totalGap = eligibleFi.reduce((sum, a) => sum + Math.abs(a.gap), 0)
            if (totalGap > 0 && eligibleFi.length > 0) {
              for (const fi of eligibleFi) {
                const proportion = Math.abs(fi.gap) / totalGap
                const allocatedAmount = allocated * proportion

                if (allocatedAmount < 0.01) continue

                const fiNewValue = fi.currentValue + allocatedAmount

                detailedSuggestions.push({
                  assetType: asset.name,
                  assetTypeCode: assetTypeConfig.type,
                  assetName: fi.assetName,
                  ticker: fi.assetName,
                  action: 'BUY',
                  amountBRL: allocatedAmount,
                  shares: null, // Fixed Income has no shares
                  currentPrice: 1,
                  currency: assetTypeConfig.currency,
                  usdBrlRate: fxRate,
                  currentAllocation: fi.currentPct,
                  newAllocation: newTotalValue > 0 ? (fiNewValue / newTotalValue) * 100 : 0,
                  rating: fi.rating
                })
              }
            }
          } else {
            // SELL: sequential allocation - sell from sorted list until target reached
            // eligibleFi is already sorted: overweight first (negative gap), then lowest rated
            let remainingToSell = allocated
            for (const fi of eligibleFi) {
              if (remainingToSell <= 0.01) break

              const availableToSell = fi.currentValue
              const toSellValue = Math.min(remainingToSell, availableToSell)

              if (toSellValue < 0.01) continue

              const fiNewValue = fi.currentValue - toSellValue

              detailedSuggestions.push({
                assetType: asset.name,
                assetTypeCode: assetTypeConfig.type,
                assetName: fi.assetName,
                ticker: fi.assetName,
                action: 'SELL',
                amountBRL: toSellValue,
                shares: null, // Fixed Income has no shares
                currentPrice: 1,
                currency: assetTypeConfig.currency,
                usdBrlRate: fxRate,
                currentAllocation: fi.currentPct,
                newAllocation: newTotalValue > 0 ? (fiNewValue / newTotalValue) * 100 : 0,
                rating: fi.rating
              })

              remainingToSell -= toSellValue
            }
          }
        } else {
          // Fallback: no specific indices defined, show generic Fixed Income
          const fiNewValue = Math.max(0, asset.total + (isAddingMoney ? allocated : -allocated))
          detailedSuggestions.push({
            assetType: asset.name,
            assetTypeCode: assetTypeConfig.type,
            assetName: 'Fixed Income',
            ticker: 'Fixed Income',
            action: isAddingMoney ? 'BUY' : 'SELL',
            amountBRL: allocated,
            shares: null,
            currentPrice: 1,
            currency: assetTypeConfig.currency,
            usdBrlRate: fxRate,
            currentAllocation: asset.currentPct,
            newAllocation: newTotalValue > 0 ? (fiNewValue / newTotalValue) * 100 : 0,
            needAmount: allocated
          })
        }
        continue
      }

      // Crypto: even split among holdings with FRACTIONAL quantities (shared helper)
      if (assetTypeConfig.type === 'crypto') {
        detailedSuggestions.push(...buildCryptoSuggestions({
          assetTypeName: asset.name,
          assetTypeCode: assetTypeConfig.type,
          allocated,
          rows: assetTypeConfig.rows,
          usdBrlRate: fxRate,
          isAddingMoney,
          currentTotalValue: currentTotalValue.value,
          newTotalValue,
        }))
        continue
      }

      // For stocks/FIIs/REITs: GAP-BASED ALLOCATION
      // 1. Filter assets with targetRatio > 0 (exclude 0% targets like DXCO3)
      // 2. Calculate gap = idealAllocation - currentAllocationAfterMoney
      // 3. Sort by gap descending, then rating descending as tiebreaker
      // 4. If Save Costs ON, limit to top 2 assets per category
      // 5. Allocate proportionally based on gap
      const typeRemaining = allocated

      // Build sets of tickers in each asset type's rows for fast lookup
      const tickersInRows = new Set(
        assetTypeConfig.rows.map((r: any) => (r.assetTicker || r.assetName || '').toUpperCase())
      )
      console.log(`[Rebalance] ${asset.name} - tickersInRows:`, Array.from(tickersInRows))
      // Build sets of all tickers in OTHER asset types to exclude them
      const tickersInOtherTypes = new Set<string>()
      for (const at of assetTypes) {
        if (at.type !== assetTypeConfig.type) {
          at.rows.forEach((r: any) => {
            tickersInOtherTypes.add((r.assetTicker || r.assetName || '').toUpperCase())
          })
        }
      }

      const assetsOfType = assetTargetRatios.value.filter(ratio => {
        // First: exclude assets with 0% target - they should NEVER receive money when BUYING
        // But for SELL, we can sell any asset we own (handled in eligibleAssets filter)
        if (isAddingMoney && (ratio.targetRatio || 0) <= 0) {
          console.log(`[Rebalance] Excluding ${ratio.assetName}: targetRatio=${ratio.targetRatio} (0% target, BUY mode)`)
          return false
        }

        const ratioTicker = (ratio.assetName || '').toUpperCase()

        // Primary check: is this asset in the portfolio rows for this type?
        // This is the most reliable way to determine asset type
        if (tickersInRows.has(ratioTicker)) {
          return true
        }

        // Exclude if this ticker is in another asset type's rows
        if (tickersInOtherTypes.has(ratioTicker)) {
          return false
        }

        // Secondary check: for assets not yet in ANY portfolio, use assetType from saved ratio
        // This handles new assets added in Asset Allocation but not yet purchased
        const assetTypeLower = (ratio.assetType || '').toLowerCase()
        if (assetTypeConfig.type === 'br-stocks') {
          // Brazilian stocks: exclude known non-BR types, accept 'stock', 'homestocks', 'brazilian stock'
          if (assetTypeLower === 'fii' || assetTypeLower === 'reit') return false
          if (assetTypeLower === 'american stock' || assetTypeLower === 'internationalstocks') return false
          return assetTypeLower === 'stock' || assetTypeLower === 'brazilian stock' || assetTypeLower === 'homestocks'
        } else if (assetTypeConfig.type === 'fii') {
          return assetTypeLower === 'fii'
        } else if (assetTypeConfig.type === 'us-stocks') {
          // American stocks: accept multiple type names from backend/frontend
          // - 'internationalstocks' from Asset.Type enum in backend
          // - 'american stock' from frontend normalization in AssetTargetRatios.vue
          // - 'stock' when combined with country info (handled via tickersInRows above)
          if (assetTypeLower === 'fii' || assetTypeLower === 'reit') return false
          if (assetTypeLower === 'homestocks' || assetTypeLower === 'brazilian stock') return false
          return assetTypeLower === 'american stock' ||
                 assetTypeLower === 'internationalstocks' ||
                 assetTypeLower === 'international stock' ||
                 assetTypeLower === 'us stock' ||
                 assetTypeLower === 'us stocks'
        } else if (assetTypeConfig.type === 'reit') {
          return assetTypeLower === 'reit'
        }
        return false
      })

      console.log(`[Rebalance] ${assetTypeConfig.type} - assetsOfType (${isAddingMoney ? 'excluding 0% targets' : 'including all for SELL'}):`, assetsOfType.length, JSON.stringify(assetsOfType.map(r => ({
        name: r.assetName,
        rating: r.rating,
        targetRatio: r.targetRatio,
        assetType: r.assetType
      }))))

      // Debug: for us-stocks, also show what's in usRows from portfolio
      if (assetTypeConfig.type === 'us-stocks') {
        console.log('[Rebalance] us-stocks - portfolio rows (americanStockSummaries):', assetTypeConfig.rows.length, assetTypeConfig.rows.map((r: any) => ({
          ticker: r.assetTicker,
          price: r.currentPrice,
          qty: r.quantity
        })))
      }

      // Build asset info with prices, current values, and calculate GAP
      // First pass: map assets and identify those needing price fetch
      const assetsWithInfo = assetsOfType.map(a => {
        const matchingRow = assetTypeConfig.rows.find((r: any) =>
          (r.assetTicker || '').toUpperCase() === (a.assetName || '').toUpperCase() ||
          (r.assetName || '').toUpperCase() === (a.assetName || '').toUpperCase()
        ) as any
        const currentPrice = matchingRow?.currentPrice || 0
        const currentValue = matchingRow?.totalCurrentValue || (matchingRow?.quantity * currentPrice) || a.currentMarketValue || 0
        const ownedShares = matchingRow?.quantity || 0
        const rating = a.rating || 0
        const needsPriceFetch = !matchingRow && currentPrice === 0

        return { ...a, currentPrice, currentValue, matchingRow, ownedShares, sharesTraded: 0, rating, needsPriceFetch }
      })

      // For SELL: Add portfolio assets that aren't in assetTargetRatios
      // This ensures we can sell any asset we own, even if it has no target ratio
      if (!isAddingMoney) {
        const existingTickers = new Set(assetsWithInfo.map(a => (a.assetName || '').toUpperCase()))
        for (const row of assetTypeConfig.rows as any[]) {
          const ticker = (row.assetTicker || row.assetName || '').toUpperCase()
          if (!ticker || existingTickers.has(ticker)) continue

          const currentPrice = row.currentPrice || 0
          const currentValue = row.totalCurrentValue || (row.quantity * currentPrice) || 0
          const ownedShares = row.quantity || 0

          if (currentPrice > 0 && ownedShares > 0) {
            console.log(`[Rebalance] SELL: Adding portfolio asset ${ticker} not in target ratios (shares=${ownedShares}, value=${currentValue.toFixed(2)})`)
            assetsWithInfo.push({
              assetName: row.assetTicker || row.assetName,
              assetType: assetTypeConfig.type,
              targetRatio: 0, // No target, so should be sold if needed
              currentPrice,
              currentValue,
              matchingRow: row,
              ownedShares,
              sharesTraded: 0,
              rating: 0, // Low rating = sell first
              needsPriceFetch: false
            } as any)
          }
        }
      }

      // Fetch prices for assets not in portfolio (only for BUY operations)
      if (isAddingMoney) {
        const assetsNeedingPrices = assetsWithInfo.filter(a => a.needsPriceFetch)
        if (assetsNeedingPrices.length > 0) {
          console.log(`[Rebalance] Fetching prices for ${assetsNeedingPrices.length} new assets:`, assetsNeedingPrices.map(a => a.assetName))
          const priceMap = await QuoteService.getPrices(
            assetsNeedingPrices.map(a => ({ ticker: a.assetName, assetType: a.assetType }))
          )
          // Update prices for assets that got a price
          for (const asset of assetsWithInfo) {
            if (asset.needsPriceFetch) {
              const fetchedPrice = priceMap.get(asset.assetName.toUpperCase()) || 0
              if (fetchedPrice > 0) {
                asset.currentPrice = fetchedPrice
                console.log(`[Rebalance] Fetched price for ${asset.assetName}: ${fetchedPrice}`)
              }
            }
          }
        }
      }

      // Calculate gap for all assets
      const assetsWithPrices = assetsWithInfo.map(a => {
        // For BUY: use new portfolio value; for SELL: use CURRENT portfolio value
        const referenceTotal = isAddingMoney ? newTotalValue : currentTotalValue.value
        const currentPct = referenceTotal > 0 ? (a.currentValue / referenceTotal) * 100 : 0
        // Ideal allocation % for this asset (targetRatio is already in percentage form like 0.0254 for 2.54%)
        const idealPct = (a.targetRatio || 0) * 100
        // Gap = how far below ideal this asset is (positive = underweight, needs money; negative = overweight)
        const gap = idealPct - currentPct

        console.log(`[Rebalance] Asset ${a.assetName}: currentValue=${a.currentValue.toFixed(2)}, currentPct=${currentPct.toFixed(2)}%, idealPct=${idealPct.toFixed(2)}%, gap=${gap.toFixed(2)}%, rating=${a.rating}, price=${a.currentPrice}`)
        return { ...a, gap, idealPct, currentPct }
      }).filter(a => a.currentPrice > 0) // Only include assets with valid prices

      // Sort by gap: for BUY, most underweight first (positive gap); for SELL, most overweight first (negative gap)
      // Then by rating as tiebreaker
      // IMPORTANT: For BUY, assets with 0% allocation (newly added) should get HIGHEST priority
      assetsWithPrices.sort((a, b) => {
        if (isAddingMoney) {
          // BUY: Prioritize newly added assets (0% current allocation) first
          const aIsNew = a.currentValue < 0.01 // Essentially 0 holdings
          const bIsNew = b.currentValue < 0.01
          if (aIsNew && !bIsNew) return -1 // a is new, prioritize a
          if (bIsNew && !aIsNew) return 1  // b is new, prioritize b
          // Both new or both existing: sort by gap (most underweight first), then highest rating
          if (Math.abs(a.gap - b.gap) > 0.001) return b.gap - a.gap
          return b.rating - a.rating
        } else {
          // SELL: most overweight first (most negative gap), then lowest rating (sell worst first)
          if (Math.abs(a.gap - b.gap) > 0.001) return a.gap - b.gap
          return a.rating - b.rating
        }
      })

      console.log('[Rebalance] Sorted assets by gap then rating:', assetsWithPrices.map(a => `${a.assetName}(gap=${a.gap.toFixed(2)}%, rating=${a.rating})`).join(', '))

      // Filter eligible assets
      let eligibleAssets: typeof assetsWithPrices
      if (isAddingMoney) {
        // BUY: only buy underweight assets (positive gap)
        eligibleAssets = assetsWithPrices.filter(a => a.gap > 0)
      } else {
        // SELL: can sell from ANY asset that has shares, prioritizing overweight and low-rated
        // Already sorted correctly above, just filter to assets with holdings
        eligibleAssets = assetsWithPrices.filter(a => a.ownedShares > 0)
      }

      // If Save Costs mode ON, limit assets per category based on user-selected limits
      // NOTE: Save Costs only applies to BUY operations - when selling, we need to sell what's needed
      if (saveCosts.value && isAddingMoney) {
        let limit = 2 // default
        if (assetTypeConfig.type === 'br-stocks') limit = limitBrStocks.value
        else if (assetTypeConfig.type === 'fii') limit = limitFii.value
        else if (assetTypeConfig.type === 'us-stocks') limit = limitUsStocks.value
        else if (assetTypeConfig.type === 'reit') limit = limitReit.value

        if (eligibleAssets.length > limit) {
          console.log(`[Rebalance] Save Costs ON: limiting ${assetTypeConfig.type} from ${eligibleAssets.length} to top ${limit} assets`)
          eligibleAssets = eligibleAssets.slice(0, limit)
        }
      }

      console.log('[Rebalance] Eligible assets for allocation:', eligibleAssets.length, eligibleAssets.map(a => a.assetName).join(', '))

      if (isAddingMoney) {
        // BUY: proportional allocation based on gap
        // For expensive assets (like US stocks), we need to allocate sequentially to ensure
        // each asset gets enough to buy at least 1 share
        const totalGap = eligibleAssets.reduce((sum, a) => sum + Math.abs(a.gap), 0)
        console.log('[Rebalance] Total gap for proportional allocation:', totalGap.toFixed(2), 'Type allocation:', typeRemaining)

        if (totalGap > 0 && eligibleAssets.length > 0) {
          let remainingAllocation = typeRemaining

          // Allocate sequentially based on gap priority (already sorted)
          for (const assetInfo of eligibleAssets) {
            const priceBRL = assetTypeConfig.currency === 'USD'
              ? assetInfo.currentPrice * fxRate
              : assetInfo.currentPrice

            if (priceBRL <= 0) continue

            if (remainingAllocation < priceBRL) {
              console.log(`[Rebalance] Skipping ${assetInfo.assetName}: remaining ${remainingAllocation.toFixed(2)} < price ${priceBRL.toFixed(2)}`)
              continue
            }

            // Calculate proportional allocation, but ensure at least 1 share
            const proportion = Math.abs(assetInfo.gap) / totalGap
            let allocatedAmount = typeRemaining * proportion

            // If proportional amount < 1 share, try to allocate 1 share if possible
            if (allocatedAmount < priceBRL && remainingAllocation >= priceBRL) {
              allocatedAmount = priceBRL // Buy exactly 1 share
            }

            // Cap at remaining allocation
            allocatedAmount = Math.min(allocatedAmount, remainingAllocation)

            const sharesToBuy = Math.floor(allocatedAmount / priceBRL)
            if (sharesToBuy > 0) {
              assetInfo.sharesTraded = sharesToBuy
              const actualCost = sharesToBuy * priceBRL
              remainingAllocation -= actualCost
              console.log(`[Rebalance] BUY ${assetInfo.assetName}: gap=${assetInfo.gap.toFixed(2)}%, allocated=${allocatedAmount.toFixed(2)}, shares=${sharesToBuy}, cost=${actualCost.toFixed(2)}, remaining=${remainingAllocation.toFixed(2)}`)
            }
          }

          // Pass 2: Use remaining funds to buy more shares (prioritize by gap/new assets)
          // This ensures we spend as much as possible of the allocated amount
          if (remainingAllocation > 0.01) {
            console.log(`[Rebalance] Pass 2: trying to spend remaining ${remainingAllocation.toFixed(2)}`)
            for (const assetInfo of eligibleAssets) {
              const priceBRL = assetTypeConfig.currency === 'USD'
                ? assetInfo.currentPrice * fxRate
                : assetInfo.currentPrice

              if (priceBRL <= 0 || remainingAllocation < priceBRL) continue

              // Buy additional shares with remaining funds
              const additionalShares = Math.floor(remainingAllocation / priceBRL)
              if (additionalShares > 0) {
                assetInfo.sharesTraded += additionalShares
                const additionalCost = additionalShares * priceBRL
                remainingAllocation -= additionalCost
                console.log(`[Rebalance] Pass 2: BUY +${additionalShares} ${assetInfo.assetName}, cost=${additionalCost.toFixed(2)}, remaining=${remainingAllocation.toFixed(2)}`)
              }

              if (remainingAllocation < 0.01) break
            }
          }
        }
      } else {
        // SELL: sequential allocation - sell from sorted list until target reached
        // Already sorted: most overweight first, then lowest rated
        let remainingToSell = typeRemaining
        console.log('[Rebalance] SELL sequential allocation, target:', remainingToSell.toFixed(2))

        for (const assetInfo of eligibleAssets) {
          if (remainingToSell <= 0.01) break

          const priceBRL = assetTypeConfig.currency === 'USD'
            ? assetInfo.currentPrice * fxRate
            : assetInfo.currentPrice

          if (priceBRL <= 0) continue

          const availableToSell = assetInfo.ownedShares
          const maxSellValue = availableToSell * priceBRL
          const toSellValue = Math.min(remainingToSell, maxSellValue)
          const sharesToSell = Math.min(Math.floor(toSellValue / priceBRL), availableToSell)

          if (sharesToSell > 0) {
            assetInfo.sharesTraded = sharesToSell
            const soldValue = sharesToSell * priceBRL
            remainingToSell -= soldValue
            console.log(`[Rebalance] SELL ${assetInfo.assetName}: gap=${assetInfo.gap.toFixed(2)}%, rating=${assetInfo.rating}, shares=${sharesToSell}, value=${soldValue.toFixed(2)}, remaining=${remainingToSell.toFixed(2)}`)
          }
        }
      }

      // Calculate actual amount used
      let actualUsed = 0
      for (const a of assetsWithPrices) {
        if (a.sharesTraded > 0) {
          const priceBRL = assetTypeConfig.currency === 'USD' ? a.currentPrice * fxRate : a.currentPrice
          actualUsed += a.sharesTraded * priceBRL
        }
      }
      console.log('[Rebalance] Gap-based allocation completed. Actual used:', actualUsed.toFixed(2), 'of', typeRemaining.toFixed(2))

      // Build suggestions from the simulated trades
      for (const assetInfo of assetsWithPrices) {
        if (assetInfo.sharesTraded <= 0) continue

        const priceBRL = assetTypeConfig.currency === 'USD'
          ? assetInfo.currentPrice * fxRate
          : assetInfo.currentPrice
        const costBRL = assetInfo.sharesTraded * priceBRL
        const valueChange = isAddingMoney ? costBRL : -costBRL
        const newValue = Math.max(0, assetInfo.currentValue + valueChange)
        const newAllocationPct = newTotalValue > 0 ? (newValue / newTotalValue) * 100 : 0

        console.log(`[Rebalance] Suggestion ${assetInfo.assetName}: gap=${assetInfo.gap.toFixed(2)}%, rating=${assetInfo.rating}, costBRL=${costBRL.toFixed(2)}, newAllocationPct=${newAllocationPct.toFixed(2)}%`)

        detailedSuggestions.push({
          assetType: asset.name,
          assetTypeCode: assetTypeConfig.type,
          assetName: assetInfo.assetName,
          ticker: assetInfo.assetName,
          action: isAddingMoney ? 'BUY' : 'SELL',
          amountBRL: costBRL,
          shares: assetInfo.sharesTraded,
          currentPrice: assetInfo.currentPrice,
          currency: assetTypeConfig.currency,
          usdBrlRate: fxRate,
          currentAllocation: currentTotalValue.value > 0 ? (assetInfo.currentValue / currentTotalValue.value) * 100 : 0,
          newAllocation: newAllocationPct,
          rating: assetInfo.rating
        })
      }

      // If no target ratios defined for this type, fall back to portfolio rows with equal distribution
      if (assetsOfType.length === 0 && typeRemaining > 0.01) {
        console.log('[Rebalance] No target ratios found for type:', assetTypeConfig.type, 'rows count:', assetTypeConfig.rows.length)
        console.log('[Rebalance] Fallback rows sample:', assetTypeConfig.rows.slice(0, 3).map((r: any) => ({
          ticker: r.assetTicker || r.assetName,
          price: r.currentPrice,
          quantity: r.quantity,
          totalValue: r.totalCurrentValue
        })))
        const fallbackAssets = assetTypeConfig.rows
          .map((row: any) => {
            const ticker = row.assetTicker || row.assetName || row.bondCode || ''
            const currentPrice = row.currentPrice || 0
            // For US stocks, price might be in USD but totalCurrentValue is already calculated
            const currentValue = row.totalCurrentValue || (row.quantity * currentPrice) || 0
            const ownedShares = row.quantity || 0
            console.log(`[Rebalance] Fallback asset ${ticker}: price=${currentPrice}, value=${currentValue}, qty=${ownedShares}`)
            if (currentPrice <= 0) {
              console.log(`[Rebalance] Skipping ${ticker} - no price`)
              return null
            }
            return { ticker, currentPrice, currentValue, ownedShares, sharesTraded: 0 }
          })
          .filter(Boolean) as any[]

        if (fallbackAssets.length > 0) {
          // Distribute evenly among fallback assets
          const perAssetAllocation = typeRemaining / fallbackAssets.length
          for (const fa of fallbackAssets) {
            const priceBRL = assetTypeConfig.currency === 'USD'
              ? fa.currentPrice * fxRate
              : fa.currentPrice

            if (isAddingMoney) {
              const sharesToBuy = Math.floor(perAssetAllocation / priceBRL)
              if (sharesToBuy > 0) {
                fa.sharesTraded = sharesToBuy
              }
            } else {
              const sharesToSell = Math.min(Math.floor(perAssetAllocation / priceBRL), fa.ownedShares)
              if (sharesToSell > 0) {
                fa.sharesTraded = sharesToSell
              }
            }
          }

          // Build suggestions from fallback trades
          for (const fa of fallbackAssets) {
            if (fa.sharesTraded <= 0) continue

            const priceBRL = assetTypeConfig.currency === 'USD'
              ? fa.currentPrice * fxRate
              : fa.currentPrice
            const costBRL = fa.sharesTraded * priceBRL
            const valueChange = isAddingMoney ? costBRL : -costBRL
            const newValue = Math.max(0, fa.currentValue + valueChange)
            const newAllocationPct = newTotalValue > 0 ? (newValue / newTotalValue) * 100 : 0

            detailedSuggestions.push({
              assetType: asset.name,
              assetTypeCode: assetTypeConfig.type,
              assetName: fa.ticker,
              ticker: fa.ticker,
              action: isAddingMoney ? 'BUY' : 'SELL',
              amountBRL: costBRL,
              shares: fa.sharesTraded,
              currentPrice: fa.currentPrice,
              currency: assetTypeConfig.currency,
              usdBrlRate: fxRate,
              currentAllocation: currentTotalValue.value > 0 ? (fa.currentValue / currentTotalValue.value) * 100 : 0,
              newAllocation: newAllocationPct,
              rating: 1
            })
          }
        }
      }
    }

    // Step 4b: Redistribute unspent money to eligible assets
    // This handles the case where money was allocated to asset types with no eligible assets
    if (isAddingMoney && detailedSuggestions.length > 0) {
      const totalSpent = detailedSuggestions.reduce((sum, s) => sum + (s.amountBRL || 0), 0)
      let unspent = inputAmount - totalSpent

      if (unspent > 0.01) {
        console.log(`[Rebalance] Redistribution: ${unspent.toFixed(2)} unspent of ${inputAmount.toFixed(2)} input`)

        // Sort suggestions by gap (most underweight first) to prioritize where money is needed most
        const sortedSuggestions = [...detailedSuggestions]
          .filter(s => s.action === 'BUY' && s.currentPrice > 0)
          .sort((a, b) => {
            // Prioritize assets that are still underweight (lower newAllocation vs target)
            const aGap = (a.targetAllocation || 0) - (a.newAllocation || 0)
            const bGap = (b.targetAllocation || 0) - (b.newAllocation || 0)
            return bGap - aGap
          })

        // Keep trying to buy more shares until we can't afford any
        let madeProgress = true
        while (unspent > 0.01 && madeProgress) {
          madeProgress = false

          for (const suggestion of sortedSuggestions) {
            const priceBRL = suggestion.currency === 'USD'
              ? suggestion.currentPrice * (suggestion.usdBrlRate || fxRate)
              : suggestion.currentPrice

            if (priceBRL > 0 && unspent >= priceBRL) {
              const additionalShares = Math.floor(unspent / priceBRL)
              if (additionalShares > 0) {
                suggestion.shares += additionalShares
                const additionalCost = additionalShares * priceBRL
                suggestion.amountBRL += additionalCost
                unspent -= additionalCost
                madeProgress = true
                console.log(`[Rebalance] Redistribution: +${additionalShares} ${suggestion.ticker}, cost=${additionalCost.toFixed(2)}, remaining=${unspent.toFixed(2)}`)
              }
            }

            if (unspent < 0.01) break
          }
        }

        // If still unspent after stock redistribution, add to Fixed Income suggestions
        if (unspent > 0.01) {
          const fiSuggestions = detailedSuggestions.filter(s => s.assetTypeCode === 'fixed-income' && s.action === 'BUY')
          if (fiSuggestions.length > 0) {
            const perFi = unspent / fiSuggestions.length
            for (const fi of fiSuggestions) {
              fi.amountBRL += perFi
            }
            console.log(`[Rebalance] Redistribution: ${unspent.toFixed(2)} leftover from stock rounding added to ${fiSuggestions.length} Fixed Income suggestions`)
            unspent = 0
          }
        }

        if (unspent > 0.01) {
          console.log(`[Rebalance] Redistribution complete. Remaining unspent: ${unspent.toFixed(2)} (min share price too high)`)
        }
      }
    }

    // Use detailed suggestions if available, otherwise use macro suggestions
    console.log('[Rebalance] Detailed suggestions:', detailedSuggestions)

    rebalanceSuggestions.value = applyManualFiPrices(detailedSuggestions.length > 0 ? detailedSuggestions : suggestions)

    console.log('[Rebalance] Final suggestions:', rebalanceSuggestions.value)

    // Step 5: Recalculate macro allocation table based on ACTUAL traded amounts (after share rounding)
    // This ensures the macro table reflects exactly what will be bought/sold
    if (detailedSuggestions.length > 0) {
      // Group detailed suggestions by asset type and sum actual amounts
      const actualByType = new Map<string, number>()
      for (const sug of detailedSuggestions) {
        const typeName = sug.assetType
        const currentAmount = actualByType.get(typeName) || 0
        const sugAmount = sug.action === 'BUY' ? sug.amountBRL : -sug.amountBRL
        actualByType.set(typeName, currentAmount + sugAmount)
      }

      // Update macro data with actual amounts
      const totalActualAdjustment = Array.from(actualByType.values()).reduce((sum, v) => sum + v, 0)
      const actualNewTotalValue = currentTotalValue.value + totalActualAdjustment

      for (const macro of macroData) {
        const actualAdjustment = actualByType.get(macro.assetType) || 0
        macro.adjustment = actualAdjustment
        // Recalculate after-event values
        const newValue = Math.max(0, macro.currentValue + actualAdjustment)
        macro.afterEventPct = actualNewTotalValue > 0 ? (newValue / actualNewTotalValue) * 100 : 0
      }
      macroAllocationData.value = [...macroData] // Trigger reactivity

      // Also update totalAfterEvent with actual amount
      totalAfterEvent.value = actualNewTotalValue
      console.log('[Rebalance] Updated macro with actual amounts. Total adjustment:', totalActualAdjustment.toFixed(2))
    }

    const hasSuggestions = rebalanceSuggestions.value.length > 0
    props.showToast(
      hasSuggestions ? 'success' : 'info',
      hasSuggestions ? t('rebalance.success-msg') : t('rebalance.no-suggestions'),
      hasSuggestions ? '' : t('rebalance.already-balanced')
    )
  } catch (e: any) {
    console.error('[Rebalance] error:', e)
    const msg = e?.message || 'Unexpected error'
    props.showToast('error', t('rebalance.error-title'), String(msg))
  } finally {
    loading.value = false
  }
}

/* ============================================================
   Add Entry Dialog for American Stocks / REITs
   ============================================================ */
const DEFAULT_ASSET_SOURCE = 'USER' as const

type AddForm = Omit<AddAmericanStockLedgerRequest, 'eventDate' | 'assetSource'> & { eventDate: Date }

const addVisible = ref(false)
const saving = ref(false)
const rateLoading = ref(false)
const eventTypes = [{ label: 'BUY', value: 'BUY' }, { label: 'SELL', value: 'SELL' }]

const addForm = ref<AddForm>({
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

/* user-edited guards */
const nameDirty = ref(false)
const exchangeDirty = ref(false)

/* validation state */
const triedSubmit = ref(false)
const errors = ref<Record<string, string>>({})

function computeErrors(f = addForm.value) {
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
watch(addForm, () => { errors.value = computeErrors() }, { deep: true })

/* lookup state */
const tickerLookupBusy = ref(false)
const tickerLookupError = ref('')
let debounceHandle: ReturnType<typeof setTimeout> | null = null
let lookupSeq = 0

/* PTAX autofill */
async function autofillExchangeRate(d: Date) {
  if (!(d instanceof Date) || isNaN(d.getTime())) return
  rateLoading.value = true
  try {
    const rate = await ExchangeRateService.usdToBrlOn(d)
    if (rate) {
      addForm.value.exchangeRate = Number(rate.toFixed(4))
      toast.add({ severity: 'info', summary: 'PTAX rate applied', detail: `USD→BRL ${rate.toFixed(4)}`, life: 1500 })
    }
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'Rate fetch failed', detail: e?.message ?? 'Network error', life: 2200 })
  } finally { rateLoading.value = false }
}
watch(() => addForm.value.eventDate, (d) => { if (d instanceof Date) autofillExchangeRate(d) })

/* Ticker lookup */
function sanitizeTicker(t: string): string {
  return (t || '').toUpperCase().replace(/[^A-Z0-9.\-]/g, '')
}
function onTickerInput() {
  addForm.value.ticker = sanitizeTicker(addForm.value.ticker)
  tickerLookupError.value = ''
  if (debounceHandle) clearTimeout(debounceHandle)
  if ((addForm.value.ticker || '').length >= 3) debounceHandle = setTimeout(triggerLookupNow, 280)
}
function triggerLookupNow() {
  if (debounceHandle) { clearTimeout(debounceHandle); debounceHandle = null }
  const t = sanitizeTicker(addForm.value.ticker)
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
      if (!nameDirty.value || !addForm.value.name) addForm.value.name = info.name ?? ''
      if (!exchangeDirty.value || !addForm.value.exchange) addForm.value.exchange = info.exchange ?? ''
    } else {
      if (!nameDirty.value) addForm.value.name = ''
      if (!exchangeDirty.value) addForm.value.exchange = ''
    }
  } catch {
    if (mySeq === lookupSeq) tickerLookupError.value = 'Lookup failed'
  } finally {
    if (mySeq === lookupSeq) tickerLookupBusy.value = false
  }
}

/* edits */
function onNameInput(e: any) {
  nameDirty.value = true
  addForm.value.name = e?.target?.value ?? addForm.value.name
}
function onExchangeInput(e: any) {
  exchangeDirty.value = true
  addForm.value.exchange = e?.target?.value ?? addForm.value.exchange
}
function onCurrencyUpper(which: 'from' | 'to' | 'other') {
  if (which === 'from') addForm.value.fromCurrency = (addForm.value.fromCurrency || '').toUpperCase()
  else if (which === 'to') addForm.value.toCurrency = (addForm.value.toCurrency || '').toUpperCase()
  else addForm.value.otherCostsCurrency = (addForm.value.otherCostsCurrency || '').toUpperCase()
}

/** Open Add Entry dialog with pre-filled data from suggestion */
function openAddEntry(suggestion: SuggestionRow) {
  const pid = selectedId.value
  if (!pid) {
    props.showToast('warn', 'Portfolio required', 'Please select a portfolio first.')
    return
  }

  // Pre-fill form with suggestion data
  addForm.value = {
    portfolioId: pid,
    name: '', // Will be auto-filled by ticker lookup
    ticker: suggestion.ticker || '',
    broker: '', // User needs to fill
    exchange: '', // Will be auto-filled by ticker lookup
    eventDate: new Date(), // Today
    purchasePrice: suggestion.currentPrice || 0,
    quantity: suggestion.shares || 1,
    eventType: 'BUY',
    fromCurrency: 'BRL',
    toCurrency: 'USD',
    exchangeRate: suggestion.usdBrlRate || usdBrlToday.value || 0,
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

  // Trigger ticker lookup to fill name and exchange
  if (addForm.value.ticker) {
    triggerLookupNow()
  }

  // Auto-fill exchange rate from PTAX if not already set
  if (!addForm.value.exchangeRate || addForm.value.exchangeRate <= 0) {
    autofillExchangeRate(addForm.value.eventDate)
  }
}

/** Open Sell Entry dialog with pre-filled data from suggestion */
function openSellEntry(suggestion: SuggestionRow) {
  const pid = selectedId.value
  if (!pid) {
    props.showToast('warn', 'Portfolio required', 'Please select a portfolio first.')
    return
  }

  // Pre-fill form with suggestion data for SELL
  addForm.value = {
    portfolioId: pid,
    name: '', // Will be auto-filled by ticker lookup
    ticker: suggestion.ticker || '',
    broker: '', // User needs to fill
    exchange: '', // Will be auto-filled by ticker lookup
    eventDate: new Date(), // Today
    purchasePrice: suggestion.currentPrice || 0,
    quantity: suggestion.shares || 1,
    eventType: 'SELL', // Key difference: SELL instead of BUY
    fromCurrency: 'BRL',
    toCurrency: 'USD',
    exchangeRate: suggestion.usdBrlRate || usdBrlToday.value || 0,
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

  // Trigger ticker lookup to fill name and exchange
  if (addForm.value.ticker) {
    triggerLookupNow()
  }

  // Auto-fill exchange rate from PTAX if not already set
  if (!addForm.value.exchangeRate || addForm.value.exchangeRate <= 0) {
    autofillExchangeRate(addForm.value.eventDate)
  }
}

/* Save entry */
async function submitAddEntry() {
  triedSubmit.value = true
  errors.value = computeErrors()
  if (!isValid.value) {
    toast.add({ severity: 'warn', summary: 'Please fix the highlighted fields', life: 2200 })
    return
  }
  try {
    const pid = selectedId.value
    if (!pid) {
      toast.add({ severity: 'warn', summary: 'Portfolio required', detail: 'Provide a portfolioId to add entries.', life: 2500 })
      return
    }
    saving.value = true
    const oc = Number(addForm.value.otherCosts || 0)
    let occ = (addForm.value.otherCostsCurrency || '').trim()
    if (oc <= 0) occ = ''
    else if (!occ) occ = 'USD'
    const payload: AddAmericanStockLedgerRequest = {
      ...addForm.value,
      portfolioId: pid,
      eventDate: addForm.value.eventDate.toISOString(),
      otherCostsCurrency: occ,
      otherCosts: oc,
      assetSource: DEFAULT_ASSET_SOURCE,
    }
    await AmericanStockService.add(payload)
    toast.add({ severity: 'success', summary: 'Entry added', life: 1600 })
    // Fire-and-forget: sync BUY to budget as Saving / Asset Building
    if (addForm.value.eventType === 'BUY') {
      recordAssetPurchase({
        amountBrl: Number(addForm.value.quantity || 0) * Number(addForm.value.purchasePrice || 0) * Number(addForm.value.exchangeRate || 0),
        date: addForm.value.eventDate,
        description: addForm.value.ticker,
      })
    }
    addVisible.value = false
  } catch (e: any) {
    console.error('[RebalanceInput] add failed:', e)
    toast.add({ severity: 'error', summary: 'Add failed', detail: e?.message ?? 'Unexpected error', life: 3000 })
  } finally { saving.value = false }
}
</script>

<template>
  <div class="card max-w-3xl mx-auto p-6">
    <FinanceForm @submit="noop" @keydown.enter.prevent>
      <!-- Amount to Add/Withdraw -->
      <div class="mb-4">
        <FinanceLabel>{{ t('rebalance.amount-label') }}</FinanceLabel>
        <div class="text-sm text-gray-600 dark:text-gray-400 mb-2">
          {{ t('rebalance.amount-help') }}
        </div>
        <input
          type="text"
          inputmode="decimal"
          :value="amountText"
          @input="amountText = ($event.target as HTMLInputElement).value"
          @blur="onAmountBlur($event as FocusEvent)"
          @focus="selectAll($event as FocusEvent)"
          :disabled="props.readonly"
          class="p-inputtext w-full"
        />
      </div>

      <!-- Brazilian Account Balance -->
      <div class="mb-4">
        <FinanceLabel>{{ t('rebalance.br-balance-label') }}</FinanceLabel>
        <input
          type="text"
          inputmode="decimal"
          :value="brBalanceText"
          @input="brBalanceText = ($event.target as HTMLInputElement).value"
          @blur="onBrBlur($event as FocusEvent)"
          @focus="selectAll($event as FocusEvent)"
          :disabled="props.readonly"
          class="p-inputtext w-full"
        />
      </div>

      <!-- US Dollars Account Balance -->
      <div class="mb-4">
        <FinanceLabel>{{ t('rebalance.usd-balance-label') }}</FinanceLabel>
        <input
          type="text"
          inputmode="decimal"
          :value="usdBalanceText"
          @input="usdBalanceText = ($event.target as HTMLInputElement).value"
          @blur="onUsdBlur($event as FocusEvent)"
          @focus="selectAll($event as FocusEvent)"
          :disabled="props.readonly"
          class="p-inputtext w-full"
        />
      </div>

      <!-- Save Costs Toggle -->
      <div class="mb-4">
        <div class="flex items-center gap-3">
          <FinanceToggle v-model="saveCosts" />
          <div class="cursor-pointer" @click="saveCosts = !saveCosts">
            <span class="font-medium">{{ t('rebalance.save-costs-label') }}</span>
            <span class="block text-sm text-gray-500 dark:text-gray-400">{{ t('rebalance.save-costs-help') }}</span>
          </div>
        </div>

        <!-- Per-type asset limit sliders (shown when Save Costs is ON) -->
        <div v-if="saveCosts" class="mt-4 p-4 bg-surface-100 dark:bg-surface-800 rounded-lg space-y-4">
          <p class="text-sm text-gray-600 dark:text-gray-400 mb-3">
            {{ t('rebalance.save-costs-limits-help') }}
          </p>

          <!-- Brazilian Stocks Limit -->
          <div class="flex items-center gap-4">
            <span class="w-32 text-sm font-medium">BR Stocks</span>
            <FinanceRatingAssets :modelValue="limitBrStocks" @update:modelValue="limitBrStocks = $event || 1" />
          </div>

          <!-- FII Limit -->
          <div class="flex items-center gap-4">
            <span class="w-32 text-sm font-medium">FIIs</span>
            <FinanceRatingAssets :modelValue="limitFii" @update:modelValue="limitFii = $event || 1" />
          </div>

          <!-- US Stocks Limit -->
          <div class="flex items-center gap-4">
            <span class="w-32 text-sm font-medium">US Stocks</span>
            <FinanceRatingAssets :modelValue="limitUsStocks" @update:modelValue="limitUsStocks = $event || 1" />
          </div>

          <!-- REIT Limit -->
          <div class="flex items-center gap-4">
            <span class="w-32 text-sm font-medium">REITs</span>
            <FinanceRatingAssets :modelValue="limitReit" @update:modelValue="limitReit = $event || 1" />
          </div>
        </div>
      </div>

      <!-- Manual Fixed Income Prices Toggle -->
      <div class="mb-4" v-if="fiPriceList.length > 0">
        <div class="flex items-center gap-3">
          <FinanceToggle v-model="useManualFiPrices" />
          <div class="cursor-pointer" @click="useManualFiPrices = !useManualFiPrices">
            <span class="font-medium">{{ t('rebalance.manual-fi-prices-label') }}</span>
            <span class="block text-sm text-gray-500 dark:text-gray-400">{{ t('rebalance.manual-fi-prices-help') }}</span>
          </div>
        </div>

        <div v-if="useManualFiPrices" class="mt-4 p-4 bg-surface-100 dark:bg-surface-800 rounded-lg space-y-3">
          <p class="text-sm text-gray-600 dark:text-gray-400 mb-2">
            {{ t('rebalance.manual-fi-prices-hint') }}
          </p>
          <div v-for="fi in fiPriceList" :key="fi.key" class="flex items-center gap-4">
            <span class="w-40 text-sm font-medium">{{ fi.label }}</span>
            <input
              type="text"
              inputmode="decimal"
              :value="manualFiTexts[fi.key] ?? ''"
              @input="manualFiTexts[fi.key] = ($event.target as HTMLInputElement).value"
              @blur="onFiPriceBlur(fi.key, $event as FocusEvent)"
              @focus="selectAll($event as FocusEvent)"
              placeholder="0.00"
              class="p-inputtext w-40"
            />
          </div>
        </div>
      </div>

      <!-- Rebalance Mode Indicator -->
      <div class="mb-4 p-4 rounded-lg border" :class="{
        'bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800': rebalanceModeDisplay.color === 'green',
        'bg-blue-50 border-blue-200 dark:bg-blue-900/20 dark:border-blue-800': rebalanceModeDisplay.color === 'blue',
        'bg-orange-50 border-orange-200 dark:bg-orange-900/20 dark:border-orange-800': rebalanceModeDisplay.color === 'orange'
      }">
        <div class="flex items-center gap-2">
          <i :class="['pi', rebalanceModeDisplay.icon, {
            'text-green-600 dark:text-green-400': rebalanceModeDisplay.color === 'green',
            'text-blue-600 dark:text-blue-400': rebalanceModeDisplay.color === 'blue',
            'text-orange-600 dark:text-orange-400': rebalanceModeDisplay.color === 'orange'
          }]"></i>
          <span class="font-medium" :class="{
            'text-green-800 dark:text-green-200': rebalanceModeDisplay.color === 'green',
            'text-blue-800 dark:text-blue-200': rebalanceModeDisplay.color === 'blue',
            'text-orange-800 dark:text-orange-200': rebalanceModeDisplay.color === 'orange'
          }">{{ t('rebalance.mode-label') }}:</span>
          <span :class="{
            'text-green-700 dark:text-green-300': rebalanceModeDisplay.color === 'green',
            'text-blue-700 dark:text-blue-300': rebalanceModeDisplay.color === 'blue',
            'text-orange-700 dark:text-orange-300': rebalanceModeDisplay.color === 'orange'
          }">{{ rebalanceModeDisplay.label }}</span>
        </div>
        <div class="mt-1 text-sm" :class="{
          'text-green-600 dark:text-green-400': rebalanceModeDisplay.color === 'green',
          'text-blue-600 dark:text-blue-400': rebalanceModeDisplay.color === 'blue',
          'text-orange-600 dark:text-orange-400': rebalanceModeDisplay.color === 'orange'
        }">
          {{ t(`rebalance.mode-${rebalanceMode.toLowerCase()}-description`) }}
        </div>
      </div>

      <!-- Submit Button -->
      <div class="flex justify-end mt-6">
        <FinanceButton type="button" :disabled="loading" @click="onSubmit">
          {{ loading ? t('rebalance.calculating') : t('rebalance.rebalance-btn') }}
        </FinanceButton>
      </div>
    </FinanceForm>

    <!-- Macro Allocation Summary (always shown when data available) -->
    <div v-if="macroAllocationData.length > 0" class="mt-8">
      <h3 class="text-xl font-semibold mb-4">{{ t('rebalance.macro-allocation') }}</h3>
      <MacroAllocationTable
        :data="macroAllocationData"
        :isDeposit="isDeposit"
        :totalAfterEvent="totalAfterEvent"
      />
    </div>

    <!-- Asset-Level Suggestions -->
    <div v-if="rebalanceSuggestions.length > 0" class="mt-8">
      <h3 class="text-xl font-semibold mb-4">{{ t('rebalance.asset-suggestions') }}</h3>
      <AssetSuggestionPerType
        :data="rebalanceSuggestions"
        @update="rebalanceSuggestions = $event"
        @addEntry="openAddEntry"
        @sellEntry="openSellEntry"
      />
    </div>

    <Toast />

    <!-- Add/Sell American Stock Entry Dialog -->
    <Dialog
      v-model:visible="addVisible"
      :header="addForm.eventType === 'SELL' ? 'Sell American Stock Entry' : 'Add American Stock Entry'"
      modal
      :style="{ width: '36rem' }"
      @keydown.enter.prevent="submitAddEntry"
    >
      <div class="grid grid-cols-2 gap-3">
        <div class="col-span-2">
          <label class="block text-sm mb-1">Name</label>
          <InputText :modelValue="addForm.name" placeholder="Auto-filled by ticker (if known)" @input="onNameInput" class="w-full" />
          <small class="text-muted-color block mt-1">Auto-filled from ticker (if available)</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Ticker <span class="text-red-500">*</span></label>
          <InputText v-model="addForm.ticker" class="uppercase w-full" placeholder="JNJ" :invalid="triedSubmit && !!errors.ticker"
                     @input="onTickerInput" @blur="triggerLookupNow" />
          <small v-if="tickerLookupBusy" class="text-muted-color block mt-1">Looking up…</small>
          <small v-if="tickerLookupError" class="text-red-500 block mt-1">{{ tickerLookupError }}</small>
          <small v-if="triedSubmit && errors.ticker" class="text-red-500 block mt-1">{{ errors.ticker }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Date <span class="text-red-500">*</span></label>
          <Calendar v-model="addForm.eventDate" dateFormat="yy-mm-dd" showIcon :invalid="triedSubmit && !!errors.eventDate"
                    :pt="{ root:{ class:'w-full' }, input:{ class:'w-full' } }" />
          <small v-if="triedSubmit && errors.eventDate" class="text-red-500 block mt-1">{{ errors.eventDate }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Event <span class="text-red-500">*</span></label>
          <Dropdown v-model="addForm.eventType" :options="eventTypes" optionLabel="label" optionValue="value" :invalid="triedSubmit && !!errors.eventType" class="w-full" />
          <small v-if="triedSubmit && errors.eventType" class="text-red-500 block mt-1">{{ errors.eventType }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Quantity <span class="text-red-500">*</span></label>
          <InputNumber
            v-model="addForm.quantity"
            mode="decimal"
            :min="0.01"
            :step="0.01"
            :useGrouping="false"
            :minFractionDigits="2"
            :maxFractionDigits="4"
            showButtons
            buttonLayout="horizontal"
            :invalid="triedSubmit && !!errors.quantity"
            :pt="{
              root: { class: 'flex' },
              input: { class: 'flex-1 min-w-0 text-right' },
              incrementbutton: { class: 'w-8' },
              decrementbutton: { class: 'w-8' }
            }"
          >
            <template #incrementbuttonicon><span class="pi pi-plus" /></template>
            <template #decrementbuttonicon><span class="pi pi-minus" /></template>
          </InputNumber>
          <small v-if="triedSubmit && errors.quantity" class="text-red-500 block mt-1">{{ errors.quantity }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Purchase price</label>
          <InputNumber v-model="addForm.purchasePrice" mode="decimal" :min="0" :useGrouping="false" :allowEmpty="true"
                       :step="0.01" :minFractionDigits="2" :maxFractionDigits="2" :invalid="triedSubmit && !!errors.purchasePrice" class="w-full" />
          <small v-if="triedSubmit && errors.purchasePrice" class="text-red-500 block mt-1">{{ errors.purchasePrice }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">From currency <span class="text-red-500">*</span></label>
          <InputText v-model="addForm.fromCurrency" placeholder="BRL" @input="onCurrencyUpper('from')" :invalid="triedSubmit && !!errors.fromCurrency" class="w-full" />
          <small v-if="triedSubmit && errors.fromCurrency" class="text-red-500 block mt-1">{{ errors.fromCurrency }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">To currency <span class="text-red-500">*</span></label>
          <InputText v-model="addForm.toCurrency" placeholder="USD" @input="onCurrencyUpper('to')" :invalid="triedSubmit && !!errors.toCurrency" class="w-full" />
          <small v-if="triedSubmit && errors.toCurrency" class="text-red-500 block mt-1">{{ errors.toCurrency }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Exchange rate <span class="text-red-500">*</span></label>
          <InputNumber v-model="addForm.exchangeRate" :min="0" :useGrouping="false" :step="0.0001" :minFractionDigits="2"
                       :maxFractionDigits="6" :invalid="triedSubmit && !!errors.exchangeRate" class="w-full" />
          <small class="text-muted-color block mt-1">Auto-filled from PTAX by date</small>
          <small v-if="triedSubmit && errors.exchangeRate" class="text-red-500 block mt-1">{{ errors.exchangeRate }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Broker <span class="text-red-500">*</span></label>
          <InputText v-model="addForm.broker" placeholder="TD Ameritrade" :invalid="triedSubmit && !!errors.broker" class="w-full" />
          <small v-if="triedSubmit && errors.broker" class="text-red-500 block mt-1">{{ errors.broker }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Exchange <span class="text-red-500">*</span></label>
          <InputText :modelValue="addForm.exchange" placeholder="NYSE/NASDAQ" @input="onExchangeInput" :invalid="triedSubmit && !!errors.exchange" class="w-full" />
          <small class="text-muted-color block mt-1">Auto-filled from ticker (if available)</small>
          <small v-if="triedSubmit && errors.exchange" class="text-red-500 block mt-1">{{ errors.exchange }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Other costs</label>
          <InputNumber v-model="addForm.otherCosts" :min="0" :useGrouping="false" mode="decimal" :step="0.01"
                       :minFractionDigits="2" :maxFractionDigits="2" :invalid="triedSubmit && !!errors.otherCosts" class="w-full" />
          <small v-if="triedSubmit && errors.otherCosts" class="text-red-500 block mt-1">{{ errors.otherCosts }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">Costs currency</label>
          <InputText v-model="addForm.otherCostsCurrency" placeholder="(leave empty if 0)"
                     @input="onCurrencyUpper('other')" :invalid="triedSubmit && !!errors.otherCostsCurrency" class="w-full" />
          <small v-if="triedSubmit && errors.otherCostsCurrency" class="text-red-500 block mt-1">{{ errors.otherCostsCurrency }}</small>
        </div>
      </div>

      <template #footer>
        <div class="flex items-center justify-between w-full">
          <Button type="button" label="Get rate" icon="pi pi-refresh" :loading="rateLoading" @click="autofillExchangeRate(addForm.eventDate)" />
          <div class="space-x-2">
            <Button label="Cancel" text @click="addVisible=false" />
            <Button label="Save" icon="pi pi-check" :loading="saving" @click="submitAddEntry()" />
          </div>
        </div>
      </template>
    </Dialog>
  </div>
</template>
