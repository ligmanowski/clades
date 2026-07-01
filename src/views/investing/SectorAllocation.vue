<template>
  <div
    class="p-3 sm:p-4 md:p-6 rounded-xl mt-4 sm:mt-6 md:mt-8"
    :style="{ backgroundColor: 'var(--surface-card)', color: 'var(--text-color)' }"
  >
    <!-- Portfolio selector -->
    <FinancePortfolioSelector class="mb-2 sm:mb-4" @change="onPortfolioChanged" />

    <h3 class="text-xl sm:text-2xl font-semibold mb-1 sm:mb-2">{{ t('sector-allocation.title') }}</h3>
    <p class="text-muted-color text-sm sm:text-base mb-4 sm:mb-6">{{ t('sector-allocation.description') }}</p>

    <!-- Guard: require a selection -->
    <div v-if="!pf.ready" class="text-muted-color">{{ t('sector-allocation.loading-portfolios') }}</div>
    <div v-else-if="!selectedId" class="text-muted-color">
      {{ t('sector-allocation.select-portfolio') }}
    </div>
    <div v-else-if="loading" class="text-muted-color">{{ t('sector-allocation.loading') }}</div>

    <div v-else>
      <!-- Warning if no assets at all -->
      <div
        v-if="totalAssetsInPortfolio === 0"
        class="mb-4 sm:mb-6 p-3 sm:p-4 rounded border flex items-start sm:items-center gap-2 sm:gap-3"
        :style="{ borderColor: 'var(--yellow-500)', backgroundColor: 'var(--yellow-50)' }"
      >
        <i class="pi pi-exclamation-triangle text-lg sm:text-2xl flex-shrink-0 mt-0.5 sm:mt-0" style="color: var(--yellow-600)"></i>
        <div>
          <p class="font-medium" style="color: var(--yellow-800)">{{ t('sector-allocation.no-assets-warning') }}</p>
          <p class="text-sm" style="color: var(--yellow-700)">{{ t('sector-allocation.no-assets-redirect') }}</p>
        </div>
      </div>

      <!-- Global actions: Expand/Collapse -->
      <div class="flex justify-end items-center mb-4" v-if="hasAnyAllocatableSectors">
        <div class="flex gap-3">
          <FinanceIconButton icon="pi pi-plus" :aria-label="t('sector-allocation.expand-all')" class="text-xl" v-tooltip.bottom="t('sector-allocation.expand-all')" @click="expandAll" />
          <FinanceIconButton icon="pi pi-minus" :aria-label="t('sector-allocation.collapse-all')" class="text-xl" v-tooltip.bottom="t('sector-allocation.collapse-all')" @click="collapseAll" />
        </div>
      </div>

      <!-- Sector Allocation Accordions by Asset Type -->
      <div class="space-y-2">
        <FinanceAccordion
          v-for="assetType in activeAssetTypes"
          :key="`${assetType.value}-${accKey}`"
          :title="assetType.label"
          :icon="getAssetTypeIcon(assetType.value)"
          :badge="getSectorCountForType(assetType.value)"
          :rightText="`${t('sector-allocation.total')}: ${formatPercentage(getSectorTotalForType(assetType.value))} / ${t('sector-allocation.macro')}: ${formatPercentage(getMacroAllocationForType(assetType.value))}`"
          :defaultOpen="allOpen"
        >
          <!-- Total warning if over/under allocated -->
          <div v-if="Math.abs(getSectorTotalForType(assetType.value) - getMacroAllocationForType(assetType.value)) > 0.001" class="mb-3 p-2 rounded text-sm"
            :class="getSectorTotalForType(assetType.value) > getMacroAllocationForType(assetType.value) ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'">
            <i class="pi pi-exclamation-triangle mr-2"></i>
            {{ getSectorTotalForType(assetType.value) > getMacroAllocationForType(assetType.value)
               ? t('sector-allocation.over-allocated')
               : t('sector-allocation.under-allocated') }}
          </div>

          <!-- Sector data - only sectors with assets -->
          <div v-if="getSectorsWithAssetsForType(assetType.value).length > 0">

          <!-- MOBILE: Stacked cards (below md) -->
          <div class="md:hidden space-y-3">
            <div
              v-for="sectorData in getSectorsWithAssetsForType(assetType.value)"
              :key="sectorData.sector"
              class="p-3 rounded-lg border"
              :style="{ borderColor: 'var(--surface-border)' }"
            >
              <!-- Row 1: Sector name + Actions -->
              <div class="flex justify-between items-start mb-2">
                <div class="font-medium text-sm">
                  {{ t(`sector-allocation.sectors.${sectorKey(sectorData.sector)}`) }}
                </div>
                <div class="flex gap-1">
                  <template v-if="editingId === sectorData.editKey">
                    <button class="p-1.5 rounded hover:bg-green-100 text-green-600" @click="saveEdit(sectorData)">
                      <i class="pi pi-check text-sm"></i>
                    </button>
                    <button class="p-1.5 rounded hover:bg-gray-100 text-gray-600" @click="cancelEdit">
                      <i class="pi pi-times text-sm"></i>
                    </button>
                  </template>
                  <template v-else>
                    <button class="p-1.5 rounded hover:bg-blue-100 text-blue-600" @click="startEdit(sectorData)">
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
                    :class="getAllocationBarClass(sectorData.currentPercentage, sectorData.targetPercentage)"
                    :style="{ width: getBarWidth(sectorData.currentPercentage, sectorData.targetPercentage, assetType.value) }"
                  ></div>
                </div>
                <div
                  v-if="sectorData.targetPercentage > 0"
                  class="absolute top-0 bottom-0 w-0.5 border-l-2 border-dotted border-surface-500 z-10 transition-all"
                  :style="{ left: getTargetMarkerPosition(sectorData.targetPercentage, assetType.value) }"
                ></div>
              </div>

              <!-- Row 3: Current | Target | Gap -->
              <div class="flex justify-between text-xs mb-2">
                <span>{{ t('sector-allocation.current') }}: {{ formatPercentage(sectorData.currentPercentage) }}</span>
                <span>
                  {{ t('sector-allocation.target') }}:
                  <template v-if="editingId === sectorData.editKey">
                    <input
                      v-model.number="editForm.targetPercentage"
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      class="w-14 px-1 py-0.5 border rounded text-center text-xs"
                      :style="{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--surface-border)', color: 'var(--text-color)' }"
                      @keyup.enter="saveEdit(sectorData)"
                      @keyup.escape="cancelEdit"
                    />
                  </template>
                  <template v-else>
                    <span class="font-semibold">{{ formatPercentage(sectorData.targetPercentage) }}</span>
                  </template>
                </span>
                <span :class="getGapClass(sectorData.currentPercentage, sectorData.targetPercentage)">
                  {{ t('sector-allocation.gap') }}: {{ formatGap(sectorData.currentPercentage, sectorData.targetPercentage) }}
                </span>
              </div>

              <!-- Row 4: Tickers -->
              <div v-if="sectorData.tickers.length > 0 || sectorData.etfContributions.length > 0" class="text-xs text-muted-color flex flex-wrap gap-1 items-center mb-1">
                <span v-if="sectorData.tickers.length > 0">{{ sectorData.tickers.join(', ') }}</span>
                <span v-if="sectorData.tickers.length > 0 && sectorData.etfContributions.length > 0" class="mx-1">•</span>
                <template v-for="etf in sectorData.etfContributions" :key="etf.assetId">
                  <a href="#" class="text-primary hover:underline font-medium" @click.prevent="openEtfHoldingsDialog(etf, sectorData.sector)">
                    {{ etf.ticker }} ({{ formatEtfWeight(etf.sectorWeight) }})
                  </a>
                </template>
              </div>

              <!-- Row 5: Money to balance -->
              <div
                v-if="getMoneyToBalance(sectorData.currentPercentage, sectorData.targetPercentage, assetType.value) !== null"
                class="text-xs text-green-600"
              >
                <i class="pi pi-plus-circle mr-1" style="font-size: 0.65rem;"></i>
                {{ formatMoneyToBalance(sectorData.currentPercentage, sectorData.targetPercentage, assetType.value) }}
                {{ t('sector-allocation.to-balance') }}
              </div>
            </div>
          </div>

          <!-- DESKTOP: Table (md and above) -->
          <div class="hidden md:block">
          <table class="w-full">
            <thead>
              <tr class="text-left text-sm text-muted-color border-b" :style="{ borderColor: 'var(--surface-border)' }">
                <th class="py-2 px-2">{{ t('sector-allocation.sector') }}</th>
                <th class="py-2 px-2" colspan="3">
                  <div class="flex items-center gap-3">
                    <div class="flex-1 text-center">{{ t('sector-allocation.allocation-progress') }}</div>
                    <div class="w-16 text-center">{{ t('sector-allocation.current') }}</div>
                    <div class="w-20 text-center">{{ t('sector-allocation.target') }}</div>
                    <div class="w-16 text-center">{{ t('sector-allocation.gap') }}</div>
                  </div>
                </th>
                <th class="py-2 px-2 text-right">{{ t('sector-allocation.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="sectorData in getSectorsWithAssetsForType(assetType.value)"
                :key="sectorData.sector"
                class="border-b"
                :style="{ borderColor: 'var(--surface-border)' }"
              >
                <td class="py-3 px-2">
                  <div class="font-medium">
                    {{ t(`sector-allocation.sectors.${sectorKey(sectorData.sector)}`) }}
                  </div>
                  <div class="text-xs text-muted-color flex flex-wrap gap-1 items-center">
                    <span v-if="sectorData.tickers.length > 0">
                      {{ sectorData.tickers.join(', ') }}
                    </span>
                    <span v-if="sectorData.tickers.length > 0 && sectorData.etfContributions.length > 0" class="mx-1">•</span>
                    <template v-for="etf in sectorData.etfContributions" :key="etf.assetId">
                      <a
                        href="#"
                        class="text-primary hover:underline font-medium"
                        @click.prevent="openEtfHoldingsDialog(etf, sectorData.sector)"
                        :title="t('sector-allocation.view-etf-holdings')"
                      >
                        {{ etf.ticker }} ({{ formatEtfWeight(etf.sectorWeight) }})
                      </a>
                    </template>
                  </div>
                  <div
                    v-if="getMoneyToBalance(sectorData.currentPercentage, sectorData.targetPercentage, assetType.value) !== null"
                    class="text-xs text-green-600 mt-1"
                  >
                    <i class="pi pi-plus-circle mr-1" style="font-size: 0.65rem;"></i>
                    {{ formatMoneyToBalance(sectorData.currentPercentage, sectorData.targetPercentage, assetType.value) }}
                    {{ t('sector-allocation.to-balance') }}
                  </div>
                </td>
                <td class="py-3 px-2" colspan="3">
                  <div class="flex items-center gap-3">
                    <div class="w-full relative h-5">
                      <div class="absolute inset-0 bg-surface-200 rounded-full overflow-hidden">
                        <div
                          class="h-full transition-all rounded-full"
                          :class="getAllocationBarClass(sectorData.currentPercentage, sectorData.targetPercentage)"
                          :style="{ width: getBarWidth(sectorData.currentPercentage, sectorData.targetPercentage, assetType.value) }"
                        ></div>
                      </div>
                      <div
                        v-if="sectorData.targetPercentage > 0"
                        class="absolute top-0 bottom-0 w-0.5 border-l-2 border-dotted border-surface-500 z-10 transition-all"
                        :style="{ left: getTargetMarkerPosition(sectorData.targetPercentage, assetType.value) }"
                      ></div>
                    </div>
                    <div class="w-16 text-center text-sm">
                      {{ formatPercentage(sectorData.currentPercentage) }}
                    </div>
                    <div class="w-20 text-center">
                      <template v-if="editingId === sectorData.editKey">
                        <input
                          v-model.number="editForm.targetPercentage"
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          class="w-16 px-2 py-1 border rounded text-center text-sm"
                          :style="{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--surface-border)', color: 'var(--text-color)' }"
                          @keyup.enter="saveEdit(sectorData)"
                          @keyup.escape="cancelEdit"
                        />
                      </template>
                      <template v-else>
                        <span class="text-sm font-semibold">
                          {{ formatPercentage(sectorData.targetPercentage) }}
                        </span>
                      </template>
                    </div>
                    <div class="w-16 text-center">
                      <span class="text-xs" :class="getGapClass(sectorData.currentPercentage, sectorData.targetPercentage)">
                        {{ formatGap(sectorData.currentPercentage, sectorData.targetPercentage) }}
                      </span>
                    </div>
                  </div>
                </td>
                <td class="py-3 px-2 text-right">
                  <div class="flex justify-end gap-2">
                    <template v-if="editingId === sectorData.editKey">
                      <button
                        class="p-2 rounded hover:bg-green-100 text-green-600"
                        @click="saveEdit(sectorData)"
                        v-tooltip.top="t('sector-allocation.save')"
                      >
                        <i class="pi pi-check"></i>
                      </button>
                      <button
                        class="p-2 rounded hover:bg-gray-100 text-gray-600"
                        @click="cancelEdit"
                        v-tooltip.top="t('sector-allocation.cancel')"
                      >
                        <i class="pi pi-times"></i>
                      </button>
                    </template>
                    <template v-else>
                      <button
                        class="p-2 rounded hover:bg-blue-100 text-blue-600"
                        @click="startEdit(sectorData)"
                        v-tooltip.top="t('sector-allocation.edit')"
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

          </div>

          <!-- Message for empty sectors -->
          <div
            v-if="getSectorsWithoutAssetsForType(assetType.value).length > 0"
            class="mt-3 p-3 rounded text-sm"
            :style="{ backgroundColor: 'var(--surface-ground)', color: 'var(--text-color-secondary)' }"
          >
            <div class="flex items-center gap-2 mb-1">
              <i class="pi pi-info-circle"></i>
              <span>{{ t('sector-allocation.other-sectors-hint') }}</span>
            </div>
            <div class="text-xs italic">
              {{ getSectorsWithoutAssetsForType(assetType.value).map(s => t(`sector-allocation.sectors.${sectorKey(s)}`)).join(', ') }}
            </div>
          </div>

          <!-- No sectors with assets message -->
          <div
            v-if="getSectorsWithAssetsForType(assetType.value).length === 0"
            class="p-4 text-center text-muted-color"
          >
            <i class="pi pi-inbox text-2xl mb-2"></i>
            <p>{{ t('sector-allocation.no-sectors-with-assets') }}</p>
          </div>
        </FinanceAccordion>
      </div>
    </div>

    <!-- Info Message -->
    <div
      v-if="hasAnyAllocatableSectors"
      class="mt-3 sm:mt-4 p-3 sm:p-4 rounded"
      :style="{
        backgroundColor: 'var(--blue-50)',
        color: 'var(--blue-900)',
        border: '1px solid var(--blue-200)'
      }"
    >
      <p class="text-sm mb-2">
        <strong>{{ t('sector-allocation.tip-title') }}:</strong> {{ t('sector-allocation.tip-description') }}
      </p>
      <p class="text-sm">
        <strong>{{ t('sector-allocation.tip-gap-title') }}:</strong> {{ t('sector-allocation.tip-gap-description') }}
      </p>
    </div>

    <!-- ETF Sector Holdings Dialog -->
    <Dialog
      v-model:visible="showEtfHoldingsDialog"
      :header="etfHoldingsData ? `${etfHoldingsData.etfTicker} - ${t('sector-allocation.holdings-in-sector', { sector: t('sector-allocation.sectors.' + sectorKey(etfHoldingsData.sector)) })}` : t('sector-allocation.etf-holdings')"
      modal
      :style="{ width: '95vw', maxWidth: '40rem' }"
      @hide="closeEtfHoldingsDialog"
    >
      <div v-if="etfHoldingsLoading" class="text-center py-4">
        <i class="pi pi-spin pi-spinner text-2xl"></i>
        <p class="mt-2 text-muted-color">{{ t('common.loading') }}</p>
      </div>

      <div v-else-if="etfHoldingsData" class="space-y-4">
        <!-- ETF Info Banner -->
        <div class="p-3 rounded-lg" :style="{ backgroundColor: 'var(--surface-ground)' }">
          <div class="font-semibold">{{ etfHoldingsData.etfTicker }} - {{ etfHoldingsData.etfName }}</div>
          <div class="text-sm text-muted-color">
            {{ t('sector-allocation.etf-sector-info', {
              sector: t('sector-allocation.sectors.' + sectorKey(etfHoldingsData.sector)),
              weight: formatEtfWeight(etfHoldingsData.sectorWeight)
            }) }}
          </div>
        </div>

        <!-- Holdings Table -->
        <DataTable
          v-if="etfHoldingsData.holdings.length > 0"
          :value="etfHoldingsData.holdings"
          stripedRows
          size="small"
          :paginator="etfHoldingsData.holdings.length > 10"
          :rows="10"
        >
          <Column field="ticker" :header="t('common.ticker')" sortable style="width: 20%"></Column>
          <Column field="name" :header="t('common.name')" sortable style="width: 60%">
            <template #body="{ data }">
              {{ data.name || '-' }}
            </template>
          </Column>
          <Column field="weight" :header="t('common.weight')" sortable style="width: 20%">
            <template #body="{ data }">
              {{ formatEtfWeight(data.weight) }}
            </template>
          </Column>
        </DataTable>

        <div v-else class="text-center py-4 text-muted-color">
          <i class="pi pi-info-circle text-xl mb-2"></i>
          <p>{{ t('sector-allocation.no-holdings-in-sector') }}</p>
        </div>

        <!-- Link to full ETF Analysis -->
        <div class="text-center pt-2 border-t" :style="{ borderColor: 'var(--surface-border)' }">
          <router-link
            :to="{ name: 'etf-analysis', query: { ticker: etfHoldingsData.etfTicker } }"
            class="text-primary hover:underline inline-flex items-center gap-2"
          >
            <i class="pi pi-external-link"></i>
            {{ t('sector-allocation.view-full-analysis') }}
          </router-link>
        </div>
      </div>

      <div v-else class="text-center py-4 text-muted-color">
        <i class="pi pi-exclamation-triangle text-2xl mb-2"></i>
        <p>{{ t('sector-allocation.no-etf-data') }}</p>
      </div>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import Dialog from 'primevue/dialog'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import FinancePortfolioSelector from '@/components/dropdown/FinancePortfolioSelector.vue'
import FinanceAccordion from '@/components/accordion/FinanceAccordion.vue'
import FinanceIconButton from '@/components/button/FinanceIconButton.vue'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { SectorAllocationService, GICS_SECTORS, FII_SECTORS, REIT_SECTORS, type SectorAllocation, type SectorComposition, type SectorCompositionAsset, type EtfSectorHoldingsResponse } from '@/services/SectorAllocationService'
import { AllocationService, type MacroAllocation } from '@/services/AllocationService'
import AssetRatioService, { type AssetTargetRatio } from '@/services/AssetRatioService'

const { t } = useI18n()

const props = defineProps<{
  showToast: (severity: string, summary: string, detail?: string) => void
}>()

/* ===== Portfolio selection ===== */
const pf = UsePortfolioSelection()
const { selectedId } = pf

/* ===== State ===== */
const loading = ref(false)
const allocations = ref<SectorAllocation[]>([])
const compositions = ref<SectorComposition[]>([])
const macroAllocation = ref<MacroAllocation | null>(null)
const assetRatios = ref<AssetTargetRatio[]>([])
const editingId = ref<string | null>(null)
const editForm = ref({ targetPercentage: 0 })

/* ===== Accordion State ===== */
const allOpen = ref(true)
const accKey = ref(0)
function expandAll() { allOpen.value = true; accKey.value++ }
function collapseAll() { allOpen.value = false; accKey.value++ }

/* ===== Constants ===== */
const gicsSectors = GICS_SECTORS
const fiiSectors = FII_SECTORS
const reitSectors = REIT_SECTORS

// Get the appropriate sectors list for an asset type
const getSectorsForAssetType = (assetType: string): readonly string[] => {
  switch (assetType) {
    case 'FII':
      return fiiSectors
    case 'REIT':
      return reitSectors
    default:
      return gicsSectors
  }
}

const assetTypes = [
  { value: 'HomeStocks', label: 'Brazilian Stocks' },
  { value: 'InternationalStocks', label: 'American Stocks' },
  { value: 'FII', label: 'Brazilian FIIs' },
  { value: 'REIT', label: 'American REITs' }
]

/* ===== Combined Sector Data Type ===== */
interface EtfContributionDisplay {
  assetId: string
  ticker: string
  sectorWeight: number
  totalValue: number
  hasSectorData: boolean
}

interface SectorDisplayData {
  sector: string
  assetType: string
  hasAssets: boolean
  assetCount: number
  tickers: string[]
  etfContributions: EtfContributionDisplay[]
  currentPercentage: number
  targetPercentage: number
  allocationId: string | null
  /** Unique key for editing (uses allocation ID if exists, otherwise generates one) */
  editKey: string
}

/* ===== ETF Holdings Dialog State ===== */
const showEtfHoldingsDialog = ref(false)
const etfHoldingsData = ref<EtfSectorHoldingsResponse | null>(null)
const etfHoldingsLoading = ref(false)
const selectedEtfSector = ref<string>('')

/* ===== Helpers ===== */
const sectorKey = (sector: string): string => {
  return sector.toLowerCase().replace(/\s+/g, '-')
}

const getAssetTypeIcon = (type: string): string => {
  const icons: Record<string, string> = {
    HomeStocks: 'pi pi-chart-line',
    InternationalStocks: 'pi pi-globe',
    FII: 'pi pi-building',
    REIT: 'pi pi-home'
  }
  return icons[type] || 'pi pi-box'
}

const formatPercentage = (ratio: number): string => {
  return `${(ratio * 100).toFixed(1)}%`
}

const formatGap = (current: number, target: number): string => {
  const gap = (target - current) * 100
  const sign = gap >= 0 ? '+' : ''
  return `${sign}${gap.toFixed(1)}%`
}

const getGapClass = (current: number, target: number): string => {
  const gap = target - current
  if (Math.abs(gap) < 0.01) return 'text-yellow-600' // Near-perfect
  if (gap > 0) return 'text-green-600' // Under-allocated: room to add
  return 'text-red-600' // Over-allocated: concentrated
}

/* ===== Progress Bar Helpers (Dynamic Quartile-based visualization) ===== */
/**
 * Dynamic quartile-based progress bar:
 * - Target marker position is DYNAMIC based on overall allocation state:
 *   - If most sectors are OVER-ALLOCATED → use 1st quartile (25%) so over-allocation is visible
 *   - If most sectors are ON-TARGET/UNDER-ALLOCATED → use 3rd quartile (75%) so bars appear fuller
 * - Current allocation bar scales relative to target position
 * This makes it instantly clear which sectors are over/under allocated
 */

// Cache for computed quartile per asset type
const quartileCache = ref<Record<string, number>>({})

/**
 * Calculate the appropriate quartile for an asset type based on allocation state.
 * Returns 0.75 (3rd quartile) if mostly on-target, 0.25 (1st quartile) if mostly over-allocated.
 */
const getTargetQuartileForAssetType = (assetType: string): number => {
  // Check cache first
  if (quartileCache.value[assetType] !== undefined) {
    return quartileCache.value[assetType]
  }

  const sectors = getSectorsWithAssetsForType(assetType)
  if (sectors.length === 0) return 0.75 // Default to 3rd quartile

  // Calculate average ratio (current/target) for sectors with targets
  const sectorsWithTargets = sectors.filter(s => s.targetPercentage > 0)
  if (sectorsWithTargets.length === 0) return 0.75

  const avgRatio = sectorsWithTargets.reduce((sum, s) => {
    return sum + (s.currentPercentage / s.targetPercentage)
  }, 0) / sectorsWithTargets.length

  // Find the max ratio to determine if any sector is significantly over-allocated
  const maxRatio = Math.max(...sectorsWithTargets.map(s => s.currentPercentage / s.targetPercentage))

  // Decision logic:
  // - If average ratio > 1.5 (50% over-allocated on average) OR max ratio > 2.5 → use 1st quartile (25%)
  // - Otherwise → use 3rd quartile (75%) for a fuller display
  let quartile: number
  if (avgRatio > 1.5 || maxRatio > 2.5) {
    quartile = 0.25 // 1st quartile - emphasize over-allocation
  } else {
    quartile = 0.75 // 3rd quartile - fuller bars when on-target
  }

  // Cache the result
  quartileCache.value[assetType] = quartile
  return quartile
}

// Clear quartile cache when data changes
watch([allocations, compositions, assetRatios], () => {
  quartileCache.value = {}
}, { deep: true })

const getAllocationBarClass = (current: number, target: number): string => {
  if (target === 0) return 'bg-gray-400' // No target set
  const ratio = target > 0 ? current / target : 0
  if (ratio >= 0.95 && ratio <= 1.05) return 'bg-yellow-400' // Near-perfect: limited room
  if (ratio < 0.95) return 'bg-green-400' // Under-allocated: room to add money
  return 'bg-red-400' // Over-allocated: concentrated risk
}

const getBarWidth = (current: number, target: number, assetType: string): string => {
  // Dynamic quartile-based: target is at the computed quartile position
  if (target === 0) {
    // No target set - show current as small bar (max 10%)
    return current > 0 ? `${Math.min(current * 100, 10)}%` : '0%'
  }

  const quartile = getTargetQuartileForAssetType(assetType)
  const ratio = current / target
  const widthPct = ratio * quartile * 100 // ratio * quartile position
  return `${Math.min(widthPct, 100)}%`
}

const getTargetMarkerPosition = (target: number, assetType: string): string => {
  // Target marker position is dynamic based on overall allocation state
  if (target === 0) return '0%'
  const quartile = getTargetQuartileForAssetType(assetType)
  return `${quartile * 100}%`
}

/* ===== Money-to-Balance Helpers ===== */
const isBrlAssetType = (assetType: string): boolean => {
  return assetType === 'HomeStocks' || assetType === 'FII'
}

// Total portfolio value in BRL (from assetRatios, all stored in portfolio currency = BRL)
const totalPortfolioValueBRL = computed(() => {
  return assetRatios.value.reduce((sum, r) => sum + (r.currentMarketValue || 0), 0)
})

// Exchange rate BRL→USD derived from comparing BRL values (assetRatios) vs native USD values (compositions)
const brlToUsdRate = computed(() => {
  const usdAssetTypes = ['InternationalStocks', 'REIT']
  // Sum of USD assets in BRL (from assetRatios)
  const usdTotalBRL = assetRatios.value
    .filter(r => usdAssetTypes.includes(r.assetType))
    .reduce((sum, r) => sum + (r.currentMarketValue || 0), 0)
  // Sum of USD assets in native USD (from compositions)
  const usdTotalNative = compositions.value
    .filter(c => usdAssetTypes.includes(c.assetType))
    .reduce((sum, c) => sum + (c.totalValue || 0), 0)
  if (usdTotalNative > 0 && usdTotalBRL > 0) {
    return usdTotalBRL / usdTotalNative
  }
  return 5.5 // Fallback exchange rate
})

/**
 * Calculate money needed to perfectly balance an under-allocated sector.
 * Returns the amount in the native currency (BRL or USD) or null if over-allocated/near-perfect.
 */
const getMoneyToBalance = (current: number, target: number, assetType: string): number | null => {
  const gap = target - current
  if (gap <= 0.001) return null // Over-allocated or near-perfect: no suggestion
  const gapBRL = gap * totalPortfolioValueBRL.value
  if (isBrlAssetType(assetType)) {
    return gapBRL
  }
  // Convert to USD
  return gapBRL / brlToUsdRate.value
}

const formatMoneyToBalance = (current: number, target: number, assetType: string): string => {
  const amount = getMoneyToBalance(current, target, assetType)
  if (amount === null || amount <= 0) return ''
  const currency = isBrlAssetType(assetType) ? 'BRL' : 'USD'
  const symbol = currency === 'BRL' ? 'R$' : 'US$'
  return `${symbol} ${amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/* ===== Computed ===== */
// Check if there are any assets in the portfolio at all
const totalAssetsInPortfolio = computed(() => {
  return compositions.value.reduce((sum, c) => sum + (c.assetCount || 0), 0)
})

// Only show asset types that have macro allocation set
const activeAssetTypes = computed(() => {
  return assetTypes.filter(type => getMacroAllocationForType(type.value) > 0)
})

// Check if there are any sectors that can have allocations
const hasAnyAllocatableSectors = computed(() => {
  return compositions.value.some(c => c.assetCount > 0)
})

// Get sectors WITH assets for a given asset type
const getSectorsWithAssetsForType = (assetType: string): SectorDisplayData[] => {
  const sectors = getSectorsForAssetType(assetType)
  return sectors
    .map(sector => {
      const composition = compositions.value.find(c => c.assetType === assetType && c.sector === sector)
      const allocation = allocations.value.find(a => a.assetType === assetType && a.sector === sector)

      // Separate direct holdings from ETF contributions
      const assets = composition?.assets || []
      const directHoldings = assets.filter(a => !a.isEtfContribution)
      const etfContributions = assets.filter(a => a.isEtfContribution)

      // Extract tickers from direct holdings only
      const tickers = directHoldings.map(a => a.identifier)

      // Build ETF contribution display data
      const etfContributionsList: EtfContributionDisplay[] = etfContributions.map(etf => ({
        assetId: etf.assetId,
        ticker: etf.identifier,
        sectorWeight: etf.etfSectorWeight || 0,
        totalValue: etf.etfTotalValue || 0,
        hasSectorData: etf.hasSectorData
      }))

      // Calculate current percentage from asset ratios
      // Sum the currentRatio of all assets in this sector
      let currentPercentage = 0
      for (const ticker of tickers) {
        const assetRatio = assetRatios.value.find(
          r => r.assetName?.toUpperCase() === ticker.toUpperCase()
        )
        if (assetRatio) {
          currentPercentage += assetRatio.currentRatio || 0
        }
      }
      // Also add ETF contributions (proportional to their sector weight)
      for (const etf of etfContributionsList) {
        const assetRatio = assetRatios.value.find(
          r => r.assetName?.toUpperCase() === etf.ticker.toUpperCase()
        )
        if (assetRatio && etf.sectorWeight > 0) {
          currentPercentage += (assetRatio.currentRatio || 0) * etf.sectorWeight
        }
      }

      // Generate a unique edit key - use allocation ID if exists, otherwise create a deterministic key
      const editKey = allocation?.id || `new-${assetType}-${sector}`

      return {
        sector,
        assetType,
        hasAssets: (composition?.assetCount || 0) > 0,
        assetCount: composition?.assetCount || 0,
        tickers,
        etfContributions: etfContributionsList,
        currentPercentage,
        targetPercentage: allocation?.targetPercentage || 0,
        allocationId: allocation?.id || null,
        editKey
      }
    })
    .filter(s => s.hasAssets)
}

// Get sector names WITHOUT assets for a given asset type
const getSectorsWithoutAssetsForType = (assetType: string): string[] => {
  const sectors = getSectorsForAssetType(assetType)
  return sectors.filter(sector => {
    const composition = compositions.value.find(c => c.assetType === assetType && c.sector === sector)
    return !composition || composition.assetCount === 0
  })
}

const getSectorCountForType = (assetType: string): number => {
  return compositions.value.filter(c => c.assetType === assetType && c.assetCount > 0).length
}

const getSectorTotalForType = (assetType: string): number => {
  const sectors = getSectorsWithAssetsForType(assetType)
  return sectors.reduce((sum, s) => sum + (s.targetPercentage || 0), 0)
}

const getMacroAllocationForType = (assetType: string): number => {
  if (!macroAllocation.value) return 0
  const map: Record<string, keyof MacroAllocation> = {
    HomeStocks: 'homeStocksAllocation',
    InternationalStocks: 'internationalStocksAllocation',
    FII: 'fiiAllocation',
    REIT: 'reitAllocation'
  }
  const key = map[assetType]
  return key ? (macroAllocation.value[key] as number) || 0 : 0
}

/* ===== Data Loading ===== */
const loadData = async () => {
  if (!selectedId.value) {
    allocations.value = []
    compositions.value = []
    macroAllocation.value = null
    assetRatios.value = []
    return
  }

  loading.value = true
  try {
    const [allocResult, compResult, macroResult, ratiosResult] = await Promise.all([
      SectorAllocationService.getSectorAllocation(selectedId.value),
      SectorAllocationService.getSectorComposition(selectedId.value),
      AllocationService.getAllocation(selectedId.value),
      AssetRatioService.queryAssetTargetRatios(selectedId.value)
    ])

    allocations.value = allocResult
    compositions.value = compResult
    macroAllocation.value = macroResult?.macroAllocation || null
    assetRatios.value = ratiosResult

    // Auto-clear allocations for sectors that no longer have assets
    await clearOrphanedSectorAllocations()
  } catch (error) {
    console.error('Failed to load sector allocation data:', error)
    props.showToast('error', 'Failed to load data', String(error))
  } finally {
    loading.value = false
  }
}

/* ===== Auto-clear orphaned sector allocations ===== */
const clearOrphanedSectorAllocations = async () => {
  if (!selectedId.value) return

  // Find allocations where the sector has no assets anymore
  const orphanedAllocations = allocations.value.filter(alloc => {
    const composition = compositions.value.find(
      c => c.assetType === alloc.assetType && c.sector === alloc.sector
    )
    // Orphaned if no composition found OR assetCount is 0, AND allocation > 0
    const hasAssets = composition && composition.assetCount > 0
    return !hasAssets && alloc.targetPercentage > 0
  })

  if (orphanedAllocations.length === 0) return

  // Set each orphaned allocation to 0%
  for (const orphan of orphanedAllocations) {
    try {
      await SectorAllocationService.saveSectorAllocation(selectedId.value, [{
        id: orphan.id,
        assetType: orphan.assetType,
        sector: orphan.sector,
        targetPercentage: 0
      }])
      // Update local state
      orphan.targetPercentage = 0
    } catch (err) {
      console.error(`Failed to clear orphaned allocation for ${orphan.sector}:`, err)
    }
  }
}

/* ===== Actions ===== */
const startEdit = (sectorData: SectorDisplayData) => {
  editingId.value = sectorData.editKey
  editForm.value = { targetPercentage: sectorData.targetPercentage * 100 }
}

const cancelEdit = () => {
  editingId.value = null
  editForm.value = { targetPercentage: 0 }
}

const saveEdit = async (sectorData: SectorDisplayData) => {
  if (!selectedId.value) return

  if (editForm.value.targetPercentage < 0 || editForm.value.targetPercentage > 100) {
    props.showToast('error', 'Invalid percentage', 'Target must be between 0% and 100%')
    return
  }

  const newTargetPct = editForm.value.targetPercentage / 100

  try {
    const result = await SectorAllocationService.saveSectorAllocation(selectedId.value, [{
      id: sectorData.allocationId || undefined,
      assetType: sectorData.assetType,
      sector: sectorData.sector,
      targetPercentage: newTargetPct
    }])

    // Update local state without full reload (avoids screen flash)
    const existingAlloc = allocations.value.find(
      a => a.assetType === sectorData.assetType && a.sector === sectorData.sector
    )
    if (existingAlloc) {
      existingAlloc.targetPercentage = newTargetPct
    } else {
      // New allocation - refresh only allocations to get the real ID
      const freshAllocations = await SectorAllocationService.getSectorAllocation(selectedId.value)
      allocations.value = freshAllocations
    }

    cancelEdit()
    props.showToast('success', 'Sector allocation updated')
  } catch (error) {
    console.error('Failed to update sector allocation:', error)
    props.showToast('error', 'Failed to update', String(error))
  }
}

/* ===== ETF Holdings Dialog ===== */
const openEtfHoldingsDialog = async (etfContribution: EtfContributionDisplay, sector: string) => {
  etfHoldingsLoading.value = true
  selectedEtfSector.value = sector
  showEtfHoldingsDialog.value = true

  try {
    const data = await SectorAllocationService.getEtfSectorHoldings(etfContribution.assetId, sector)
    etfHoldingsData.value = data
  } catch (error) {
    console.error('Failed to load ETF holdings:', error)
    props.showToast('error', 'Failed to load ETF holdings', String(error))
  } finally {
    etfHoldingsLoading.value = false
  }
}

const closeEtfHoldingsDialog = () => {
  showEtfHoldingsDialog.value = false
  etfHoldingsData.value = null
  selectedEtfSector.value = ''
}

const formatEtfWeight = (weight: number): string => {
  return `${(weight * 100).toFixed(1)}%`
}

/* ===== Portfolio Change ===== */
const onPortfolioChanged = (portfolioId: string) => {
  selectedId.value = portfolioId
}

watch(selectedId, loadData)

// Initial load if already selected
if (selectedId.value) {
  loadData()
}
</script>

<style scoped>
/* Additional styling if needed */
</style>
