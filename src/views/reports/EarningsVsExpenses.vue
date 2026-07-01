<script setup lang="ts">
import { ref, watch, onMounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import FinancePortfolioSelector from '@/components/dropdown/FinancePortfolioSelector.vue'
import FinanceBudgetSelector from '@/components/dropdown/FinanceBudgetSelector.vue'
import FinancePeriodSelector from '@/components/dropdown/FinancePeriodSelector.vue'
import FinanceMoney from '@/components/money/FinanceMoney.vue'
import Chart from 'primevue/chart'
import InputNumber from 'primevue/inputnumber'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { UsePortfolioKpis } from '@/composables/UsePortfolioKpis'
import { UseIdealAllocation } from '@/composables/UseIdealAllocation'
import { EarningsService } from '@/services/EarningsService'
import { FixedIncomeService, type FixedIncomeAsset } from '@/services/FixedIncomeService'
import { ExchangeRateService } from '@/services/ExchangeRateService'
import { BudgetService, type Budget, type Category, type Entry } from '@/services/BudgetService'

const { t } = useI18n()

/* ---------- Constants ---------- */
const SEGMENT_COLORS = [
  '#3B82F6', // blue
  '#F59E0B', // amber
  '#10B981', // emerald
  '#8B5CF6', // violet
  '#EC4899', // pink
  '#06B6D4', // cyan
  '#F97316', // orange
  '#84CC16', // lime
]

const GROUP_PRIORITY: Record<string, number> = {
  'Need': 1,
  'Want': 2,
}

/* ---------- Portfolio ---------- */
const pf = UsePortfolioSelection()
const kpis = UsePortfolioKpis()
const allocation = UseIdealAllocation()

/* ---------- Budget ---------- */
const selectedBudgetId = ref<string | null>(null)
const hasBudgets = ref(true) // assume true until selector tells us

/* ---------- Period ---------- */
const selectedPeriod = ref<string>('12m')
const periodOptions = computed(() => [
  { label: t('report-earnings-vs-expenses.period-1m'), value: '1m' },
  { label: t('report-earnings-vs-expenses.period-3m'), value: '3m' },
  { label: t('report-earnings-vs-expenses.period-6m'), value: '6m' },
  { label: t('report-earnings-vs-expenses.period-12m'), value: '12m' },
  { label: t('report-earnings-vs-expenses.period-24m'), value: '24m' },
  { label: t('report-earnings-vs-expenses.period-36m'), value: '36m' },
])

/* ---------- State ---------- */
const loading = ref(false)
const allCategories = ref<Category[]>([])
const monthlyExpensesByCategory = ref<Map<string, number>>(new Map())
const avgMonthlyDividendsBRL = ref(0)
const avgMonthlyFiBRL = ref(0)
const usdBrlRate = ref(5.0)
const monthsWithBudgetData = ref(0)
const totalPeriodMonths = ref(0)
const monthlySavingsAvg = ref(0)
const fiAssets = ref<FixedIncomeAsset[]>([])

/* ---------- Computed: expense categories (filtered + sorted by priority) ---------- */
const expenseCategories = computed(() => {
  return allCategories.value
    .filter(c => c.groupName !== 'Income' && c.groupName !== 'Saving')
    .filter(c => (monthlyExpensesByCategory.value.get(c.name) || 0) > 0)
    .sort((a, b) => {
      const pa = GROUP_PRIORITY[a.groupName] || 99
      const pb = GROUP_PRIORITY[b.groupName] || 99
      if (pa !== pb) return pa - pb
      const amtA = monthlyExpensesByCategory.value.get(a.name) || 0
      const amtB = monthlyExpensesByCategory.value.get(b.name) || 0
      return amtB - amtA
    })
})

/* ---------- Computed: totals ---------- */
const totalMonthlyExpenses = computed(() => {
  return expenseCategories.value.reduce(
    (sum, c) => sum + (monthlyExpensesByCategory.value.get(c.name) || 0), 0
  )
})

const coveragePercent = computed(() => {
  if (totalMonthlyExpenses.value === 0) return 0
  return (avgMonthlyDividendsBRL.value / totalMonthlyExpenses.value) * 100
})

const gapAmount = computed(() => {
  return Math.max(0, totalMonthlyExpenses.value - avgMonthlyDividendsBRL.value)
})

const surplusAmount = computed(() => {
  return Math.max(0, avgMonthlyDividendsBRL.value - totalMonthlyExpenses.value)
})

/* ---------- Computed: segments for the progress bar ---------- */
const categorySegments = computed(() => {
  let remainingDividends = avgMonthlyDividendsBRL.value
  const total = totalMonthlyExpenses.value

  return expenseCategories.value.map((cat, index) => {
    const amount = monthlyExpensesByCategory.value.get(cat.name) || 0
    const covered = Math.min(remainingDividends, amount)
    remainingDividends = Math.max(0, remainingDividends - amount)
    return {
      name: cat.name,
      group: cat.groupName,
      amount,
      covered,
      remaining: amount - covered,
      widthPercent: total > 0 ? (amount / total) * 100 : 0,
      coveredPercent: amount > 0 ? (covered / amount) * 100 : 0,
      color: SEGMENT_COLORS[index % SEGMENT_COLORS.length],
      fullyCovered: covered >= amount && amount > 0,
    }
  })
})

const categoriesFullyCovered = computed(() => {
  return categorySegments.value.filter(s => s.fullyCovered).length
})

/* ---------- Excluded categories ---------- */
const excludedCategories = computed<string[]>(() => {
  return allCategories.value
    .filter(c => c.groupName === 'Saving')
    .map(c => c.name)
})

/* ---------- Get months for period ---------- */
function getMonthsForPeriod(period: string): { month: number; year: number }[] {
  const now = new Date()
  const count = parseInt(period) || 36
  const months: { month: number; year: number }[] = []

  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    months.push({ month: d.getMonth(), year: d.getFullYear() })
  }

  return months
}

/* ---------- Load all data ---------- */
async function loadData() {
  if (!pf.selectedId.value || !selectedBudgetId.value) return

  loading.value = true
  try {
    // Load exchange rate
    const rate = await ExchangeRateService.usdToBrlOn(new Date())
    if (rate) usdBrlRate.value = rate

    // Load categories
    allCategories.value = await BudgetService.getCategories(selectedBudgetId.value)

    // Load entries for each month in the period (parallel)
    const months = getMonthsForPeriod(selectedPeriod.value)
    totalPeriodMonths.value = months.length

    const results = await Promise.all(
      months.map(({ month, year }) =>
        BudgetService.getEntries(selectedBudgetId.value!, month, year)
          .catch(() => [] as Entry[])
      )
    )

    // Count months with data and aggregate expenses (Need + Want only)
    // Saving entries are tracked separately as portfolio contributions
    let monthsWithEntries = 0
    const catTotals = new Map<string, number>()
    let totalSavings = 0

    for (const entries of results) {
      const nonIncomeEntries = entries.filter(e =>
        e.categoryGroupName !== 'Income' &&
        !e.parentEntryId
      )
      if (nonIncomeEntries.length > 0) monthsWithEntries++

      for (const entry of nonIncomeEntries) {
        if (entry.categoryGroupName === 'Saving') {
          totalSavings += Math.abs(entry.amount)
        } else {
          const current = catTotals.get(entry.categoryName) || 0
          catTotals.set(entry.categoryName, current + Math.abs(entry.amount))
        }
      }
    }

    monthsWithBudgetData.value = monthsWithEntries

    // Average by months that have data
    const divisor = Math.max(monthsWithEntries, 1)
    const avgExpenses = new Map<string, number>()
    catTotals.forEach((total, name) => {
      avgExpenses.set(name, total / divisor)
    })
    monthlyExpensesByCategory.value = avgExpenses
    monthlySavingsAvg.value = totalSavings / divisor

    // Load earnings and FI data for the same period window
    const oldestMonth = months[months.length - 1]
    const startDate = new Date(oldestMonth.year, oldestMonth.month, 1)
    const endDate = new Date()

    const [earningsData, fiData] = await Promise.all([
      EarningsService.getEarningsDetailed(pf.selectedId.value, { startDate, endDate }),
      FixedIncomeService.list(pf.selectedId.value).catch(() => [] as FixedIncomeAsset[]),
    ])

    // Calculate average monthly dividends in BRL
    const totalDividendsBRL = earningsData.earnings.reduce((sum, e) => {
      if (e.currency === 'BRL') return sum + e.netValue
      if (e.currency === 'USD') return sum + e.netValue * usdBrlRate.value
      return sum
    }, 0)

    // Calculate monthly FI earnings = sum of each asset's (dividendEarnings / monthsHeld)
    const now = new Date()
    const fiMonthly = fiData
      .filter(a => a.quantity > 0 && a.dividendEarnings > 0)
      .reduce((sum, a) => {
        const purchase = new Date(a.purchaseDate)
        const monthsHeld = Math.max(1,
          (now.getFullYear() - purchase.getFullYear()) * 12 + (now.getMonth() - purchase.getMonth())
        )
        return sum + a.dividendEarnings / monthsHeld
      }, 0)

    fiAssets.value = fiData
    avgMonthlyFiBRL.value = fiMonthly
    avgMonthlyDividendsBRL.value = (totalDividendsBRL / months.length) + fiMonthly

  } catch (err) {
    console.error('Error loading earnings vs expenses data:', err)
  } finally {
    loading.value = false
  }
}

/* ---------- Event handlers ---------- */
function onPortfolioChange(id: string) {
  pf.selectedId.value = id
}

function onBudgetChange(id: string | null) {
  selectedBudgetId.value = id
}

function onBudgetsLoaded(budgets: Budget[]) {
  hasBudgets.value = budgets.length > 0
}

function onPeriodChange(val: string) {
  selectedPeriod.value = val
}

/* ====================== Projection Chart ====================== */
const projRealEconomyGrowth = ref(15)  // CAGR for stocks/FIIs/REITs (real rate, above inflation)
const projFiAvgYield = ref(10)         // FI average earnings yield (nominal)
const projExpenseInflation = ref(5)    // annual % inflation of expenses
const projMonthlyContribution = ref(0) // monthly portfolio contribution (auto-populated from KPI)
const projPortfolioYield = ref(6)      // annual dividend yield %
const PROJECTION_YEARS = 30

/** Real economy allocation % (stocks + FIIs + REITs) from macro allocation */
const realEconomyPct = computed(() => {
  const b = allocation.ideal.value
  if (!b) return 0.6 // default 60% if no allocation configured
  const total = b.brazil + b.fii + b.fixed + b.american + b.reit
  if (total === 0) return 0.6
  return (b.brazil + b.fii + b.american + b.reit) / total
})

/** Fixed income allocation % */
const fixedIncomePct = computed(() => 1 - realEconomyPct.value)

/** FI average yield computed from actual FI data */
const computedFiAvgYield = computed(() => {
  const active = fiAssets.value.filter(a => a.quantity > 0)
  if (active.length === 0) return 0
  const totalCurrentValue = active.reduce((s, a) => s + a.currentValue, 0)
  if (totalCurrentValue <= 0) return 0
  const annualFiEarnings = avgMonthlyFiBRL.value * 12
  return (annualFiEarnings / totalCurrentValue) * 100
})

/** Blended nominal dividend growth = weighted average of real economy and FI growth */
const blendedDividendGrowth = computed(() => {
  const realEconNominal = projRealEconomyGrowth.value + projExpenseInflation.value
  const fiNominal = projFiAvgYield.value
  return realEconomyPct.value * realEconNominal + fixedIncomePct.value * fiNominal
})

// Auto-populate monthly contribution from KPI
watch(kpis.avgMonthlyInvestment, (val) => {
  if (val > 0) projMonthlyContribution.value = Math.round(val)
})

// Auto-populate portfolio yield from actual blended yield
watch(kpis.avgYield, (val) => {
  if (val > 0) projPortfolioYield.value = Math.round(val * 10) / 10
})

// Auto-populate real economy growth from portfolio CAGR
watch(kpis.portfolioCagr, (val) => {
  if (val > 0) projRealEconomyGrowth.value = Math.round(val * 10) / 10
})

// Auto-populate FI yield from computed average
watch(computedFiAvgYield, (val) => {
  if (val > 0) projFiAvgYield.value = Math.round(val * 10) / 10
})

const projectionData = computed(() => {
  const divs = avgMonthlyDividendsBRL.value
  const exps = totalMonthlyExpenses.value
  if (divs <= 0 || exps <= 0) return null

  const years: number[] = []
  const dividendLine: number[] = []
  const expenseLine: number[] = []
  const divGrowth = blendedDividendGrowth.value / 100
  const expGrowth = 1 + (projExpenseInflation.value / 100)
  const monthlyContrib = projMonthlyContribution.value || 0
  const annualYield = projPortfolioYield.value / 100
  let coverageYear: number | null = null

  const currentYear = new Date().getFullYear()

  // Iterative model with blended growth:
  // - divGrowth = weighted blend of real economy (CAGR + inflation) and FI yield
  // - Existing dividends grow at blended rate per year
  // - Received dividends are reinvested and generate more dividends at yield rate
  // - Monthly contributions grow with inflation (maintain real value)
  // - Each year's contributions generate new dividends at yield rate
  let monthlyDiv = divs
  for (let y = 0; y <= PROJECTION_YEARS; y++) {
    const projExp = exps * Math.pow(expGrowth, y)
    const projContrib = monthlyContrib * Math.pow(expGrowth, y) // savings grow with inflation
    years.push(currentYear + y)
    dividendLine.push(Math.round(monthlyDiv))
    expenseLine.push(Math.round(projExp))
    if (coverageYear === null && monthlyDiv >= projExp) {
      coverageYear = currentYear + y
    }
    // Next year:
    // - Existing dividends grow organically (divGrowth)
    // - Reinvested dividends generate more income (monthlyDiv * 12 months * annualYield / 12)
    // - Inflation-adjusted contributions generate additional yield
    const reinvestedDividendYield = monthlyDiv * annualYield // annual divs reinvested, back to monthly
    monthlyDiv = monthlyDiv * (1 + divGrowth) + reinvestedDividendYield + projContrib * annualYield
  }

  return { years, dividendLine, expenseLine, coverageYear }
})

const projectionChartData = computed(() => {
  const p = projectionData.value
  if (!p) return null
  return {
    labels: p.years.map(String),
    datasets: [
      {
        label: t('report-earnings-vs-expenses.projection-dividends-line'),
        data: p.dividendLine,
        borderColor: '#22c55e',
        backgroundColor: 'rgba(34,197,94,0.1)',
        fill: true,
        tension: 0.3,
        pointRadius: 2,
      },
      {
        label: t('report-earnings-vs-expenses.projection-expenses-line'),
        data: p.expenseLine,
        borderColor: '#ef4444',
        backgroundColor: 'rgba(239,68,68,0.1)',
        fill: true,
        tension: 0.3,
        borderDash: [6, 3],
        pointRadius: 2,
      },
    ],
  }
})

const projectionChartOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: 'index' as const, intersect: false },
  plugins: {
    legend: { position: 'top' as const },
    tooltip: {
      callbacks: {
        label: (ctx: any) => {
          const val = Number(ctx.parsed.y)
          return `${ctx.dataset.label}: R$ ${val.toLocaleString('pt-BR')}`
        },
      },
    },
  },
  scales: {
    x: {
      title: { display: true, text: t('report-earnings-vs-expenses.projection-year') },
      ticks: { maxTicksLimit: 10 },
    },
    y: {
      title: { display: true, text: t('report-earnings-vs-expenses.projection-monthly-brl') },
      ticks: {
        callback: (val: number) => `R$ ${(val / 1000).toFixed(0)}k`,
      },
    },
  },
}))

const projectionMessage = computed(() => {
  const p = projectionData.value
  if (!p) return ''
  if (coveragePercent.value >= 100) {
    return t('report-earnings-vs-expenses.projection-already-covered')
  }
  if (p.coverageYear) {
    return t('report-earnings-vs-expenses.projection-coverage-year', { year: p.coverageYear })
  }
  return t('report-earnings-vs-expenses.projection-over-horizon', { years: PROJECTION_YEARS })
})

/* ====================== Retirement Optimization ====================== */
const wantMonthlyTotal = computed(() => {
  return expenseCategories.value
    .filter(c => c.groupName === 'Want')
    .reduce((sum, c) => sum + (monthlyExpensesByCategory.value.get(c.name) || 0), 0)
})

const needMonthlyTotal = computed(() => {
  return expenseCategories.value
    .filter(c => c.groupName === 'Need')
    .reduce((sum, c) => sum + (monthlyExpensesByCategory.value.get(c.name) || 0), 0)
})

function calcRetirementYears(
  monthlyDivs: number,
  monthlyExpenses: number,
  monthlyContrib: number,
): number | null {
  if (monthlyExpenses <= 0) return 0
  const g = blendedDividendGrowth.value / 100
  const inf = 1 + (projExpenseInflation.value / 100)
  const yld = projPortfolioYield.value / 100
  let div = monthlyDivs
  for (let yr = 0; yr <= 50; yr++) {
    const exp = monthlyExpenses * Math.pow(inf, yr)
    if (div >= exp) return yr
    const contrib = monthlyContrib * Math.pow(inf, yr) // savings grow with inflation
    const reinvestedDivYield = div * yld // reinvested dividends generate more income
    div = div * (1 + g) + reinvestedDivYield + contrib * yld
  }
  return null
}

const optimizationScenarios = computed(() => {
  const divs = avgMonthlyDividendsBRL.value
  const exps = totalMonthlyExpenses.value
  const currentContrib = projMonthlyContribution.value || 0
  const want = wantMonthlyTotal.value
  const need = needMonthlyTotal.value

  if (divs <= 0 || exps <= 0) return null

  const currentYears = calcRetirementYears(divs, exps, currentContrib)
  const currentYear = new Date().getFullYear()

  const scenarios: Array<{
    key: string
    redirectAmount: number
    years: number | null
    yearsSaved: number | null
    fiYear: number | null
  }> = []

  // Scenario 1: Redirect 50% of Want spending
  if (want > 0) {
    const redirect = Math.round(want * 0.5)
    const years = calcRetirementYears(divs, exps - redirect, currentContrib + redirect)
    scenarios.push({
      key: 'want-50',
      redirectAmount: redirect,
      years,
      yearsSaved: currentYears != null && years != null ? currentYears - years : null,
      fiYear: years != null ? currentYear + years : null,
    })
  }

  // Scenario 2: Redirect 100% of Want spending
  if (want > 0) {
    const redirect = Math.round(want)
    const years = calcRetirementYears(divs, exps - redirect, currentContrib + redirect)
    scenarios.push({
      key: 'want-100',
      redirectAmount: redirect,
      years,
      yearsSaved: currentYears != null && years != null ? currentYears - years : null,
      fiYear: years != null ? currentYear + years : null,
    })
  }

  // Scenario 3: Redirect 100% Want + reduce Need by 10%
  if (need > 0) {
    const redirect = Math.round(want + need * 0.1)
    const years = calcRetirementYears(divs, exps - redirect, currentContrib + redirect)
    scenarios.push({
      key: 'want-and-need',
      redirectAmount: redirect,
      years,
      yearsSaved: currentYears != null && years != null ? currentYears - years : null,
      fiYear: years != null ? currentYear + years : null,
    })
  }

  return {
    currentYears,
    currentFiYear: currentYears != null ? currentYear + currentYears : null,
    scenarios,
  }
})

/* ---------- Watchers ---------- */
watch(() => pf.selectedId.value, (id) => {
  loadData()
  if (id) {
    kpis.load(id)
    allocation.load(id)
  }
})
watch(selectedBudgetId, () => loadData())
watch(selectedPeriod, () => loadData())

/* ---------- Mount ---------- */
onMounted(() => {
  // Load KPIs and allocation immediately if portfolio is already selected (from global state)
  if (pf.selectedId.value) {
    kpis.load(pf.selectedId.value)
    allocation.load(pf.selectedId.value)
  }
})
</script>

<template>
  <div class="p-3 md:p-6">
    <!-- Header -->
    <h2 class="text-xl md:text-2xl font-bold mb-1">{{ t('report-earnings-vs-expenses.title') }}</h2>
    <p class="text-muted-color text-sm mb-4">{{ t('report-earnings-vs-expenses.description') }}</p>

    <!-- Selectors: stacked on mobile, single row on lg+ -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
      <FinancePortfolioSelector
        class="min-w-0"
        :model-value="pf.selectedId.value"
        @update:model-value="onPortfolioChange"
      />
      <FinanceBudgetSelector
        class="min-w-0"
        :model-value="selectedBudgetId"
        @update:model-value="onBudgetChange"
        @loaded="onBudgetsLoaded"
      />
      <FinancePeriodSelector
        class="min-w-0"
        :model-value="selectedPeriod"
        :options="periodOptions"
        @update:model-value="onPeriodChange"
      />
    </div>

    <!-- Loading -->
    <div v-if="loading" class="flex justify-center py-12">
      <i class="pi pi-spin pi-spinner text-3xl text-muted-color"></i>
    </div>

    <!-- No budget -->
    <div v-else-if="!hasBudgets" class="text-center py-12">
      <i class="pi pi-wallet text-4xl text-muted-color mb-3 block"></i>
      <p class="text-muted-color">{{ t('report-earnings-vs-expenses.no-budget') }}</p>
    </div>

    <!-- No expense data -->
    <div v-else-if="monthsWithBudgetData === 0 && !loading && selectedBudgetId" class="text-center py-12">
      <i class="pi pi-info-circle text-4xl text-muted-color mb-3 block"></i>
      <p class="text-muted-color">{{ t('report-earnings-vs-expenses.no-data') }}</p>
    </div>

    <!-- Main content -->
    <template v-else-if="categorySegments.length > 0">
      <!-- Summary cards -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <div class="rounded-lg p-3 md:p-4 text-center" style="background-color: var(--surface-card); border: 1px solid var(--surface-border)">
          <div class="text-xs text-muted-color mb-1">{{ t('report-earnings-vs-expenses.monthly-portfolio-income') }}</div>
          <FinanceMoney :value="avgMonthlyDividendsBRL" class="text-base md:text-lg font-bold text-green-600" />
          <div v-if="avgMonthlyFiBRL > 0" class="text-[10px] text-muted-color mt-0.5">
            {{ t('report-earnings-vs-expenses.fi-included') }}:
            <FinanceMoney :value="avgMonthlyFiBRL" />
          </div>
        </div>
        <div class="rounded-lg p-3 md:p-4 text-center" style="background-color: var(--surface-card); border: 1px solid var(--surface-border)">
          <div class="text-xs text-muted-color mb-1">{{ t('report-earnings-vs-expenses.monthly-expenses') }}</div>
          <FinanceMoney :value="totalMonthlyExpenses" class="text-base md:text-lg font-bold" />
        </div>
        <div class="rounded-lg p-3 md:p-4 text-center" style="background-color: var(--surface-card); border: 1px solid var(--surface-border)">
          <div class="text-xs text-muted-color mb-1">{{ t('report-earnings-vs-expenses.coverage') }}</div>
          <div class="text-base md:text-lg font-bold" :class="coveragePercent >= 100 ? 'text-green-600' : coveragePercent >= 50 ? 'text-yellow-500' : 'text-red-500'">
            {{ coveragePercent.toFixed(1) }}%
          </div>
        </div>
        <div class="rounded-lg p-3 md:p-4 text-center" style="background-color: var(--surface-card); border: 1px solid var(--surface-border)">
          <div class="text-xs text-muted-color mb-1">
            {{ surplusAmount > 0 ? t('report-earnings-vs-expenses.surplus') : t('report-earnings-vs-expenses.gap-to-cover') }}
          </div>
          <FinanceMoney
            v-if="surplusAmount > 0"
            :value="surplusAmount"
            class="text-base md:text-lg font-bold text-green-600"
          />
          <FinanceMoney
            v-else
            :value="gapAmount"
            class="text-base md:text-lg font-bold text-orange-500"
          />
        </div>
      </div>

      <!-- Progress bar section -->
      <div class="mb-6">
        <h3 class="text-sm font-semibold mb-3">{{ t('report-earnings-vs-expenses.expense-coverage') }}</h3>

        <!-- Segmented progress bar -->
        <div class="flex w-full h-8 md:h-10 rounded-lg overflow-hidden mb-2">
          <div
            v-for="seg in categorySegments"
            :key="seg.name"
            class="relative overflow-hidden border-r last:border-r-0"
            style="border-color: rgba(255,255,255,0.3)"
            :style="{ width: seg.widthPercent + '%', minWidth: seg.widthPercent > 0 ? '2px' : '0' }"
          >
            <!-- Uncovered background -->
            <div class="absolute inset-0 opacity-20" :style="{ backgroundColor: seg.color }"></div>
            <!-- Covered foreground -->
            <div
              class="absolute inset-y-0 left-0 transition-all duration-700 ease-out"
              :style="{ width: seg.coveredPercent + '%', backgroundColor: seg.color }"
            ></div>
          </div>
        </div>

        <!-- Category labels below bar (desktop) -->
        <div class="hidden md:flex w-full mb-1">
          <div
            v-for="seg in categorySegments"
            :key="seg.name + '-label'"
            class="overflow-hidden px-0.5"
            :style="{ width: seg.widthPercent + '%' }"
          >
            <div class="text-xs font-medium truncate" :style="{ color: seg.color }">
              {{ seg.name }}
            </div>
          </div>
        </div>

        <!-- Category amounts below bar (desktop) -->
        <div class="hidden md:flex w-full mb-3">
          <div
            v-for="seg in categorySegments"
            :key="seg.name + '-amount'"
            class="overflow-hidden px-0.5"
            :style="{ width: seg.widthPercent + '%' }"
          >
            <div class="text-xs text-muted-color">
              <FinanceMoney :value="seg.amount" :fraction-digits="0" />
            </div>
          </div>
        </div>

        <!-- Coverage summary -->
        <div class="text-sm text-muted-color mt-2">
          {{ t('report-earnings-vs-expenses.coverage-summary', { covered: categoriesFullyCovered, total: categorySegments.length }) }}
        </div>
      </div>

      <!-- Category breakdown -->
      <div class="mb-6">
        <h3 class="text-sm font-semibold mb-3">{{ t('report-earnings-vs-expenses.category-details') }}</h3>

        <!-- Desktop table -->
        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b" style="border-color: var(--surface-border)">
                <th class="text-left py-2 px-3">{{ t('report-earnings-vs-expenses.category') }}</th>
                <th class="text-right py-2 px-3">{{ t('report-earnings-vs-expenses.avg-expense') }}</th>
                <th class="text-right py-2 px-3">{{ t('report-earnings-vs-expenses.covered-amount') }}</th>
                <th class="text-right py-2 px-3">{{ t('report-earnings-vs-expenses.remaining') }}</th>
                <th class="text-right py-2 px-3">{{ t('report-earnings-vs-expenses.status') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="seg in categorySegments"
                :key="seg.name"
                class="border-b"
                style="border-color: var(--surface-border)"
              >
                <td class="py-2 px-3">
                  <div class="flex items-center gap-2">
                    <span class="inline-block w-3 h-3 rounded-sm flex-shrink-0"
                          :style="{ backgroundColor: seg.color }"></span>
                    <span>{{ seg.name }}</span>
                    <span class="text-xs text-muted-color">({{ seg.group }})</span>
                  </div>
                </td>
                <td class="text-right py-2 px-3">
                  <FinanceMoney :value="seg.amount" />
                </td>
                <td class="text-right py-2 px-3">
                  <span class="text-green-600"><FinanceMoney :value="seg.covered" /></span>
                </td>
                <td class="text-right py-2 px-3">
                  <span class="text-orange-500"><FinanceMoney :value="seg.remaining" /></span>
                </td>
                <td class="text-right py-2 px-3">
                  <span :class="seg.fullyCovered ? 'text-green-600 font-semibold' : 'text-muted-color'">
                    {{ seg.coveredPercent.toFixed(1) }}%
                    <i v-if="seg.fullyCovered" class="pi pi-check-circle ml-1"></i>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Mobile cards -->
        <div class="md:hidden space-y-2">
          <div
            v-for="seg in categorySegments"
            :key="seg.name"
            class="p-3 rounded-lg border"
            style="border-color: var(--surface-border)"
          >
            <div class="flex items-center justify-between mb-2">
              <div class="flex items-center gap-2">
                <span class="inline-block w-3 h-3 rounded-sm"
                      :style="{ backgroundColor: seg.color }"></span>
                <span class="font-medium text-sm">{{ seg.name }}</span>
                <span class="text-xs text-muted-color">({{ seg.group }})</span>
              </div>
              <span :class="['text-sm font-semibold', seg.fullyCovered ? 'text-green-600' : 'text-muted-color']">
                {{ seg.coveredPercent.toFixed(1) }}%
                <i v-if="seg.fullyCovered" class="pi pi-check-circle ml-1"></i>
              </span>
            </div>

            <!-- Mini progress bar -->
            <div class="relative w-full h-2 rounded-full overflow-hidden mb-2">
              <div class="absolute inset-0 rounded-full" :style="{ backgroundColor: seg.color, opacity: 0.2 }"></div>
              <div class="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
                   :style="{ width: seg.coveredPercent + '%', backgroundColor: seg.color }">
              </div>
            </div>

            <div class="flex justify-between text-xs text-muted-color">
              <span>{{ t('report-earnings-vs-expenses.avg-expense') }}: <FinanceMoney :value="seg.amount" /></span>
              <span class="text-green-600">{{ t('report-earnings-vs-expenses.covered-amount') }}: <FinanceMoney :value="seg.covered" /></span>
            </div>
          </div>
        </div>
      </div>

      <!-- Projection chart -->
      <div v-if="projectionChartData" class="mb-6">
        <h3 class="text-sm font-semibold mb-1">{{ t('report-earnings-vs-expenses.projection-title') }}</h3>
        <p class="text-xs text-muted-color mb-3">{{ t('report-earnings-vs-expenses.projection-description') }}</p>

        <!-- Configurable parameters -->
        <div class="grid grid-cols-2 md:grid-cols-5 gap-4 mb-4">
          <div class="flex flex-col min-w-0">
            <label class="text-xs text-muted-color min-h-[2rem] flex items-end pb-1 gap-1">
              {{ t('report-earnings-vs-expenses.projection-real-economy-growth') }}
              <i class="pi pi-info-circle text-surface-400 cursor-help" v-tooltip.top="t('report-earnings-vs-expenses.projection-real-economy-growth-tooltip')" />
            </label>
            <InputNumber v-model="projRealEconomyGrowth" :min="0" :max="100" :step="0.5"
                         suffix="%" :useGrouping="false" class="w-full" />
          </div>
          <div class="flex flex-col min-w-0">
            <label class="text-xs text-muted-color min-h-[2rem] flex items-end pb-1 gap-1">
              {{ t('report-earnings-vs-expenses.projection-fi-yield') }}
              <i class="pi pi-info-circle text-surface-400 cursor-help" v-tooltip.top="t('report-earnings-vs-expenses.projection-fi-yield-tooltip')" />
            </label>
            <InputNumber v-model="projFiAvgYield" :min="0" :max="100" :step="0.5"
                         suffix="%" :useGrouping="false" class="w-full" />
          </div>
          <div class="flex flex-col min-w-0">
            <label class="text-xs text-muted-color min-h-[2rem] flex items-end pb-1 gap-1">
              {{ t('report-earnings-vs-expenses.projection-expense-inflation') }}
              <i class="pi pi-info-circle text-surface-400 cursor-help" v-tooltip.top="t('report-earnings-vs-expenses.projection-expense-inflation-tooltip')" />
            </label>
            <InputNumber v-model="projExpenseInflation" :min="0" :max="100" :step="1"
                         suffix="%" :useGrouping="false" class="w-full" />
          </div>
          <div class="flex flex-col min-w-0">
            <label class="text-xs text-muted-color min-h-[2rem] flex items-end pb-1 gap-1">
              {{ t('report-earnings-vs-expenses.projection-monthly-contribution') }}
              <i class="pi pi-info-circle text-surface-400 cursor-help" v-tooltip.top="t('report-earnings-vs-expenses.projection-monthly-contribution-tooltip')" />
            </label>
            <InputNumber v-model="projMonthlyContribution" :min="0" :step="500"
                         prefix="R$ " :useGrouping="true" class="w-full" />
          </div>
          <div class="flex flex-col min-w-0">
            <label class="text-xs text-muted-color min-h-[2rem] flex items-end pb-1 gap-1">
              {{ t('report-earnings-vs-expenses.projection-portfolio-yield') }}
              <i class="pi pi-info-circle text-surface-400 cursor-help" v-tooltip.top="t('report-earnings-vs-expenses.projection-portfolio-yield-tooltip')" />
            </label>
            <InputNumber v-model="projPortfolioYield" :min="0" :max="100" :step="0.5"
                         suffix="%" :useGrouping="false" class="w-full" />
          </div>
        </div>

        <!-- Blended growth rate breakdown -->
        <div class="mb-3 p-2 rounded-lg text-xs flex items-start gap-2" style="background-color: var(--surface-ground)">
          <i class="pi pi-calculator text-blue-500 mt-0.5"></i>
          <span class="text-muted-color">
            {{ t('report-earnings-vs-expenses.blended-growth-info', {
              realPct: (realEconomyPct * 100).toFixed(0),
              realGrowth: (projRealEconomyGrowth + projExpenseInflation).toFixed(1),
              fiPct: (fixedIncomePct * 100).toFixed(0),
              fiYield: projFiAvgYield.toFixed(1),
              blended: blendedDividendGrowth.toFixed(1)
            }) }}
          </span>
        </div>

        <!-- Info: savings grow with inflation -->
        <div v-if="projMonthlyContribution > 0" class="mb-3 p-2 rounded-lg text-xs flex items-start gap-2" style="background-color: var(--surface-ground)">
          <i class="pi pi-info-circle text-blue-500 mt-0.5"></i>
          <span class="text-muted-color">{{ t('report-earnings-vs-expenses.savings-inflation-info') }}</span>
        </div>

        <!-- Chart -->
        <div class="relative" style="height: 320px">
          <Chart type="line" :data="projectionChartData" :options="projectionChartOptions" class="w-full h-full" />
        </div>

        <!-- Coverage message -->
        <div class="mt-3 text-sm font-medium"
             :class="coveragePercent >= 100 ? 'text-green-600' : projectionData?.coverageYear ? 'text-blue-600' : 'text-orange-500'">
          <i class="pi pi-info-circle mr-1"></i>
          {{ projectionMessage }}
        </div>
      </div>

      <!-- Retirement optimization suggestions -->
      <div v-if="optimizationScenarios && optimizationScenarios.scenarios.length > 0" class="mb-6">
        <h3 class="text-sm font-semibold mb-1">{{ t('report-earnings-vs-expenses.optimization-title') }}</h3>
        <p class="text-xs text-muted-color mb-3">{{ t('report-earnings-vs-expenses.optimization-description') }}</p>

        <!-- Current trajectory -->
        <div class="p-3 rounded-lg mb-3" style="background-color: var(--surface-card); border: 1px solid var(--surface-border)">
          <div class="flex items-center gap-2 text-sm">
            <i class="pi pi-flag text-muted-color"></i>
            <span class="font-medium">{{ t('report-earnings-vs-expenses.optimization-current') }}:</span>
            <span v-if="optimizationScenarios.currentYears === 0" class="text-green-600 font-semibold">
              {{ t('report-earnings-vs-expenses.optimization-fi-reached') }}
            </span>
            <span v-else-if="optimizationScenarios.currentYears != null" class="font-semibold">
              {{ t('report-earnings-vs-expenses.optimization-fi-in-years', {
                years: optimizationScenarios.currentYears,
                year: optimizationScenarios.currentFiYear
              }) }}
            </span>
            <span v-else class="text-orange-500 font-semibold">
              {{ t('report-earnings-vs-expenses.optimization-fi-beyond', { max: 50 }) }}
            </span>
          </div>
        </div>

        <!-- Scenario cards -->
        <div class="space-y-2">
          <div
            v-for="scenario in optimizationScenarios.scenarios"
            :key="scenario.key"
            class="p-3 rounded-lg flex flex-col md:flex-row md:items-center gap-2 md:gap-4"
            style="background-color: var(--surface-card); border: 1px solid var(--surface-border)"
          >
            <!-- Scenario description -->
            <div class="flex items-center gap-2 flex-1 min-w-0">
              <i class="pi pi-arrow-right-arrow-left text-blue-500 flex-shrink-0"></i>
              <div class="min-w-0">
                <div class="text-sm font-medium">
                  {{ t('report-earnings-vs-expenses.optimization-' + scenario.key) }}
                </div>
                <div class="text-xs text-muted-color">
                  {{ t('report-earnings-vs-expenses.optimization-savings-increase') }}:
                  <FinanceMoney :value="scenario.redirectAmount" :fraction-digits="0" />/{{ t('report-earnings-vs-expenses.optimization-month') }}
                </div>
              </div>
            </div>

            <!-- Result -->
            <div class="flex items-center gap-3 flex-shrink-0 pl-7 md:pl-0">
              <span v-if="scenario.years === 0" class="text-sm text-green-600 font-semibold">
                {{ t('report-earnings-vs-expenses.optimization-fi-reached') }}
              </span>
              <span v-else-if="scenario.years != null" class="text-sm font-semibold">
                {{ t('report-earnings-vs-expenses.optimization-fi-in-years', {
                  years: scenario.years,
                  year: scenario.fiYear
                }) }}
              </span>
              <span v-else class="text-sm text-orange-500">
                {{ t('report-earnings-vs-expenses.optimization-fi-beyond', { max: 50 }) }}
              </span>

              <span
                v-if="scenario.yearsSaved != null && scenario.yearsSaved > 0"
                class="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700"
              >
                -{{ scenario.yearsSaved }} {{ t('report-earnings-vs-expenses.optimization-years') }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- Info footer -->
      <div class="text-xs text-muted-color border-t pt-3" style="border-color: var(--surface-border)">
        <p v-if="excludedCategories.length > 0" class="mb-1">
          <i class="pi pi-info-circle mr-1"></i>
          {{ t('report-earnings-vs-expenses.excluded-note', { categories: excludedCategories.join(', ') }) }}
        </p>
        <p>
          <i class="pi pi-calendar mr-1"></i>
          {{ t('report-earnings-vs-expenses.data-note', { budgetMonths: monthsWithBudgetData, periodMonths: totalPeriodMonths }) }}
        </p>
        <p class="mt-1">
          <i class="pi pi-money-bill mr-1"></i>
          {{ t('report-earnings-vs-expenses.exchange-rate-note', { rate: usdBrlRate.toFixed(2) }) }}
        </p>
      </div>
    </template>
  </div>
</template>
