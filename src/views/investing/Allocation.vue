<template>
  <div
    class="p-3 sm:p-4 md:p-6 rounded-xl mt-4 sm:mt-6 md:mt-8"
    :style="{ backgroundColor: 'var(--surface-card)', color: 'var(--text-color)' }"
  >
    <!-- Portfolio selector -->
    <FinancePortfolioSelector class="mb-2 sm:mb-4" @change="onPortfolioChanged" />

    <h3 class="text-xl sm:text-2xl font-semibold mb-1 sm:mb-2">{{ t('macro-allocation.title') }}</h3>
    <p class="text-muted-color text-sm sm:text-base mb-4 sm:mb-6">{{ t('macro-allocation.description') }}</p>

    <!-- Guard: require a selection -->
    <div v-if="!pf.ready" class="text-muted-color">{{ t('macro-allocation.loading') }}</div>
    <div v-else-if="!selectedId" class="text-muted-color">{{ t('macro-allocation.select-portfolio') }}</div>
    <div v-else-if="loading" class="text-muted-color">{{ t('macro-allocation.loading') }}</div>

    <div v-else>
      <!-- Allocation table with progress bars -->
      <div>

          <!-- MOBILE: Stacked cards (below md) -->
          <div class="md:hidden space-y-3">
            <div
              v-for="at in visibleAssetTypes"
              :key="at.key"
              class="p-3 rounded-lg border"
              :style="{ borderColor: 'var(--surface-border)' }"
            >
              <!-- Row 1: Asset type name + Actions -->
              <div class="flex justify-between items-center mb-2">
                <div class="font-medium text-sm">{{ t(`macro-allocation.types.${at.i18nKey}`) }}</div>
                <div class="flex gap-1">
                  <template v-if="editingKey === at.key">
                    <button class="p-1.5 rounded hover:bg-green-100 text-green-600" @click="saveEdit(at.key)">
                      <i class="pi pi-check text-sm"></i>
                    </button>
                    <button class="p-1.5 rounded hover:bg-gray-100 text-gray-600" @click="cancelEdit">
                      <i class="pi pi-times text-sm"></i>
                    </button>
                  </template>
                  <template v-else>
                    <button class="p-1.5 rounded hover:bg-blue-100 text-blue-600" @click="startEdit(at.key)">
                      <i class="pi pi-pencil text-sm"></i>
                    </button>
                  </template>
                </div>
              </div>

              <!-- Row 2: Progress bar (full width) -->
              <div class="relative h-4 mb-2">
                <div class="absolute inset-0 bg-surface-200 rounded-full overflow-hidden">
                  <div
                    class="h-full transition-all rounded-full"
                    :class="getAllocationBarClass(getCurrentPct(at.assetType), getTargetFraction(at.key))"
                    :style="{ width: getBarWidth(getCurrentPct(at.assetType), getTargetFraction(at.key)) }"
                  ></div>
                </div>
                <div
                  v-if="getTargetFraction(at.key) > 0"
                  class="absolute top-0 bottom-0 w-0.5 border-l-2 border-dotted border-surface-500 z-10 transition-all"
                  :style="{ left: getTargetMarkerPosition(getTargetFraction(at.key)) }"
                ></div>
              </div>

              <!-- Row 3: Current | Target | Gap -->
              <div class="flex justify-between text-xs">
                <span>{{ t('macro-allocation.current') }}: {{ formatPct(getCurrentPct(at.assetType)) }}</span>
                <span>
                  {{ t('macro-allocation.target') }}:
                  <template v-if="editingKey === at.key">
                    <input
                      v-model.number="editValue"
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      class="w-14 px-1 py-0.5 border rounded text-center text-xs"
                      :style="{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--surface-border)', color: 'var(--text-color)' }"
                      @keyup.enter="saveEdit(at.key)"
                      @keyup.escape="cancelEdit"
                    />
                  </template>
                  <template v-else>
                    <span class="font-semibold">{{ form[at.key] }}%</span>
                  </template>
                </span>
                <span :class="getGapClass(getCurrentPct(at.assetType), getTargetFraction(at.key))">
                  {{ t('macro-allocation.gap') }}: {{ formatGap(getCurrentPct(at.assetType), getTargetFraction(at.key)) }}
                </span>
              </div>
            </div>
          </div>

          <!-- DESKTOP: Table (md and above) -->
          <table class="w-full hidden md:table">
            <thead>
              <tr class="text-left text-sm text-muted-color border-b" :style="{ borderColor: 'var(--surface-border)' }">
                <th class="py-2 px-2">{{ t('macro-allocation.asset-type') }}</th>
                <th class="py-2 px-2" colspan="3">
                  <div class="flex items-center gap-3">
                    <div class="flex-1 text-center">{{ t('macro-allocation.allocation-progress') }}</div>
                    <div class="w-16 text-center">{{ t('macro-allocation.current') }}</div>
                    <div class="w-20 text-center">{{ t('macro-allocation.target') }}</div>
                    <div class="w-16 text-center">{{ t('macro-allocation.gap') }}</div>
                  </div>
                </th>
                <th class="py-2 px-2 text-right">{{ t('macro-allocation.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="at in visibleAssetTypes"
                :key="at.key"
                class="border-b"
                :style="{ borderColor: 'var(--surface-border)' }"
              >
                <td class="py-3 px-2">
                  <div class="font-medium">{{ t(`macro-allocation.types.${at.i18nKey}`) }}</div>
                </td>
                <td class="py-3 px-2" colspan="3">
                  <div class="flex items-center gap-3">
                    <div class="w-full relative h-5">
                      <div class="absolute inset-0 bg-surface-200 rounded-full overflow-hidden">
                        <div
                          class="h-full transition-all rounded-full"
                          :class="getAllocationBarClass(getCurrentPct(at.assetType), getTargetFraction(at.key))"
                          :style="{ width: getBarWidth(getCurrentPct(at.assetType), getTargetFraction(at.key)) }"
                        ></div>
                      </div>
                      <div
                        v-if="getTargetFraction(at.key) > 0"
                        class="absolute top-0 bottom-0 w-0.5 border-l-2 border-dotted border-surface-500 z-10 transition-all"
                        :style="{ left: getTargetMarkerPosition(getTargetFraction(at.key)) }"
                      ></div>
                    </div>
                    <div class="w-16 text-center text-sm">
                      {{ formatPct(getCurrentPct(at.assetType)) }}
                    </div>
                    <div class="w-20 text-center">
                      <template v-if="editingKey === at.key">
                        <input
                          v-model.number="editValue"
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          class="w-16 px-2 py-1 border rounded text-center text-sm"
                          :style="{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--surface-border)', color: 'var(--text-color)' }"
                          @keyup.enter="saveEdit(at.key)"
                          @keyup.escape="cancelEdit"
                        />
                      </template>
                      <template v-else>
                        <span class="text-sm font-semibold">{{ form[at.key] }}%</span>
                      </template>
                    </div>
                    <div class="w-16 text-center">
                      <span class="text-xs" :class="getGapClass(getCurrentPct(at.assetType), getTargetFraction(at.key))">
                        {{ formatGap(getCurrentPct(at.assetType), getTargetFraction(at.key)) }}
                      </span>
                    </div>
                  </div>
                </td>
                <td class="py-3 px-2 text-right">
                  <div class="flex justify-end gap-2">
                    <template v-if="editingKey === at.key">
                      <button
                        class="p-2 rounded hover:bg-green-100 text-green-600"
                        @click="saveEdit(at.key)"
                        v-tooltip.top="t('macro-allocation.save')"
                      >
                        <i class="pi pi-check"></i>
                      </button>
                      <button
                        class="p-2 rounded hover:bg-gray-100 text-gray-600"
                        @click="cancelEdit"
                        v-tooltip.top="t('macro-allocation.cancel')"
                      >
                        <i class="pi pi-times"></i>
                      </button>
                    </template>
                    <template v-else>
                      <button
                        class="p-2 rounded hover:bg-blue-100 text-blue-600"
                        @click="startEdit(at.key)"
                        v-tooltip.top="t('macro-allocation.edit')"
                      >
                        <i class="pi pi-pencil"></i>
                      </button>
                    </template>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

      <!-- Pie charts below the table: side by side on desktop, stacked on mobile -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 mt-3 sm:mt-4">
        <!-- Ideal Allocation pie chart -->
        <div>
          <h4 class="text-sm sm:text-base font-semibold mb-2">{{ t('macro-allocation.ideal-allocation') }}</h4>
          <div v-if="idealPieChartData">
            <FinancePieChart :data="idealPieChartData" :doughnut="true" />
          </div>
          <div v-else class="text-muted-color text-sm py-3">
            {{ t('macro-allocation.no-ideal-data') }}
          </div>
        </div>

        <!-- Current Allocation pie chart -->
        <div>
          <h4 class="text-sm sm:text-base font-semibold mb-2">{{ t('macro-allocation.current-allocation') }}</h4>
          <div v-if="pieChartData">
            <FinancePieChart :data="pieChartData" :doughnut="true" />
          </div>
          <div v-else class="text-muted-color text-sm py-3">
            {{ t('macro-allocation.no-current-data') }}
          </div>
        </div>
      </div>

      <!-- Total Allocation Progress -->
      <FinanceAllocationProgress :value="total" class="mt-2 sm:mt-3" />

      <!-- Notes -->
      <div class="mt-4 sm:mt-6">
        <FinanceInputText v-model="form.Notes" :label="t('macro-allocation.notes')" :disabled="loading" />
      </div>

      <!-- Action buttons -->
      <div class="mt-4 sm:mt-6 flex flex-wrap gap-2">
        <button
          class="px-4 py-2 bg-primary text-white rounded font-medium disabled:opacity-50"
          :disabled="loading || !selectedId"
          @click="submitAllocation"
        >
          {{ t('macro-allocation.save') }}
        </button>

        <button
          type="button"
          class="px-4 py-2 rounded font-medium border border-gray-300 disabled:opacity-50"
          :disabled="loading"
          @click="clearVisibleFields"
        >
          {{ t('macro-allocation.clear') }}
        </button>

        <FinanceCancelButton :disabled="loading" @click="cancelChanges" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'

import FinanceCancelButton from '@/components/button/FinanceCancelButton.vue'
import FinanceInputText from '@/components/input/FinanceInputText.vue'
import FinanceAllocationProgress from '@/components/progress/FinanceAllocationProgress.vue'
import FinancePortfolioSelector from '@/components/dropdown/FinancePortfolioSelector.vue'
import FinancePieChart from '@/components/chart/FinancePieChart.vue'
import { AllocationService } from '@/services/AllocationService'
import AssetRatioService, { type AssetTargetRatio } from '@/services/AssetRatioService'
import { PortfolioService, type AssetLedgerResponse } from '@/services/PortfolioService'
import { FixedIncomeService, type FixedIncomeAsset } from '@/services/FixedIncomeService'
import { CryptoService } from '@/services/CryptoService'
import { ExchangeRateService } from '@/services/ExchangeRateService'
import UserService from '@/services/UserService'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { UsePortfolioSetupStatus } from '@/composables/UsePortfolioSetupStatus'

const { t } = useI18n()

const props = defineProps<{
  showToast: (severity: string, summary: string, detail?: string) => void
}>()

/* ===== Portfolio selection ===== */
const pf = UsePortfolioSelection()
const { portfolios, selectedId } = pf
const setupStatus = UsePortfolioSetupStatus()

const portfolioName = computed(
  () => portfolios.value.find(p => p.id === selectedId.value)?.name ?? ''
)

const onPortfolioChanged = (payload: any) => {
  if (typeof payload === 'string') selectedId.value = payload
  else if (payload && typeof payload === 'object') selectedId.value = payload.id ?? payload.value ?? null
  else selectedId.value = null as any
}

/* ===== Utilities ===== */
function asInt(v: unknown) {
  const n = Math.round(Number(v) || 0)
  return Math.min(100, Math.max(0, n))
}
const DEFAULT_NOTES = 'Buy and hold macro allocation'
const jsonCopy = <T>(x: T): T => JSON.parse(JSON.stringify(x))

/* ===== Form model (UI uses 0..100 percentages) ===== */
interface FormState {
  PrivateEquityAllocation: number
  DirectRealEstateAllocation: number
  FixedIncomeAllocation: number
  AlternativeAssetsAllocation: number
  CashAllocation: number
  FIIAllocation: number
  REITAllocation: number
  HomeStocksAllocation: number
  InternationalStocksAllocation: number
  CryptoAllocation: number
  HomeETFAllocation: number
  InternationalETFAllocation: number
  IncludesInternationalExposure: boolean
  FollowsESGPrinciples: boolean
  Notes: string
}
const blankForm = (): FormState => ({
  PrivateEquityAllocation: 0,
  DirectRealEstateAllocation: 0,
  FixedIncomeAllocation: 0,
  AlternativeAssetsAllocation: 0,
  CashAllocation: 0,
  FIIAllocation: 0,
  REITAllocation: 0,
  HomeStocksAllocation: 0,
  InternationalStocksAllocation: 0,
  CryptoAllocation: 0,
  HomeETFAllocation: 0,
  InternationalETFAllocation: 0,
  IncludesInternationalExposure: false,
  FollowsESGPrinciples: false,
  Notes: DEFAULT_NOTES
})
const form = reactive<FormState>(blankForm())
const lastSaved = ref<FormState>(jsonCopy(form))
const loading = ref(false)

/* ===== Asset Ratios (kept for compatibility) ===== */
const assetRatios = ref<AssetTargetRatio[]>([])

/**
 * Existing rebalance mode for this portfolio. The Macro screen must NOT change it —
 * it's owned by a separate selector. We load it and send it back untouched on save,
 * otherwise the save would reset it to "MacroOnly".
 */
const rebalanceMode = ref<'AssetAllocation' | 'SectorAllocation' | 'MacroOnly'>('MacroOnly')

/* ===== Actual holdings (drive the "current allocation" chart) ===== */
const holdingsPortfolio = ref<any | null>(null)
const holdingsFi = ref<FixedIncomeAsset[]>([])
const holdingsCrypto = ref<AssetLedgerResponse[]>([])
const holdingsFx = ref<number>(0)
const numv = (v: unknown, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d }

/* ===== Visible Asset Types ===== */
interface VisibleAssetType {
  key: keyof FormState
  i18nKey: string
  assetType: string // Backend asset type for matching ratios
  color: string     // Pie chart color
}

const visibleAssetTypes: VisibleAssetType[] = [
  { key: 'FixedIncomeAllocation', i18nKey: 'fixed-income', assetType: 'FixedIncome', color: '#42A5F5' },
  { key: 'FIIAllocation', i18nKey: 'fii', assetType: 'FII', color: '#66BB6A' },
  { key: 'REITAllocation', i18nKey: 'reit', assetType: 'REIT', color: '#FFA726' },
  { key: 'HomeStocksAllocation', i18nKey: 'brazilian-stocks', assetType: 'HomeStocks', color: '#AB47BC' },
  { key: 'InternationalStocksAllocation', i18nKey: 'american-stocks', assetType: 'InternationalStocks', color: '#29B6F6' },
  { key: 'CryptoAllocation', i18nKey: 'crypto', assetType: 'Crypto', color: '#F7931A' }
]

/* ===== Fractions <-> Percentages ===== */
const toPct = (f: number | null | undefined) => asInt((Number(f) || 0) * 100)
const toFrac = (p: number) => Number((Math.max(0, Math.min(100, p)) / 100).toFixed(4))

/* ===== Current Allocation (from ACTUAL holdings, in BRL fractions 0..1) =====
 * Keyed by the macro assetType used in visibleAssetTypes:
 * HomeStocks, FII, FixedIncome, InternationalStocks, REIT, Crypto.
 */
const currentAllocationByType = computed<Record<string, number>>(() => {
  const p = holdingsPortfolio.value
  const fx = numv(holdingsFx.value, 0)

  const usToBrl = (r: any): number => {
    const usd = numv(r?.totalCurrentValue) || numv(r?.quantity) * numv(r?.currentPrice)
    const rowFx = numv(r?.currentExchangeRate) || numv(r?.averageExchangeRate)
    const rate = fx > 0 ? fx : rowFx
    return rate > 0 ? usd * rate : 0
  }
  const brValue = (r: any): number => numv(r?.totalCurrentValue) || numv(r?.quantity) * numv(r?.currentPrice)

  const brAll = Array.isArray(p?.brazilianStockSummaries) ? p.brazilianStockSummaries.filter((r: any) => numv(r?.quantity) > 0) : []
  const usAll = Array.isArray(p?.americanStockSummaries) ? p.americanStockSummaries.filter((r: any) => numv(r?.quantity) > 0) : []

  const vals: Record<string, number> = {
    HomeStocks: brAll.filter((r: any) => (r?.assetType || '').toLowerCase() !== 'fii').reduce((s: number, r: any) => s + brValue(r), 0),
    FII: brAll.filter((r: any) => (r?.assetType || '').toLowerCase() === 'fii').reduce((s: number, r: any) => s + brValue(r), 0),
    InternationalStocks: usAll.filter((r: any) => (r?.assetType || '').toLowerCase() !== 'reit').reduce((s: number, r: any) => s + usToBrl(r), 0),
    REIT: usAll.filter((r: any) => (r?.assetType || '').toLowerCase() === 'reit').reduce((s: number, r: any) => s + usToBrl(r), 0),
    FixedIncome: (holdingsFi.value || []).reduce((s: number, r: any) => s + (numv(r?.quantity) > 0 ? numv(r?.currentValue) : 0), 0),
    Crypto: (holdingsCrypto.value || []).filter((r: any) => numv(r?.quantity) > 0).reduce((s: number, r: any) => s + usToBrl(r), 0),
  }

  const total = Object.values(vals).reduce((s, v) => s + v, 0)
  const result: Record<string, number> = {}
  if (total > 0) {
    for (const [k, v] of Object.entries(vals)) result[k] = v / total
  }
  return result
})

/**
 * Map backend assetType values to our macro allocation types.
 * Fixed income ratios may come as various forms.
 */
function normalizeAssetTypeForMacro(assetType: string): string | null {
  const lower = (assetType || '').toLowerCase()
  if (lower === 'homestocks' || lower === 'stock') return 'HomeStocks'
  if (lower === 'internationalstocks') return 'InternationalStocks'
  if (lower === 'fii') return 'FII'
  if (lower === 'reit') return 'REIT'
  if (lower === 'crypto' || lower === 'cryptocurrency') return 'Crypto'
  if (lower.includes('fixedincome') || lower === 'fixed-income') return 'FixedIncome'
  return null
}

function getCurrentPct(assetType: string): number {
  return currentAllocationByType.value[assetType] || 0
}

function getTargetFraction(key: keyof FormState): number {
  return (form[key] as number || 0) / 100
}

/* ===== Progress Bar Helpers ===== */
const getAllocationBarClass = (current: number, target: number): string => {
  if (target === 0) return 'bg-gray-400'
  const ratio = target > 0 ? current / target : 0
  if (ratio >= 0.95 && ratio <= 1.05) return 'bg-yellow-400' // Near-perfect
  if (ratio < 0.95) return 'bg-green-400' // Under-allocated: room to add
  return 'bg-red-400' // Over-allocated: concentrated
}

const getBarWidth = (current: number, target: number): string => {
  if (target === 0) {
    return current > 0 ? `${Math.min(current * 100 * 3, 100)}%` : '0%'
  }
  // Target at 75% position, current scales relative to target
  const ratio = current / target
  const widthPct = ratio * 75
  return `${Math.min(widthPct, 100)}%`
}

const getTargetMarkerPosition = (target: number): string => {
  if (target === 0) return '0%'
  return '75%' // Fixed 3rd quartile position
}

const formatPct = (ratio: number): string => {
  return `${(ratio * 100).toFixed(1)}%`
}

const formatGap = (current: number, target: number): string => {
  const gap = (target - current) * 100
  const sign = gap >= 0 ? '+' : ''
  return `${sign}${gap.toFixed(1)}%`
}

const getGapClass = (current: number, target: number): string => {
  const gap = target - current
  if (Math.abs(gap) < 0.005) return 'text-yellow-600' // Near-perfect
  if (gap > 0) return 'text-green-600' // Under-allocated
  return 'text-red-600' // Over-allocated
}

/* ===== Inline Edit ===== */
const editingKey = ref<keyof FormState | null>(null)
const editValue = ref(0)

function startEdit(key: keyof FormState) {
  editingKey.value = key
  editValue.value = form[key] as number
}

function cancelEdit() {
  editingKey.value = null
  editValue.value = 0
}

function saveEdit(key: keyof FormState) {
  const v = asInt(editValue.value)
  ;(form as any)[key] = v
  editingKey.value = null
  editValue.value = 0
}

/* ===== Pie Charts ===== */
const idealPieChartData = computed(() => {
  const labels: string[] = []
  const values: number[] = []
  const backgroundColors: string[] = []

  for (const at of visibleAssetTypes) {
    const targetPct = (form[at.key] as number) || 0
    if (targetPct > 0) {
      labels.push(t(`macro-allocation.types.${at.i18nKey}`))
      values.push(targetPct)
      backgroundColors.push(at.color)
    }
  }

  if (labels.length === 0) return null
  return { labels, values, backgroundColors }
})

const pieChartData = computed(() => {
  const labels: string[] = []
  const values: number[] = []
  const backgroundColors: string[] = []

  for (const at of visibleAssetTypes) {
    const currentPct = getCurrentPct(at.assetType) * 100
    if (currentPct > 0.01) {
      labels.push(t(`macro-allocation.types.${at.i18nKey}`))
      values.push(currentPct)
      backgroundColors.push(at.color)
    }
  }

  if (labels.length === 0) return null
  return { labels, values, backgroundColors }
})

/* ===== Total (only visible fields count) ===== */
const total = computed(() => {
  let sum = 0
  for (const at of visibleAssetTypes) {
    sum += (form[at.key] as number) || 0
  }
  return Math.round(sum)
})

/* ===== Data Loading ===== */
async function loadAllocation(id: string) {
  loading.value = true
  try {
    const [res, ratiosResult, holdings, fiList, cryptoList, fx] = await Promise.all([
      AllocationService.getAllocation(id),
      AssetRatioService.queryAssetTargetRatios(id),
      PortfolioService.getAssets(UserService.ownerId, id).catch(() => null),
      FixedIncomeService.list(id).catch(() => [] as FixedIncomeAsset[]),
      CryptoService.list(id).catch(() => [] as AssetLedgerResponse[]),
      ExchangeRateService.usdToBrlOn(new Date()).catch(() => 0),
    ])

    assetRatios.value = ratiosResult
    holdingsPortfolio.value = holdings
    holdingsFi.value = fiList || []
    holdingsCrypto.value = cryptoList || []
    holdingsFx.value = typeof fx === 'number' && isFinite(fx) ? fx : 0

    const m = res?.macroAllocation
    // Preserve the portfolio's rebalance mode (owned elsewhere) so save doesn't reset it.
    rebalanceMode.value = (m?.rebalanceMode as any) ?? 'MacroOnly'
    if (!m) {
      Object.assign(form, blankForm())
      lastSaved.value = jsonCopy(form)
      return
    }
    Object.assign(form, {
      PrivateEquityAllocation:          toPct(m.privateEquityAllocation),
      DirectRealEstateAllocation:       toPct(m.directRealEstateAllocation),
      FixedIncomeAllocation:            toPct(m.fixedIncomeAllocation),
      AlternativeAssetsAllocation:      toPct(m.alternativeAssetsAllocation),
      CashAllocation:                   toPct(m.cashAllocation),
      FIIAllocation:                    toPct(m.fiiAllocation),
      REITAllocation:                   toPct(m.reitAllocation),
      HomeStocksAllocation:             toPct(m.homeStocksAllocation),
      InternationalStocksAllocation:    toPct(m.internationalStocksAllocation),
      CryptoAllocation:                 toPct(m.cryptoAllocation),
      HomeETFAllocation:                toPct(m.homeETFAllocation),
      InternationalETFAllocation:       toPct(m.internationalETFAllocation),
      IncludesInternationalExposure:    !!m.includesInternationalExposure,
      FollowsESGPrinciples:             !!m.followsESGPrinciples,
      Notes:                            m.notes ?? DEFAULT_NOTES
    } as FormState)
    lastSaved.value = jsonCopy(form)
  } catch (err) {
    console.error('[Allocation] load failed:', err)
    props.showToast?.('error', 'Load failed', 'Could not load allocation for the selected portfolio.')
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await pf.whenReady()
  if (selectedId.value) await loadAllocation(selectedId.value)
})

watch(
  () => selectedId.value,
  async (id) => {
    if (!pf.ready.value) return
    if (id) await loadAllocation(id)
    else {
      Object.assign(form, blankForm())
      lastSaved.value = jsonCopy(form)
      assetRatios.value = []
      holdingsPortfolio.value = null
      holdingsFi.value = []
      holdingsCrypto.value = []
    }
  }
)

/* ===== UI Helpers ===== */
function clearVisibleFields() {
  for (const at of visibleAssetTypes) {
    ;(form as any)[at.key] = 0
  }
}

function cancelChanges() {
  Object.assign(form, jsonCopy(lastSaved.value))
}

/* ===== Save (send FRACTIONS, hidden fields as 0) ===== */
async function submitAllocation() {
  if (!selectedId.value) return
  loading.value = true
  try {
    const payload = {
      portfolioId: selectedId.value,
      // Hidden types → 0
      privateEquityAllocation:       0,
      directRealEstateAllocation:    0,
      alternativeAssetsAllocation:   0,
      cashAllocation:                0,
      homeETFAllocation:             0,
      internationalETFAllocation:    0,
      // Visible types → from form
      fixedIncomeAllocation:         toFrac(form.FixedIncomeAllocation),
      fiiAllocation:                 toFrac(form.FIIAllocation),
      reitAllocation:                toFrac(form.REITAllocation),
      homeStocksAllocation:          toFrac(form.HomeStocksAllocation),
      internationalStocksAllocation: toFrac(form.InternationalStocksAllocation),
      cryptoAllocation:              toFrac(form.CryptoAllocation),
      // Flags
      includesInternationalExposure: form.IncludesInternationalExposure,
      followsESGPrinciples:          form.FollowsESGPrinciples,
      notes:                         form.Notes,
      // Preserve the existing rebalance mode — the Macro screen must not change it
      rebalanceMode:                 rebalanceMode.value
    }
    await AllocationService.saveAllocation(payload as any)
    lastSaved.value = jsonCopy(form)
    await setupStatus.refresh()
    props.showToast?.('success', t('macro-allocation.save-success'))
  } catch (err) {
    console.error('[Allocation] save failed:', err)
    props.showToast?.('error', t('macro-allocation.save-error'))
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
/* let the theme drive colors */
</style>
