<template>
  <div
    class="p-3 sm:p-4 md:p-6 rounded-xl mt-4 sm:mt-6 md:mt-8"
    :style="{ backgroundColor: 'var(--surface-card)', color: 'var(--text-color)' }"
  >
    <FinancePortfolioSelector class="mb-4" @change="onPortfolioChanged" />

    <h3 class="text-xl sm:text-2xl font-semibold mb-1">{{ t('report-rebalance.title') }}</h3>
    <p class="text-muted-color text-sm mb-4">{{ t('report-rebalance.description') }}</p>

    <!-- Guard: composable not ready yet -->
    <div v-if="!ready" class="text-muted-color py-4">{{ t('report-rebalance.loading') }}</div>

    <!-- Guard: no portfolio selected -->
    <div v-else-if="!selectedId" class="text-muted-color py-4">{{ t('report-rebalance.select-portfolio') }}</div>

    <div v-else>

      <!-- ① Loading -->
      <div v-if="loading" class="flex flex-col items-center justify-center py-16 gap-3 text-muted-color">
        <i class="pi pi-spin pi-spinner text-3xl text-primary"></i>
        <span class="text-sm">{{ t('report-rebalance.computing') }}</span>
      </div>

      <!-- ② Error -->
      <div v-else-if="error" class="py-8 text-center">
        <i class="pi pi-exclamation-circle text-3xl mb-2 block text-red-500"></i>
        <p class="text-sm text-muted-color mb-4 max-w-md mx-auto">{{ error }}</p>
        <button
          class="px-4 py-2 rounded bg-primary text-white text-sm flex items-center gap-2 mx-auto"
          @click="run"
        >
          <i class="pi pi-refresh text-xs"></i> {{ t('report-rebalance.refresh') }}
        </button>
      </div>

      <!-- ③ Never ran (idle) — manual trigger fallback -->
      <div v-else-if="!hasRun" class="py-8 text-center text-muted-color">
        <i class="pi pi-chart-bar text-3xl mb-2 block"></i>
        <p class="text-sm mb-4">{{ t('report-rebalance.idle') }}</p>
        <button
          class="px-4 py-2 rounded bg-primary text-white text-sm flex items-center gap-2 mx-auto"
          @click="run"
        >
          <i class="pi pi-play text-xs"></i> {{ t('report-rebalance.run') }}
        </button>
      </div>

      <!-- ④ Results -->
      <template v-else>
        <!-- Status bar -->
        <div class="flex items-center gap-3 mb-4 text-sm text-muted-color">
          <span>USD/BRL: <strong class="text-color">R$ {{ usdRate.toFixed(4) }}</strong></span>
          <span class="opacity-40">|</span>
          <span>{{ t('report-rebalance.simulation-note') }}</span>
          <button class="ml-auto flex items-center gap-1 text-primary hover:underline text-xs" @click="run">
            <i class="pi pi-refresh text-xs"></i> {{ t('report-rebalance.refresh') }}
          </button>
        </div>

        <!-- Balanced portfolio -->
        <div v-if="!suggestions.length" class="text-muted-color py-6 text-center">
          <i class="pi pi-check-circle text-3xl mb-2 block text-green-500"></i>
          {{ t('report-rebalance.no-data') }}
        </div>

        <div v-else>
          <!-- KPI cards -->
          <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
            <div class="p-3 rounded-lg border" :style="{ borderColor: 'var(--surface-border)' }">
              <div class="text-xs text-muted-color mb-1">{{ t('report-rebalance.totals.total-needed') }}</div>
              <div class="text-lg font-bold text-primary">{{ fmt(totalNeeded) }}</div>
            </div>
            <div class="p-3 rounded-lg border" :style="{ borderColor: 'var(--surface-border)' }">
              <div class="text-xs text-muted-color mb-1">{{ t('report-rebalance.totals.sell-total') }}</div>
              <div class="text-lg font-bold text-red-600">{{ fmt(sellTotal) }}</div>
            </div>
            <div class="p-3 rounded-lg border" :style="{ borderColor: 'var(--surface-border)' }">
              <div class="text-xs text-muted-color mb-1">{{ t('report-rebalance.totals.buy-count') }}</div>
              <div class="text-lg font-bold">{{ buySuggestions.length }}</div>
            </div>
            <div class="p-3 rounded-lg border" :style="{ borderColor: 'var(--surface-border)' }">
              <div class="text-xs text-muted-color mb-1">{{ t('report-rebalance.totals.sell-count') }}</div>
              <div class="text-lg font-bold">{{ sellSuggestions.length }}</div>
            </div>
          </div>

          <!-- BUY section -->
          <div v-if="buySuggestions.length" class="mb-6">
            <h4 class="text-base font-semibold mb-2 flex items-center gap-2">
              <span class="inline-block w-3 h-3 rounded-full bg-green-500"></span>
              {{ t('report-rebalance.section.buy') }} ({{ buySuggestions.length }})
            </h4>
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="text-left text-xs text-muted-color border-b" :style="{ borderColor: 'var(--surface-border)' }">
                    <th class="py-2 px-2">{{ t('report-rebalance.headers.asset') }}</th>
                    <th class="py-2 px-2 hidden sm:table-cell">{{ t('report-rebalance.headers.type') }}</th>
                    <th class="py-2 px-2 text-right">{{ t('report-rebalance.headers.current-value') }}</th>
                    <th class="py-2 px-2 text-right hidden md:table-cell">{{ t('report-rebalance.headers.current-pct') }}</th>
                    <th class="py-2 px-2 text-right">{{ t('report-rebalance.headers.suggestion-value') }}</th>
                    <th class="py-2 px-2 text-right hidden md:table-cell">{{ t('report-rebalance.headers.quantity') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <template v-for="(group, assetType) in groupedBuy" :key="assetType">
                    <tr>
                      <td colspan="6" class="py-1 px-2 text-xs font-semibold text-muted-color"
                        :style="{ backgroundColor: 'var(--surface-hover)' }">
                        {{ typeLabel(String(assetType)) }}
                      </td>
                    </tr>
                    <tr v-for="s in group" :key="s.assetName"
                      class="border-b hover:bg-surface-hover" :style="{ borderColor: 'var(--surface-border)' }">
                      <td class="py-2 px-2 font-medium">{{ s.assetName }}</td>
                      <td class="py-2 px-2 text-xs text-muted-color hidden sm:table-cell">{{ typeLabel(s.assetType) }}</td>
                      <td class="py-2 px-2 text-right text-muted-color">{{ fmt(s.currentValue) }}</td>
                      <td class="py-2 px-2 text-right hidden md:table-cell text-muted-color text-xs">{{ pct(s.currentValue) }}</td>
                      <td class="py-2 px-2 text-right font-semibold text-green-600">+{{ fmt(s.suggestionValue || s.investmentValueEstimation) }}</td>
                      <td class="py-2 px-2 text-right hidden md:table-cell">{{ fmtQty(s.suggestionQuantity ?? s.quantity) }}</td>
                    </tr>
                  </template>
                </tbody>
                <tfoot>
                  <tr class="border-t-2 font-bold" :style="{ borderColor: 'var(--surface-border)' }">
                    <td class="py-2 px-2" colspan="4">{{ t('report-rebalance.totals.total-needed') }}</td>
                    <td class="py-2 px-2 text-right text-green-600">+{{ fmt(totalNeeded) }}</td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <!-- SELL section -->
          <div v-if="sellSuggestions.length" class="mb-6">
            <h4 class="text-base font-semibold mb-2 flex items-center gap-2">
              <span class="inline-block w-3 h-3 rounded-full bg-red-500"></span>
              {{ t('report-rebalance.section.sell') }} ({{ sellSuggestions.length }})
            </h4>
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="text-left text-xs text-muted-color border-b" :style="{ borderColor: 'var(--surface-border)' }">
                    <th class="py-2 px-2">{{ t('report-rebalance.headers.asset') }}</th>
                    <th class="py-2 px-2 hidden sm:table-cell">{{ t('report-rebalance.headers.type') }}</th>
                    <th class="py-2 px-2 text-right">{{ t('report-rebalance.headers.current-value') }}</th>
                    <th class="py-2 px-2 text-right hidden md:table-cell">{{ t('report-rebalance.headers.current-pct') }}</th>
                    <th class="py-2 px-2 text-right">{{ t('report-rebalance.headers.suggestion-value') }}</th>
                    <th class="py-2 px-2 text-right hidden md:table-cell">{{ t('report-rebalance.headers.quantity') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <template v-for="(group, assetType) in groupedSell" :key="assetType">
                    <tr>
                      <td colspan="6" class="py-1 px-2 text-xs font-semibold text-muted-color"
                        :style="{ backgroundColor: 'var(--surface-hover)' }">
                        {{ typeLabel(String(assetType)) }}
                      </td>
                    </tr>
                    <tr v-for="s in group" :key="s.assetName"
                      class="border-b hover:bg-surface-hover" :style="{ borderColor: 'var(--surface-border)' }">
                      <td class="py-2 px-2 font-medium">{{ s.assetName }}</td>
                      <td class="py-2 px-2 text-xs text-muted-color hidden sm:table-cell">{{ typeLabel(s.assetType) }}</td>
                      <td class="py-2 px-2 text-right text-muted-color">{{ fmt(s.currentValue) }}</td>
                      <td class="py-2 px-2 text-right hidden md:table-cell text-muted-color text-xs">{{ pct(s.currentValue) }}</td>
                      <td class="py-2 px-2 text-right font-semibold text-red-600">-{{ fmt(s.suggestionValue || s.investmentValueEstimation) }}</td>
                      <td class="py-2 px-2 text-right hidden md:table-cell">{{ fmtQty(s.suggestionQuantity ?? s.quantity) }}</td>
                    </tr>
                  </template>
                </tbody>
                <tfoot>
                  <tr class="border-t-2 font-bold" :style="{ borderColor: 'var(--surface-border)' }">
                    <td class="py-2 px-2" colspan="4">{{ t('report-rebalance.totals.sell-total') }}</td>
                    <td class="py-2 px-2 text-right text-red-600">-{{ fmt(sellTotal) }}</td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import FinancePortfolioSelector from '@/components/dropdown/FinancePortfolioSelector.vue'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { RebalanceService } from '@/services/RebalanceService'
import { ExchangeRateService } from '@/services/ExchangeRateService'

const { t } = useI18n()

interface FullRebalanceSuggestion {
  assetName: string
  assetType: string
  operation: string
  quantity: number
  investmentValueEstimation: number
  currentValue: number
  currentQuantity?: number
  currentPrice?: number
  suggestionQuantity: number
  suggestionValue: number
  recommendedPercentage?: number
  totalAfterSuggestionPercentage?: number
}

// Destructure as top-level refs so Vue auto-unwraps them in the template
const { selectedId, ready, whenReady } = UsePortfolioSelection()

const usdRate    = ref(6.0)
const loading    = ref(false)
const hasRun     = ref(false)
const error      = ref<string | null>(null)
const totalNeeded = ref(0)
const suggestions = ref<FullRebalanceSuggestion[]>([])

/* ── derived ──────────────────────────────────────────── */
const buySuggestions = computed(() =>
  suggestions.value
    .filter(s => s.operation?.toUpperCase() === 'BUY')
    .sort((a, b) => buyAmt(b) - buyAmt(a))
)
const sellSuggestions = computed(() =>
  suggestions.value
    .filter(s => s.operation?.toUpperCase() === 'SELL')
    .sort((a, b) => sellAmt(b) - sellAmt(a))
)
const groupedBuy  = computed(() => groupByType(buySuggestions.value))
const groupedSell = computed(() => groupByType(sellSuggestions.value))
const sellTotal   = computed(() => sellSuggestions.value.reduce((s, r) => s + sellAmt(r), 0))
const visiblePortfolioTotal = computed(() =>
  suggestions.value.reduce((s, r) => s + (r.currentValue || 0), 0)
)

/* ── helpers ──────────────────────────────────────────── */
const buyAmt  = (s: FullRebalanceSuggestion) => s.suggestionValue || s.investmentValueEstimation || 0
const sellAmt = (s: FullRebalanceSuggestion) => s.suggestionValue || s.investmentValueEstimation || 0

function groupByType(items: FullRebalanceSuggestion[]): Record<string, FullRebalanceSuggestion[]> {
  const out: Record<string, FullRebalanceSuggestion[]> = {}
  for (const s of items) {
    const key = s.assetType || 'Other'
    ;(out[key] ??= []).push(s)
  }
  return out
}

const TYPE_LABELS: Record<string, string> = {
  HomeStocks:          'report-rebalance.types.HomeStocks',
  InternationalStocks: 'report-rebalance.types.InternationalStocks',
  FII:                 'report-rebalance.types.FII',
  REIT:                'report-rebalance.types.REIT',
  FixedIncome:         'report-rebalance.types.FixedIncome',
  Crypto:              'report-rebalance.types.Crypto',
}
function typeLabel(type: string) {
  return TYPE_LABELS[type] ? t(TYPE_LABELS[type]) : type
}

function fmt(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0)
}
function fmtQty(v: number) {
  if (v == null) return '-'
  return Number.isInteger(v) ? v.toString() : v.toFixed(4)
}
function pct(currentValue: number): string {
  const total = visiblePortfolioTotal.value
  if (!total) return '-'
  return `${((currentValue / total) * 100).toFixed(1)}%`
}

/* ── core simulation ──────────────────────────────────── */
async function callApi(amount: number): Promise<FullRebalanceSuggestion[]> {
  const result = await RebalanceService.getRebalanceSuggestion({
    portfolioId: selectedId.value!,
    allocationValue: amount,
    shouldSaveCosts: false,
    usdBrlRate: usdRate.value > 0 ? usdRate.value : undefined,
  })
  return (result as any[]) || []
}

function sumBuy(rows: FullRebalanceSuggestion[]) {
  return rows
    .filter(r => r.operation?.toUpperCase() === 'BUY')
    .reduce((s, r) => s + buyAmt(r), 0)
}

async function run() {
  if (!selectedId.value) return
  loading.value = true
  hasRun.value  = false
  error.value   = null
  suggestions.value = []
  totalNeeded.value = 0

  try {
    const rate = await ExchangeRateService.usdToBrlOn(new Date())
    if (rate && rate > 0) usdRate.value = rate

    // Round 1: probe with R$50k — large enough to buy at least one share of any asset.
    // We use the returned target ratios (recommendedPercentage) to solve the fixed-point
    // equation analytically rather than iterating: x* = (f0 - T_U * X0) / (1 - T_U)
    const X0 = 50_000
    const r1 = await callApi(X0)
    const buyRows1 = r1.filter(r => r.operation?.toUpperCase() === 'BUY')

    if (!buyRows1.length) {
      // No BUY suggestions with R$50k → portfolio is balanced
      suggestions.value = r1
      totalNeeded.value = 0
      hasRun.value = true
      return
    }

    const f0 = buyRows1.reduce((s, r) => s + buyAmt(r), 0)
    // T_U = sum of target ratios for under-allocated assets (from recommendedPercentage field)
    const T_U = buyRows1.reduce((s, r) => s + (r.recommendedPercentage ?? 0) / 100, 0)

    // Solve x* = (f0 - T_U * X0) / (1 - T_U) — one-step Newton convergence to fixed point
    const xStar = T_U > 0 && T_U < 0.999
      ? Math.round((f0 - T_U * X0) / (1 - T_U))
      : Math.round(f0)

    if (xStar <= 0) {
      // Implies portfolio is effectively balanced
      suggestions.value = r1
      totalNeeded.value = 0
      hasRun.value = true
      return
    }

    // Round 2: use the analytically derived amount for accurate suggestions
    const r2 = await callApi(xStar)
    suggestions.value = r2
    totalNeeded.value = sumBuy(r2)

    hasRun.value = true
  } catch (err: any) {
    // Ignore silent abort/cancel from service-level request dedup
    if (err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') return
    console.error('[RebalanceSuggestionReport]', err)
    error.value = err?.response?.data?.message || err?.message || 'Simulation failed. Please try again.'
  } finally {
    loading.value = false
  }
}

// The selector already updates selectedId internally — we just react to it
function onPortfolioChanged(newId: string | null) {
  error.value = null
  hasRun.value = false
  suggestions.value = []
  totalNeeded.value = 0
  if (newId) run()
}

onMounted(async () => {
  loading.value = true
  await whenReady()
  if (selectedId.value) {
    run()
  } else {
    loading.value = false
  }
})
</script>
