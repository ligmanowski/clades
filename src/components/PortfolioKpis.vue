<template>
  <div class="card">
    <!-- Meter: 100% = current value; segments = Invested + Earnings(or Loss) + Dividends -->
    <MeterGroup :value="meterItems" labelPosition="start">
      <!-- KPI cards above the meter -->
      <template #label>
        <!-- 5 KPI cards in grid -->
        <div class="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-5 lg:gap-4">
          <!-- Invested -->
          <Card class="h-full border border-surface shadow-none">
            <template #content>
              <div class="flex justify-between gap-2 lg:gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('kpi.invested') }}</span>
                  <span class="font-bold text-base lg:text-lg">
                    <FinanceMoney :value="investedValue" />
                  </span>
                  <!-- Additional data -->
                  <div class="text-xs text-surface-500 dark:text-surface-400 mt-1 hidden sm:block">
                    <div v-if="monthsInvesting > 0">
                      <i class="pi pi-calendar mr-1"></i>{{ monthsInvesting }} {{ t('kpi.months') }}
                    </div>
                    <div v-if="avgMonthlyInvestment > 0">
                      <i class="pi pi-chart-bar mr-1"></i>~<FinanceMoney :value="avgMonthlyInvestment" />/{{ t('kpi.month') }}
                    </div>
                  </div>
                </div>
                <div class="flex flex-col items-center gap-1">
                  <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" :style="{ backgroundColor: '#60a5fa', color: '#ffffff' }">
                    <i class="pi pi-wallet" />
                  </span>
                  <Button
                    v-if="monthsInvesting > 0"
                    icon="pi pi-info-circle"
                    text
                    rounded
                    size="small"
                    class="!w-6 !h-6 !p-0"
                    v-tooltip.bottom="investedTooltip"
                  />
                </div>
              </div>
            </template>
          </Card>

          <!-- Current Value -->
          <Card class="h-full border border-surface shadow-none">
            <template #content>
              <div class="flex justify-between gap-2 lg:gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('kpi.current-value') }}</span>
                  <span class="font-bold text-base lg:text-lg">
                    <FinanceMoney :value="totalValue" />
                  </span>
                  <!-- Additional data -->
                  <div class="text-xs text-surface-500 dark:text-surface-400 mt-1 hidden sm:block">
                    <div v-if="totalAssets > 0">
                      <i class="pi pi-th-large mr-1"></i>{{ totalAssets }} {{ t('kpi.assets') }}
                    </div>
                    <div v-if="bestPerformer" class="truncate">
                      <i class="pi pi-arrow-up text-emerald-500 mr-1"></i>{{ bestPerformer }}
                    </div>
                  </div>
                </div>
                <div class="flex flex-col items-center gap-1">
                  <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" :style="{ backgroundColor: '#0ea5e9', color: '#ffffff' }">
                    <i class="pi pi-chart-line" />
                  </span>
                  <Button
                    v-if="totalAssets > 0"
                    icon="pi pi-info-circle"
                    text
                    rounded
                    size="small"
                    class="!w-6 !h-6 !p-0"
                    v-tooltip.bottom="currentValueTooltip"
                  />
                </div>
              </div>
            </template>
          </Card>

          <!-- Variation (vs Invested) -->
          <Card class="h-full border border-surface shadow-none">
            <template #content>
              <div class="flex justify-between gap-2 lg:gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('kpi.variation') }}</span>
                  <span class="font-bold text-base lg:text-lg" :class="varPct >= 0 ? 'text-emerald-600' : 'text-red-500'">
                    {{ fmtPct(varPct) }}%
                  </span>
                  <!-- Benchmark comparisons -->
                  <div class="text-xs mt-1 hidden sm:block">
                    <div v-if="cdiPeriodPct !== null" class="flex items-center gap-1">
                      <span class="text-surface-500 dark:text-surface-400">CDI:</span>
                      <span :class="varPct >= cdiPeriodPct ? 'text-emerald-600' : 'text-orange-500'">
                        {{ fmtPct(cdiPeriodPct) }}%
                      </span>
                      <i v-if="varPct >= cdiPeriodPct" class="pi pi-check text-emerald-600 text-xs"></i>
                      <i v-else class="pi pi-times text-orange-500 text-xs"></i>
                    </div>
                    <div v-if="ibovPeriodPct !== null" class="flex items-center gap-1">
                      <span class="text-surface-500 dark:text-surface-400">IBOV:</span>
                      <span :class="varPct >= ibovPeriodPct ? 'text-emerald-600' : 'text-orange-500'">
                        {{ fmtPct(ibovPeriodPct) }}%
                      </span>
                      <i v-if="varPct >= ibovPeriodPct" class="pi pi-check text-emerald-600 text-xs"></i>
                      <i v-else class="pi pi-times text-orange-500 text-xs"></i>
                    </div>
                  </div>
                </div>
                <div class="flex flex-col items-center gap-1">
                  <span
                    class="w-8 h-8 rounded-full inline-flex justify-center items-center"
                    :style="{ backgroundColor: varPct >= 0 ? '#22c55e' : '#ef4444', color: '#ffffff' }"
                  >
                    <i :class="varPct >= 0 ? 'pi pi-arrow-up-right' : 'pi pi-arrow-down-right'" />
                  </span>
                  <Button
                    v-if="cdiPeriodPct !== null || ibovPeriodPct !== null"
                    icon="pi pi-info-circle"
                    text
                    rounded
                    size="small"
                    class="!w-6 !h-6 !p-0"
                    v-tooltip.bottom="variationTooltip"
                  />
                </div>
              </div>
            </template>
          </Card>

          <!-- Earnings (capital gains + dividends) -->
          <Card class="h-full border border-surface shadow-none">
            <template #content>
              <div class="flex justify-between gap-2 lg:gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('kpi.earnings') }}</span>

                  <!-- Total earnings = variation + dividends -->
                  <div class="flex items-baseline gap-2">
                    <span class="font-bold text-base lg:text-lg" :class="totalEarnings >= 0 ? 'text-emerald-600' : 'text-red-500'">
                      <FinanceMoney :value="totalEarnings" />
                    </span>
                  </div>

                  <!-- Breakdown: variation + dividends -->
                  <div class="text-xs text-surface-500 dark:text-surface-400 hidden sm:block">
                    <div>{{ t('kpi.variation-label') }}: <FinanceMoney :value="gainsExDiv" /></div>
                    <div v-if="dividendsBRL > 0">{{ t('kpi.dividends-label') }}: <FinanceMoney :value="dividendsBRL" /></div>
                  </div>
                </div>
                <span
                  class="w-8 h-8 rounded-full inline-flex justify-center items-center"
                  :style="{ backgroundColor: totalEarnings >= 0 ? '#16a34a' : '#ef4444', color: '#ffffff' }"
                >
                  <i :class="totalEarnings >= 0 ? 'pi pi-plus' : 'pi pi-minus'" />
                </span>
              </div>
            </template>
          </Card>

          <!-- FX Impact (Avg USD→BRL vs Current) -->
          <Card class="h-full border border-surface shadow-none">
            <template #content>
              <div class="flex justify-between gap-2 lg:gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('kpi.fx-title') }}</span>

                  <!-- % change vs average -->
                  <div class="flex items-baseline gap-2">
                    <span class="font-bold text-base lg:text-lg" :class="fxDeltaPct >= 0 ? 'text-emerald-600' : 'text-red-500'">
                      {{ fmtPct(fxDeltaPct) }}%
                    </span>
                    <span class="text-xs text-surface-500 dark:text-surface-400">{{ t('kpi.fx-delta') }}</span>
                  </div>

                  <!-- average → current -->
                  <div class="text-xs text-surface-500 dark:text-surface-400 hidden sm:block">
                    {{ fmtFx(avgFx) }} → {{ fmtFx(curFx) }}
                  </div>

                  <!-- estimated BRL impact given USD exposure -->
                  <div v-if="showFxImpact" class="text-xs hidden sm:block">
                    <span class="text-surface-500 dark:text-surface-400">{{ t('kpi.fx-impact') }}:</span>
                    <span :class="fxImpactBRL >= 0 ? 'text-emerald-600' : 'text-red-500'">
                      <FinanceMoney :value="fxImpactBRL" />
                    </span>
                  </div>
                </div>
                <div class="flex flex-col items-center gap-1">
                  <span
                    class="w-8 h-8 rounded-full inline-flex justify-center items-center"
                    :style="{ backgroundColor: fxDeltaPct >= 0 ? '#8b5cf6' : '#a855f7', color: '#ffffff' }"
                  >
                    <i class="pi pi-dollar" />
                  </span>
                  <Button
                    v-if="showFxImpact"
                    icon="pi pi-info-circle"
                    text
                    rounded
                    size="small"
                    class="!w-6 !h-6 !p-0"
                    v-tooltip.bottom="fxTooltip"
                  />
                </div>
              </div>
            </template>
          </Card>
        </div>
      </template>

      <!-- Footer left: show that the bar is a 100% breakdown of Current -->
      <template #start>
        <div class="flex items-center gap-2 mt-4">
          <span class="text-sm text-surface-500 dark:text-surface-400">{{ t('kpi.breakdown') }}</span>
        </div>
      </template>

      <!-- Footer right: Current value -->
      <template #end>
        <div class="mt-4 text-sm">
          <span class="text-surface-500 dark:text-surface-400">{{ t('kpi.current') }}:</span>
          <span class="ml-2 font-medium"><FinanceMoney :value="totalValue" /></span>
        </div>
      </template>
    </MeterGroup>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Card from 'primevue/card'
import Button from 'primevue/button'
import MeterGroup, { type MeterItem } from 'primevue/metergroup'
import FinanceMoney from '@/components/money/FinanceMoney.vue'

const { t } = useI18n()

const props = defineProps<{
  totalValue: number          // current portfolio value
  investedValue: number       // total amount invested (cost basis)
  totalPL: number             // earnings (can be negative); if you already split dividends elsewhere, pass ex-div here
  totalVarPct: number         // optional from backend; we recompute anyway
  profitabilityPct: number    // unused, kept for compatibility
  dividendsValue?: number     // total dividends contributing to current value (default 0)

  // FX inputs (optional)
  avgUsdBrl?: number          // average USD->BRL entry rate across USD inflows (VWAP)
  currentUsdBrl?: number      // current USD->BRL used for marking the portfolio
  usdExposureBrl?: number     // portion of CURRENT value exposed to USD (in BRL terms); optional

  // Enhanced KPI inputs (optional)
  firstInvestmentDate?: string | Date  // earliest purchase date
  totalAssets?: number                  // count of unique assets
  bestPerformer?: string                // ticker of best performing asset
  worstPerformer?: string               // ticker of worst performing asset
  cdiPeriodPct?: number | null          // CDI return for the investment period
  ibovPeriodPct?: number | null         // IBOV return for the investment period
}>()

const total = computed(() => Math.max(0, Number(props.totalValue) || 0))
const invested = computed(() => Math.max(0, Number(props.investedValue) || 0))
const dividends = computed(() => Math.max(0, Number(props.dividendsValue ?? 0) || 0))

/**
 * Capital gains EXCLUDING dividends:
 *   gainsExDiv = Current - Invested - Dividends
 * Can be positive (gain) or negative (loss).
 */
const gainsExDiv = computed(() => (total.value - invested.value - dividends.value))

/**
 * Dividends are now passed already converted to BRL by the parent component
 * (BR assets in BRL + US assets converted using today's FX rate)
 */
const dividendsBRL = computed(() => dividends.value)

/**
 * Total earnings = variation + dividends (in BRL)
 */
const totalEarnings = computed(() => gainsExDiv.value + dividendsBRL.value)

/** Variation vs invested (matches your earlier rule 100% ± variation) */
const varPct = computed(() => {
  if (invested.value <= 0) return 0
  return ((total.value - invested.value) / invested.value) * 100
})

/* ===== Enhanced KPI computations ===== */

/** Months since first investment */
const monthsInvesting = computed(() => {
  if (!props.firstInvestmentDate) return 0
  const first = new Date(props.firstInvestmentDate)
  if (isNaN(first.getTime())) return 0
  const now = new Date()
  const months = (now.getFullYear() - first.getFullYear()) * 12 + (now.getMonth() - first.getMonth())
  return Math.max(1, months) // at least 1 month
})

/** Average monthly investment */
const avgMonthlyInvestment = computed(() => {
  if (monthsInvesting.value <= 0 || invested.value <= 0) return 0
  return invested.value / monthsInvesting.value
})

/** Total unique assets */
const totalAssets = computed(() => props.totalAssets ?? 0)

/** Best performer ticker */
const bestPerformer = computed(() => props.bestPerformer ?? null)

/** CDI period return */
const cdiPeriodPct = computed(() => props.cdiPeriodPct ?? null)

/** IBOV period return */
const ibovPeriodPct = computed(() => props.ibovPeriodPct ?? null)

/* ===== Tooltips ===== */
const investedTooltip = computed(() => {
  const lines = [t('kpi.invested-tooltip-title')]
  if (monthsInvesting.value > 0) {
    lines.push(`• ${t('kpi.invested-tooltip-months')}: ${monthsInvesting.value} ${t('kpi.months')}`)
  }
  if (avgMonthlyInvestment.value > 0) {
    lines.push(`• ${t('kpi.invested-tooltip-avg')}: ${formatBRL(avgMonthlyInvestment.value)}`)
  }
  return lines.join('\n')
})

const currentValueTooltip = computed(() => {
  const lines = [t('kpi.current-tooltip-title')]
  if (totalAssets.value > 0) {
    lines.push(`• ${t('kpi.current-tooltip-assets')}: ${totalAssets.value}`)
  }
  if (bestPerformer.value) {
    lines.push(`• ${t('kpi.current-tooltip-best')}: ${bestPerformer.value}`)
  }
  return lines.join('\n')
})

const variationTooltip = computed(() => {
  const lines = [t('kpi.variation-tooltip-title')]
  lines.push(`• ${t('kpi.variation-tooltip-portfolio')}: ${fmtPct(varPct.value)}%`)
  if (cdiPeriodPct.value !== null) {
    const beat = varPct.value >= cdiPeriodPct.value
    const status = beat ? t('kpi.variation-tooltip-beating') : t('kpi.variation-tooltip-below')
    lines.push(`• ${t('kpi.variation-tooltip-cdi')}: ${fmtPct(cdiPeriodPct.value)}% (${status})`)
  }
  if (ibovPeriodPct.value !== null) {
    const beat = varPct.value >= ibovPeriodPct.value
    const status = beat ? t('kpi.variation-tooltip-beating') : t('kpi.variation-tooltip-below')
    lines.push(`• ${t('kpi.variation-tooltip-ibov')}: ${fmtPct(ibovPeriodPct.value)}% (${status})`)
  }
  return lines.join('\n')
})

const fxTooltip = computed(() => {
  const lines = [t('kpi.fx-tooltip-title')]
  lines.push(`• ${t('kpi.fx-tooltip-avg')}: ${fmtFx(avgFx.value)}`)
  lines.push(`• ${t('kpi.fx-tooltip-current')}: ${fmtFx(curFx.value)}`)
  if (showFxImpact.value) {
    lines.push(`• ${t('kpi.fx-tooltip-impact')}`)
  }
  return lines.join('\n')
})

function formatBRL(v: number) {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
}

/**
 * Build meter items so they always sum to 100% of CURRENT value:
 *  - divPct  = Dividends / Current
 *  - gainPct = max(0, gainsExDiv) / Current
 *  - lossPct = max(0, -gainsExDiv) / Current
 *  - investedPct = 100 - (divPct + gainPct + lossPct)
 */
function pct(part: number, whole: number) {
  if (whole <= 0) return 0
  return Math.max(0, Math.min(100, (part / whole) * 100))
}

const meterItems = computed<MeterItem[]>(() => {
  const divPct = pct(dividends.value, total.value)
  const gainRaw = Math.max(0, gainsExDiv.value)
  const lossRaw = Math.max(0, -gainsExDiv.value)
  const gainPct = pct(gainRaw, total.value)
  const lossPct = pct(lossRaw, total.value)
  const investedPct = Math.max(0, 100 - divPct - gainPct - lossPct)

  const items: MeterItem[] = [
    { label: t('kpi.meter-invested'), value: investedPct, color: '#60a5fa', icon: 'pi pi-wallet' }
  ]
  if (gainPct > 0) items.push({ label: t('kpi.meter-earnings'), value: gainPct, color: '#22c55e', icon: 'pi pi-arrow-up-right' })
  if (lossPct > 0) items.push({ label: t('kpi.meter-loss'), value: lossPct, color: '#ef4444', icon: 'pi pi-arrow-down-right' })
  if (divPct > 0) items.push({ label: t('kpi.meter-dividends'), value: divPct, color: '#a855f7', icon: 'pi pi-percentage' })
  return items
})

/* ===== FX KPI ===== */
const avgFx = computed(() => Math.max(0, Number(props.avgUsdBrl ?? 0) || 0))
const curFx = computed(() => Math.max(0, Number(props.currentUsdBrl ?? 0) || 0))
const usdExposureBRL = computed(() => Math.max(0, Number(props.usdExposureBrl ?? 0) || 0))

// % delta of USD/BRL (positive => BRL weaker vs entry; boosts BRL value of USD assets)
const fxDeltaPct = computed(() => {
  if (avgFx.value <= 0 || curFx.value <= 0) return 0
  return ((curFx.value / avgFx.value) - 1) * 100
})

// Estimated FX impact (in BRL) on the CURRENT value given USD exposure
const fxImpactBRL = computed(() => {
  if (avgFx.value <= 0 || curFx.value <= 0 || usdExposureBRL.value <= 0) return 0
  const mult = (curFx.value / avgFx.value) - 1
  return usdExposureBRL.value * mult
})

const showFxImpact = computed(() => Number.isFinite(fxImpactBRL.value) && Math.abs(fxImpactBRL.value) > 0)

function fmtPct(p: number) {
  return Number.isFinite(p) ? Number(p).toFixed(2) : '0.00'
}
function fmtFx(x: number) {
  if (!Number.isFinite(x) || x <= 0) return '—'
  return Number(x).toFixed(4)
}

// expose for template
const totalValue = computed(() => props.totalValue)
const investedValue = computed(() => props.investedValue)
</script>
