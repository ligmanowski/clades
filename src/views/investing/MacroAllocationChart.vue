<script setup lang="ts">
import { ref, onMounted, watch, computed } from 'vue'
import { useRouter } from 'vue-router'
import FinancePieChart from '@/components/chart/FinancePieChart.vue'
import { AllocationService } from '@/services/AllocationService'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'

const router = useRouter()
// Adjust this to match your route (name or path) to Allocation.vue
const ALLOCATION_ROUTE = { name: 'macro-allocation' } // e.g. or: '/portfolio/allocation'

/* Portfolio selection state */
const { loading: pfLoading, error: pfError, selectedId } = UsePortfolioSelection()
const portfolioId = computed(() => selectedId.value || null)

/* Chart state */
const chartData = ref<{ labels: string[]; values: number[]; backgroundColors: string[] }>({
  labels: [],
  values: [],
  backgroundColors: [],
})
const hasData = ref(false)
const loading = ref(true)
const error = ref<string | null>(null)

/* Colors for slices (keep count >= number of categories) */
const pieColors = [
  '#42A5F5', '#66BB6A', '#FFA726', '#EF5350', '#AB47BC', '#29B6F6',
  '#9CCC65', '#FF7043', '#D32F2F', '#7E57C2', '#26A69A', '#FFCA28'
]

async function load() {
  if (!portfolioId.value) {
    chartData.value = { labels: [], values: [], backgroundColors: [] }
    hasData.value = false
    loading.value = false
    return
  }

  loading.value = true
  error.value = null
  try {
    const resp = await AllocationService.getAllocation(portfolioId.value)
    const m = resp?.macroAllocation

    if (!m) {
      hasData.value = false
      chartData.value = { labels: [], values: [], backgroundColors: [] }
      return
    }

    // Build entries (backend uses decimals 0..1; chart expects %)
    const entries = [
      ['Fixed Income', m.fixedIncomeAllocation],
      ['FIIs', m.fiiAllocation],
      ['REITs', m.reitAllocation],
      ['Home Stocks', m.homeStocksAllocation],
      ['International Stocks', m.internationalStocksAllocation],
      ['Alternative Assets', m.alternativeAssetsAllocation],
      ['Cash', m.cashAllocation],
      ['Private Equity', m.privateEquityAllocation],
      ['Direct Real Estate', m.directRealEstateAllocation],
      ['Crypto', m.cryptoAllocation],
      ['Home ETF', m.homeETFAllocation],
      ['International ETF', m.internationalETFAllocation],
    ] as const

    const filtered = entries
      .map(([label, val], i) => ({
        label,
        value: Number(val ?? 0) * 100,
        color: pieColors[i % pieColors.length],
      }))
      .filter(x => x.value > 0)

    hasData.value = filtered.length > 0
    chartData.value = {
      labels: filtered.map(x => x.label),
      values: filtered.map(x => x.value),
      backgroundColors: filtered.map(x => x.color),
    }
  } catch (e) {
    console.error(e)
    error.value = 'Failed to load macro allocation chart.'
  } finally {
    loading.value = false
  }
}

function goToAllocation() {
  // Try by name; if your app uses a path, swap below
  router.push(ALLOCATION_ROUTE as any).catch(() => router.push('/portfolio/allocation'))
}

onMounted(load)
watch(() => portfolioId.value, () => load(), { immediate: true })
</script>

<template>
  <div class="card">
    <h2 class="text-lg font-semibold mb-4">Macro Allocation (Chart)</h2>

    <!-- Selection / portfolio load states -->
    <div v-if="pfLoading || loading">Loading chart...</div>
    <div v-else-if="pfError" class="text-red-500">{{ pfError }}</div>
    <div v-else-if="error" class="text-red-500">{{ error }}</div>

    <!-- No data -> CTA -->
    <div v-else-if="!hasData" class="flex items-center gap-3">
      <span>No macro allocation found for the selected portfolio.</span>
      <button class="px-3 py-2 bg-primary text-white rounded" @click="goToAllocation">
        Add macro allocation
      </button>
    </div>

    <!-- Chart -->
    <div v-else>
      <FinancePieChart :data="chartData" :doughnut="true" />
    </div>
  </div>
</template>

<style scoped>
.card {
  padding: 1.5rem;
  background-color: var(--surface-card);
  border-radius: 0.5rem;
  box-shadow: var(--shadow-2);
}
</style>
