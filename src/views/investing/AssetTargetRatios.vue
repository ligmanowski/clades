<template>
  <div
    class="p-3 sm:p-4 md:p-6 rounded-xl mt-4 sm:mt-6 md:mt-8"
    :style="{ backgroundColor: 'var(--surface-card)', color: 'var(--text-color)' }"
  >
    <!-- Portfolio selector -->
    <FinancePortfolioSelector class="mb-4" @change="onPortfolioChanged" />

    <div class="flex items-center justify-between mb-3 sm:mb-4 md:mb-6">
      <h3 class="text-lg sm:text-xl md:text-2xl font-semibold">{{ t('asset-ratios.title') }}</h3>
    </div>

    <!-- Guard: require a selection -->
    <div v-if="!pf.ready" class="text-muted-color">{{ t('asset-ratios.loading-portfolios') }}</div>
    <div v-else-if="!selectedId" class="text-muted-color">
      {{ t('asset-ratios.select-portfolio') }}
    </div>
    <div v-else-if="loading" class="text-muted-color">{{ t('asset-ratios.loading-assets') }}</div>

    <div v-else>
      <!-- Add Asset form -->
      <div
        class="mb-3 sm:mb-4 md:mb-6 p-3 sm:p-4 rounded border"
        :style="{ borderColor: 'var(--surface-border)', backgroundColor: 'var(--surface-ground)' }"
      >
        <div class="flex flex-wrap items-end gap-3 sm:gap-4">
          <div class="flex-1 min-w-[160px] sm:min-w-[200px] relative">
            <label class="block text-sm font-medium mb-1">{{ t('asset-ratios.ticker') }}</label>
            <input
              v-model="addForm.ticker"
              type="text"
              class="w-full px-3 py-2 border rounded"
              :style="{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--surface-border)', color: 'var(--text-color)' }"
              :placeholder="t('asset-ratios.ticker-placeholder')"
              @input="onTickerInput"
              @blur="hideAutocomplete"
            />
            <!-- Autocomplete dropdown -->
            <div
              v-if="showAutocomplete && filteredAutocompleteResults.length > 0"
              class="absolute z-10 w-full mt-1 border rounded shadow-lg max-h-48 overflow-y-auto"
              :style="{
                backgroundColor: 'var(--surface-card)',
                borderColor: 'var(--surface-border)'
              }"
            >
              <div
                v-for="result in filteredAutocompleteResults"
                :key="result.ticker"
                class="px-3 py-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700"
                @mousedown.prevent="selectAutocompleteTicker(result)"
              >
                <div class="font-medium">{{ result.ticker }}</div>
                <div class="text-sm text-gray-600 dark:text-gray-400">
                  {{ result.name }} - {{ result.exchange }} ({{ result.type }})
                </div>
              </div>
            </div>
            <!-- Show detected type -->
            <div v-if="addForm.assetType" class="text-xs text-green-600 mt-1">
              {{ t('asset-ratios.type-detected') }}: {{ getAssetTypeLabel(addForm.assetType) }}
            </div>
          </div>
          <div class="min-w-[180px]">
            <label class="block text-sm font-medium mb-1" v-tooltip.top="t('asset-ratios.priority-tooltip')">{{ t('asset-ratios.priority') }}</label>
            <FinanceRatingAssets
              :modelValue="addForm.rating"
              @update:modelValue="addForm.rating = $event"
            />
          </div>
          <button
            class="w-12 h-12 rounded-full text-white transition-colors hover:opacity-90 flex items-center justify-center"
            :style="{ backgroundColor: 'var(--primary-color)' }"
            :disabled="loading || !addForm.ticker"
            @click="addAssetManually"
            v-tooltip.top="t('asset-ratios.add-asset-btn')"
          >
            <i class="pi pi-plus text-xl"></i>
          </button>
        </div>
        <p class="text-sm text-muted-color mt-2">
          {{ t('asset-ratios.ticker-help') }}
        </p>
      </div>

      <!-- Add Fixed Income Index form -->
      <div
        class="mb-3 sm:mb-4 md:mb-6 p-3 sm:p-4 rounded border"
        :style="{ borderColor: 'var(--surface-border)', backgroundColor: 'var(--surface-ground)' }"
      >
        <h4 class="text-base sm:text-lg font-medium mb-2 sm:mb-3">{{ t('asset-ratios.add-fixed-income') }}</h4>
        <div class="flex flex-wrap items-end gap-3 sm:gap-4">
          <div class="flex-1 min-w-[200px] sm:min-w-[250px]">
            <label class="block text-sm font-medium mb-1">{{ t('asset-ratios.fixed-income-index') }}</label>
            <select
              v-model="addFixedIncomeForm.indexCode"
              class="w-full px-3 py-2 border rounded"
              :style="{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--surface-border)', color: 'var(--text-color)' }"
            >
              <option disabled value="">{{ t('asset-ratios.select-index') }}</option>
              <optgroup :label="t('asset-ratios.brazilian-fixed-income')">
                <option v-for="idx in brazilianFixedIncomeIndices" :key="idx.code" :value="idx.code">
                  {{ idx.name }} - {{ idx.description }}
                </option>
              </optgroup>
              <optgroup :label="t('asset-ratios.us-fixed-income')">
                <option v-for="idx in usFixedIncomeIndices" :key="idx.code" :value="idx.code">
                  {{ idx.name }} - {{ idx.description }}
                </option>
              </optgroup>
            </select>
          </div>
          <div class="min-w-[140px]">
            <label class="block text-sm font-medium mb-1" v-tooltip.top="t('asset-ratios.priority-tooltip')">{{ t('asset-ratios.priority') }}</label>
            <FinanceRatingAssets
              :modelValue="addFixedIncomeForm.rating"
              @update:modelValue="addFixedIncomeForm.rating = $event"
            />
          </div>
          <button
            class="w-10 h-10 rounded-full text-white transition-colors hover:opacity-90 flex items-center justify-center"
            :style="{ backgroundColor: 'var(--purple-500)' }"
            :disabled="loading"
            @click="addFixedIncomeIndex"
            v-tooltip.top="t('asset-ratios.add-fixed-income')"
          >
            <i class="pi pi-plus text-lg"></i>
          </button>
        </div>
        <p class="text-sm text-muted-color mt-2">
          {{ t('asset-ratios.fixed-income-help') }}
        </p>
      </div>

      <!-- Totals -->
      <div v-if="assets.length" class="mb-3 sm:mb-4 flex flex-wrap gap-3 sm:gap-6 text-xs sm:text-sm">
        <div>{{ t('asset-ratios.current-total') }}: <strong>{{ formatPercentage(currentTotalRatio) }}</strong></div>
        <div>{{ t('asset-ratios.target-total') }}: <strong :class="targetTotalRatioOk ? 'text-green-600' : 'text-red-600'">{{ formatPercentage(targetTotalRatio) }}</strong></div>
        <div v-if="!targetTotalRatioOk" class="text-red-600">{{ t('asset-ratios.targets-must-sum') }}</div>
      </div>

      <!-- Global actions: Apply All Ratings + Set Allocations Per Sector + Expand/Collapse -->
      <div class="flex flex-wrap justify-between items-center gap-2 mb-3 sm:mb-4" v-if="assets.length > 0">
        <div class="flex flex-wrap gap-2 sm:gap-3">
          <button
            class="px-3 sm:px-4 py-1.5 sm:py-2 rounded font-medium transition-colors flex items-center gap-1.5 sm:gap-2 bg-green-600 hover:bg-green-700 text-white shadow-md text-sm sm:text-base"
            @click="applyAllRatings"
            v-tooltip.top="t('asset-ratios.apply-all-tooltip')"
          >
            <i class="pi pi-calculator"></i>
            <span class="hidden sm:inline">{{ t('asset-ratios.apply-all-ratings') }}</span>
            <span class="sm:hidden">{{ t('asset-ratios.apply-ratings') }}</span>
          </button>
          <button
            v-if="macroAllocation?.rebalanceMode === 'SectorAllocation'"
            class="px-3 sm:px-4 py-1.5 sm:py-2 rounded font-medium transition-colors flex items-center gap-1.5 sm:gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-md text-sm sm:text-base"
            :disabled="settingSectorAllocations"
            @click="setAllocationsPerSector"
            v-tooltip.top="t('asset-ratios.set-allocations-per-sector-tooltip')"
          >
            <i class="pi pi-chart-pie" :class="{ 'pi-spin': settingSectorAllocations }"></i>
            <span class="hidden sm:inline">{{ t('asset-ratios.set-allocations-per-sector') }}</span>
            <span class="sm:hidden">{{ t('asset-ratios.set-allocations-per-sector-short', 'Per Sector') }}</span>
          </button>
        </div>
        <div class="flex gap-2 sm:gap-3">
          <FinanceIconButton icon="pi pi-plus" :aria-label="t('asset-ratios.expand-all')" class="text-xl" v-tooltip.bottom="t('asset-ratios.expand-all')" @click="expandAll" />
          <FinanceIconButton icon="pi pi-minus" :aria-label="t('asset-ratios.collapse-all')" class="text-xl" v-tooltip.bottom="t('asset-ratios.collapse-all')" @click="collapseAll" />
        </div>
      </div>

      <div v-if="assets.length === 0" class="text-muted-color">
        {{ t('asset-ratios.no-assets') }}
      </div>

      <!-- Asset Accordions by Category (same pattern as Dashboard.vue) -->
      <div v-else class="space-y-2">
        <!-- Brazilian Stocks -->
        <FinanceAccordion
          v-if="brStockAssets.length > 0"
          :key="`br-stocks-${accKey}`"
          :title="t('asset-ratios.brazilian-stocks')"
          icon="pi pi-chart-line"
          :badge="brStockAssets.length"
          :rightText="`${t('asset-ratios.target')} ${formatPercentage(brStockTargetSum)} / ${t('asset-ratios.macro')} ${formatPercentage(getCategoryMacroAllocation('brStocks'))}`"
          :defaultOpen="allOpen"
        >
          <div class="flex flex-wrap gap-2 mb-3 justify-end">
            <button
              class="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded font-medium transition-colors bg-blue-600 hover:bg-blue-700 text-white"
              @click="equalSplit(brStockAssets, 'brStocks')"
              v-tooltip.top="t('asset-ratios.equal-split-tooltip')"
            >
              <i class="pi pi-equals mr-1"></i> {{ t('asset-ratios.equal-split') }}
            </button>
            <button
              class="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded font-medium transition-colors bg-green-600 hover:bg-green-700 text-white"
              @click="applyRatings(brStockAssets, 'brStocks')"
              v-tooltip.top="t('asset-ratios.apply-ratings-tooltip')"
            >
              <i class="pi pi-dollar mr-1"></i> {{ t('asset-ratios.apply-ratings') }}
            </button>
          </div>
          <AssetTargetTable :assets="brStockAssets" :editingId="editingId" :editForm="editForm" :saving="saving"
            @start-edit="startEdit" @save-edit="saveEdit" @cancel-edit="cancelEdit" @update-rating="updateAssetRating"
            @update:editForm="editForm = $event" @delete-asset="deleteAsset" />
        </FinanceAccordion>

        <!-- Brazilian FIIs -->
        <FinanceAccordion
          v-if="fiiAssets.length > 0"
          :key="`fiis-${accKey}`"
          :title="t('asset-ratios.brazilian-fiis')"
          icon="pi pi-building"
          :badge="fiiAssets.length"
          :rightText="`${t('asset-ratios.target')} ${formatPercentage(fiiTargetSum)} / ${t('asset-ratios.macro')} ${formatPercentage(getCategoryMacroAllocation('fii'))}`"
          :defaultOpen="allOpen"
        >
          <div class="flex flex-wrap gap-2 mb-3 justify-end">
            <button
              class="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded font-medium transition-colors bg-blue-600 hover:bg-blue-700 text-white"
              @click="equalSplit(fiiAssets, 'fii')"
              v-tooltip.top="t('asset-ratios.equal-split-tooltip')"
            >
              <i class="pi pi-equals mr-1"></i> {{ t('asset-ratios.equal-split') }}
            </button>
            <button
              class="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded font-medium transition-colors bg-green-600 hover:bg-green-700 text-white"
              @click="applyRatings(fiiAssets, 'fii')"
              v-tooltip.top="t('asset-ratios.apply-ratings-tooltip')"
            >
              <i class="pi pi-dollar mr-1"></i> {{ t('asset-ratios.apply-ratings') }}
            </button>
          </div>
          <AssetTargetTable :assets="fiiAssets" :editingId="editingId" :editForm="editForm" :saving="saving"
            @start-edit="startEdit" @save-edit="saveEdit" @cancel-edit="cancelEdit" @update-rating="updateAssetRating"
            @update:editForm="editForm = $event" @delete-asset="deleteAsset" />
        </FinanceAccordion>

        <!-- Fixed Income -->
        <FinanceAccordion
          v-if="fixedIncomeAssets.length > 0"
          :key="`fixed-${accKey}`"
          :title="t('asset-ratios.fixed-income')"
          icon="pi pi-wallet"
          :badge="fixedIncomeAssets.length"
          :rightText="`${t('asset-ratios.target')} ${formatPercentage(fixedIncomeTargetSum)} / ${t('asset-ratios.macro')} ${formatPercentage(getCategoryMacroAllocation('fixedIncome'))}`"
          :defaultOpen="allOpen"
        >
          <div class="flex flex-wrap gap-2 mb-3 justify-end">
            <button
              class="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded font-medium transition-colors bg-blue-600 hover:bg-blue-700 text-white"
              @click="equalSplit(fixedIncomeAssets, 'fixedIncome')"
              v-tooltip.top="t('asset-ratios.equal-split-tooltip')"
            >
              <i class="pi pi-equals mr-1"></i> {{ t('asset-ratios.equal-split') }}
            </button>
            <button
              class="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded font-medium transition-colors bg-green-600 hover:bg-green-700 text-white"
              @click="applyRatings(fixedIncomeAssets, 'fixedIncome')"
              v-tooltip.top="t('asset-ratios.apply-ratings-tooltip')"
            >
              <i class="pi pi-dollar mr-1"></i> {{ t('asset-ratios.apply-ratings') }}
            </button>
          </div>
          <AssetTargetTable :assets="fixedIncomeAssets" :editingId="editingId" :editForm="editForm" :saving="saving"
            :tickerHeader="t('asset-ratios.table-index')"
            @start-edit="startEdit" @save-edit="saveEdit" @cancel-edit="cancelEdit" @update-rating="updateAssetRating"
            @update:editForm="editForm = $event" @delete-asset="deleteAsset" />
        </FinanceAccordion>

        <!-- American Stocks -->
        <FinanceAccordion
          v-if="usStockAssets.length > 0"
          :key="`us-stocks-${accKey}`"
          :title="t('asset-ratios.american-stocks')"
          icon="pi pi-globe"
          :badge="usStockAssets.length"
          :rightText="`${t('asset-ratios.target')} ${formatPercentage(usStockTargetSum)} / ${t('asset-ratios.macro')} ${formatPercentage(getCategoryMacroAllocation('usStocks'))}`"
          :defaultOpen="allOpen"
        >
          <div class="flex flex-wrap gap-2 mb-3 justify-end">
            <button
              class="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded font-medium transition-colors bg-blue-600 hover:bg-blue-700 text-white"
              @click="equalSplit(usStockAssets, 'usStocks')"
              v-tooltip.top="t('asset-ratios.equal-split-tooltip')"
            >
              <i class="pi pi-equals mr-1"></i> {{ t('asset-ratios.equal-split') }}
            </button>
            <button
              class="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded font-medium transition-colors bg-green-600 hover:bg-green-700 text-white"
              @click="applyRatings(usStockAssets, 'usStocks')"
              v-tooltip.top="t('asset-ratios.apply-ratings-tooltip')"
            >
              <i class="pi pi-dollar mr-1"></i> {{ t('asset-ratios.apply-ratings') }}
            </button>
          </div>
          <AssetTargetTable :assets="usStockAssets" :editingId="editingId" :editForm="editForm" :saving="saving"
            @start-edit="startEdit" @save-edit="saveEdit" @cancel-edit="cancelEdit" @update-rating="updateAssetRating"
            @update:editForm="editForm = $event" @delete-asset="deleteAsset" />
        </FinanceAccordion>

        <!-- American REITs -->
        <FinanceAccordion
          v-if="reitAssets.length > 0"
          :key="`reits-${accKey}`"
          :title="t('asset-ratios.american-reits')"
          icon="pi pi-home"
          :badge="reitAssets.length"
          :rightText="`${t('asset-ratios.target')} ${formatPercentage(reitTargetSum)} / ${t('asset-ratios.macro')} ${formatPercentage(getCategoryMacroAllocation('reit'))}`"
          :defaultOpen="allOpen"
        >
          <div class="flex flex-wrap gap-2 mb-3 justify-end">
            <button
              class="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded font-medium transition-colors bg-blue-600 hover:bg-blue-700 text-white"
              @click="equalSplit(reitAssets, 'reit')"
              v-tooltip.top="t('asset-ratios.equal-split-tooltip')"
            >
              <i class="pi pi-equals mr-1"></i> {{ t('asset-ratios.equal-split') }}
            </button>
            <button
              class="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded font-medium transition-colors bg-green-600 hover:bg-green-700 text-white"
              @click="applyRatings(reitAssets, 'reit')"
              v-tooltip.top="t('asset-ratios.apply-ratings-tooltip')"
            >
              <i class="pi pi-dollar mr-1"></i> {{ t('asset-ratios.apply-ratings') }}
            </button>
          </div>
          <AssetTargetTable :assets="reitAssets" :editingId="editingId" :editForm="editForm" :saving="saving"
            @start-edit="startEdit" @save-edit="saveEdit" @cancel-edit="cancelEdit" @update-rating="updateAssetRating"
            @update:editForm="editForm = $event" @delete-asset="deleteAsset" />
        </FinanceAccordion>

        <!-- Crypto -->
        <FinanceAccordion
          v-if="cryptoAssets.length > 0"
          :key="`crypto-${accKey}`"
          :title="t('asset-ratios.crypto')"
          icon="pi pi-bitcoin"
          :badge="cryptoAssets.length"
          :rightText="`${t('asset-ratios.target')} ${formatPercentage(cryptoTargetSum)} / ${t('asset-ratios.macro')} ${formatPercentage(getCategoryMacroAllocation('crypto'))}`"
          :defaultOpen="allOpen"
        >
          <div class="flex flex-wrap gap-2 mb-3 justify-end">
            <button
              class="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded font-medium transition-colors bg-blue-600 hover:bg-blue-700 text-white"
              @click="equalSplit(cryptoAssets, 'crypto')"
              v-tooltip.top="t('asset-ratios.equal-split-tooltip')"
            >
              <i class="pi pi-equals mr-1"></i> {{ t('asset-ratios.equal-split') }}
            </button>
            <button
              class="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded font-medium transition-colors bg-green-600 hover:bg-green-700 text-white"
              @click="applyRatings(cryptoAssets, 'crypto')"
              v-tooltip.top="t('asset-ratios.apply-ratings-tooltip')"
            >
              <i class="pi pi-dollar mr-1"></i> {{ t('asset-ratios.apply-ratings') }}
            </button>
          </div>
          <AssetTargetTable :assets="cryptoAssets" :editingId="editingId" :editForm="editForm" :saving="saving"
            @start-edit="startEdit" @save-edit="saveEdit" @cancel-edit="cancelEdit" @update-rating="updateAssetRating"
            @update:editForm="editForm = $event" @delete-asset="deleteAsset" />
        </FinanceAccordion>

        <!-- Other/Unknown -->
        <FinanceAccordion
          v-if="otherAssets.length > 0"
          :key="`other-${accKey}`"
          :title="t('asset-ratios.other-assets')"
          icon="pi pi-box"
          :badge="otherAssets.length"
          :rightText="`${t('asset-ratios.target')} ${formatPercentage(otherTargetSum)} / ${t('asset-ratios.macro')} ${formatPercentage(getCategoryMacroAllocation('other'))}`"
          :defaultOpen="allOpen"
        >
          <div class="flex flex-wrap gap-2 mb-3 justify-end">
            <button
              class="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded font-medium transition-colors bg-blue-600 hover:bg-blue-700 text-white"
              @click="equalSplit(otherAssets, 'other')"
              v-tooltip.top="t('asset-ratios.equal-split-tooltip')"
            >
              <i class="pi pi-equals mr-1"></i> {{ t('asset-ratios.equal-split') }}
            </button>
            <button
              class="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded font-medium transition-colors bg-green-600 hover:bg-green-700 text-white"
              @click="applyRatings(otherAssets, 'other')"
              v-tooltip.top="t('asset-ratios.apply-ratings-tooltip')"
            >
              <i class="pi pi-dollar mr-1"></i> {{ t('asset-ratios.apply-ratings') }}
            </button>
          </div>
          <AssetTargetTable :assets="otherAssets" :editingId="editingId" :editForm="editForm" :saving="saving"
            @start-edit="startEdit" @save-edit="saveEdit" @cancel-edit="cancelEdit" @update-rating="updateAssetRating"
            @update:editForm="editForm = $event" @delete-asset="deleteAsset" />
        </FinanceAccordion>
      </div>
    </div>

    <!-- Info Message -->
    <div
      v-if="assets.length > 0"
      class="mt-3 sm:mt-4 p-3 sm:p-4 rounded"
      :style="{
        backgroundColor: 'var(--blue-50)',
        color: 'var(--blue-900)',
        border: '1px solid var(--blue-200)'
      }"
    >
      <p class="text-sm mb-2">
        <strong>{{ t('asset-ratios.tip-title') }}:</strong> {{ t('asset-ratios.tip-target') }}
      </p>
      <p class="text-sm mb-2">
        <strong>{{ t('asset-ratios.equal-split') }}:</strong> {{ t('asset-ratios.tip-equal-split') }}
      </p>
      <p class="text-sm">
        <strong>{{ t('asset-ratios.apply-ratings') }}:</strong> {{ t('asset-ratios.tip-ratings') }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import FinancePortfolioSelector from '@/components/dropdown/FinancePortfolioSelector.vue'
import FinanceAccordion from '@/components/accordion/FinanceAccordion.vue'
import FinanceIconButton from '@/components/button/FinanceIconButton.vue'
import AssetTargetTable from '@/components/table/AssetTargetTable.vue'
import FinanceRatingAssets from '@/components/rating/FinanceRatingAssets.vue'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { UsePortfolioSetupStatus } from '@/composables/UsePortfolioSetupStatus'
import { PortfolioService, type PortfolioResponse, type AssetLedgerResponse } from '@/services/PortfolioService'
import { CryptoService } from '@/services/CryptoService'
import UserService from '@/services/UserService'
import AssetRatioService, { type AssetTargetRatio } from '@/services/AssetRatioService'
import { AmericanStockService, type AssetLookupResponse } from '@/services/AmericanStockService'
import { AllocationService, type MacroAllocation } from '@/services/AllocationService'
import { FixedIncomeService, type FixedIncomeAsset } from '@/services/FixedIncomeService'
import { ExchangeRateService } from '@/services/ExchangeRateService'
import { SectorAllocationService, type SectorComposition, type SaveSectorAllocationItem } from '@/services/SectorAllocationService'

const { t } = useI18n()

const props = defineProps<{
  showToast: (severity: string, summary: string, detail?: string) => void
}>()

/* ===== Portfolio selection ===== */
const pf = UsePortfolioSelection()
const { selectedId } = pf
const setupStatus = UsePortfolioSetupStatus()

/* ===== Macro Allocation State ===== */
const macroAllocation = ref<MacroAllocation | null>(null)

/* Simplified asset type for display */
interface AssetForDisplay {
  id: string
  assetName: string
  assetTicker: string
  assetType: string
  currentMarketValue: number
  currentRatio: number
  targetRatio: number
  quantity: number
  notes: string
  rating: number
}

/* ===== State ===== */
const assets = ref<AssetForDisplay[]>([])
const loading = ref(false)
const usdBrlToday = ref<number | null>(null)
const editingId = ref<string | null>(null)
const saving = ref(false)
const editForm = ref({
  targetRatio: 0,
  notes: ''
})
const addForm = ref({
  ticker: '',
  assetType: '',
  rating: 0
})

const addFixedIncomeForm = ref({
  indexCode: '',
  rating: 0
})

/* ===== Sector Allocation State ===== */
const settingSectorAllocations = ref(false)

/* ===== Accordion State (same pattern as Dashboard.vue) ===== */
const allOpen = ref(true)
const accKey = ref(0)
function expandAll() { allOpen.value = true; accKey.value++ }
function collapseAll() { allOpen.value = false; accKey.value++ }

/* ===== Autocomplete State ===== */
const autocompleteResults = ref<AssetLookupResponse[]>([])
const showAutocomplete = ref(false)
let debounceTimer: ReturnType<typeof setTimeout> | null = null

/* ===== Filtered Autocomplete Results (filter as user types) ===== */
const filteredAutocompleteResults = computed(() => {
  const query = addForm.value.ticker.trim().toUpperCase()
  if (!query) return []
  return autocompleteResults.value.filter(r =>
    r.ticker.toUpperCase().startsWith(query) ||
    r.name.toUpperCase().includes(query)
  )
})

/* ===== Asset Type Options (Hardcoded - same as Dashboard/Rebalance) ===== */
const assetTypeOptions = [
  { value: 'HomeStocks', label: 'Brazilian Stocks' },
  { value: 'FII', label: 'Brazilian FIIs' },
  { value: 'HomeETF', label: 'Brazilian ETFs' },
  { value: 'InternationalStocks', label: 'American Stocks' },
  { value: 'REIT', label: 'American REITs' },
  { value: 'InternationalETF', label: 'International ETFs' },
  { value: 'FixedIncome', label: 'Fixed Income' },
  { value: 'Crypto', label: 'Crypto' },
  { value: 'Cash', label: 'Cash' },
  { value: 'AlternativeAssets', label: 'Alternative Assets' },
  { value: 'PrivateEquity', label: 'Private Equity' },
  { value: 'DirectRealEstate', label: 'Direct Real Estate' }
]

/* ===== Get Asset Type Label ===== */
const getAssetTypeLabel = (value: string): string => {
  const option = assetTypeOptions.find(o => o.value === value)
  return option?.label || value
}

/* ===== Fixed Income Indices (Hardcoded) ===== */
interface FixedIncomeIndex {
  code: string
  name: string
  description: string
  country: 'BR' | 'US'
}

const fixedIncomeIndices: FixedIncomeIndex[] = [
  // Brazilian Fixed Income
  { code: 'IPCA', name: 'IPCA', description: 'Índice de Preços ao Consumidor Amplo (Inflation-indexed)', country: 'BR' },
  { code: 'SELIC', name: 'SELIC', description: 'Taxa básica de juros (Central bank overnight rate)', country: 'BR' },
  { code: 'CDI', name: 'CDI', description: 'Certificado de Depósito Interbancário (Interbank rate)', country: 'BR' },
  { code: 'PRE', name: 'Pré-fixado', description: 'Taxa pré-fixada (Fixed-rate bonds)', country: 'BR' },
  // US Fixed Income
  { code: 'TIPS', name: 'TIPS', description: 'Treasury Inflation-Protected Securities', country: 'US' },
  { code: 'TBILLS', name: 'T-Bills', description: 'Treasury Bills (Short-term, follows Fed Funds)', country: 'US' },
  { code: 'SOFR', name: 'SOFR', description: 'Secured Overnight Financing Rate (Interbank rate)', country: 'US' },
  { code: 'TREASURY', name: 'Treasury Bonds', description: 'Fixed-rate Treasury Notes/Bonds', country: 'US' }
]

const brazilianFixedIncomeIndices = computed(() => fixedIncomeIndices.filter(i => i.country === 'BR'))
const usFixedIncomeIndices = computed(() => fixedIncomeIndices.filter(i => i.country === 'US'))

/* ===== Formatting ===== */
const formatPercentage = (ratio: number): string => {
  return `${(ratio * 100).toFixed(2)}%`
}

/* ===== Totals ===== */
const currentTotalRatio = computed(() =>
  assets.value.reduce((sum, a) => sum + (Number(a.currentRatio) || 0), 0)
)
const targetTotalRatio = computed(() =>
  assets.value.reduce((sum, a) => sum + (Number(a.targetRatio) || 0), 0)
)
const targetTotalRatioOk = computed(() => Math.abs(targetTotalRatio.value - 1) < 0.0001)

/* ===== Category-Based Asset Grouping (same pattern as Dashboard.vue) ===== */
// Category definitions for proper asset classification
const isBrazilianStock = (type: string): boolean => {
  const t = (type || '').toLowerCase()
  return t === 'homestocks' || t === 'brazilian stock' || t === 'brazilianstock' ||
         t === 'stock' || t === 'br stock' || t === 'homestock'
}

const isFII = (type: string): boolean => {
  const t = (type || '').toLowerCase()
  return t === 'fii' || t === 'fundo imobiliário' || t === 'fundoimobiliario'
}

const isFixedIncome = (type: string): boolean => {
  const t = (type || '').toLowerCase()
  return t === 'fixedincome' || t === 'fixed income' || t === 'renda fixa' ||
         t === 'tesouro' || t === 'cdb' || t === 'lci' || t === 'lca' ||
         t === 'fixedincome-br' || t === 'fixedincome-us' ||
         t.includes('fixed') || t.includes('income') || t.includes('renda')
}

const isAmericanStock = (type: string): boolean => {
  const t = (type || '').toLowerCase().replace(/\s+/g, '')
  return t === 'internationalstocks' || t === 'americanstock' || t === 'americanstocks' ||
         t === 'usstock' || t === 'usstocks' || t === 'internationalstock'
}

const isREIT = (type: string): boolean => {
  const t = (type || '').toLowerCase()
  return t === 'reit' || t === 'reits'
}

const isCrypto = (type: string): boolean => {
  const t = (type || '').toLowerCase()
  return t === 'crypto' || t === 'cryptocurrency' || t === 'cryptocurrencies'
}

// Category-based computed properties (same pattern as Dashboard.vue)
const brStockAssets = computed(() => assets.value.filter(a => isBrazilianStock(a.assetType)))
const fiiAssets = computed(() => assets.value.filter(a => isFII(a.assetType)))
const fixedIncomeAssets = computed(() => assets.value.filter(a => isFixedIncome(a.assetType)))
const usStockAssets = computed(() => assets.value.filter(a => isAmericanStock(a.assetType)))
const reitAssets = computed(() => assets.value.filter(a => isREIT(a.assetType)))
const cryptoAssets = computed(() => assets.value.filter(a => isCrypto(a.assetType)))

// Other/unclassified assets
const otherAssets = computed(() => {
  return assets.value.filter(a =>
    !isBrazilianStock(a.assetType) &&
    !isFII(a.assetType) &&
    !isFixedIncome(a.assetType) &&
    !isAmericanStock(a.assetType) &&
    !isREIT(a.assetType) &&
    !isCrypto(a.assetType)
  )
})

// Target sum per category
const brStockTargetSum = computed(() => brStockAssets.value.reduce((sum, a) => sum + (a.targetRatio || 0), 0))
const fiiTargetSum = computed(() => fiiAssets.value.reduce((sum, a) => sum + (a.targetRatio || 0), 0))
const fixedIncomeTargetSum = computed(() => fixedIncomeAssets.value.reduce((sum, a) => sum + (a.targetRatio || 0), 0))
const usStockTargetSum = computed(() => usStockAssets.value.reduce((sum, a) => sum + (a.targetRatio || 0), 0))
const reitTargetSum = computed(() => reitAssets.value.reduce((sum, a) => sum + (a.targetRatio || 0), 0))
const cryptoTargetSum = computed(() => cryptoAssets.value.reduce((sum, a) => sum + (a.targetRatio || 0), 0))
const otherTargetSum = computed(() => otherAssets.value.reduce((sum, a) => sum + (a.targetRatio || 0), 0))

const normalizeRatio = (v: number): number => {
  const n = Number(v) || 0
  return n > 1 ? n / 100 : n
}

/* ===== Load Assets ===== */
const isValidGuid = (id: string): boolean => {
  return !!id && id !== '00000000-0000-0000-0000-000000000000'
}

const mapBackendRatios = (ratios: AssetTargetRatio[]): AssetForDisplay[] => {
  const totalCurrent = ratios.reduce((sum, r) => sum + (Number(r.currentMarketValue) || 0), 0)
  return ratios.map((r, index) => ({
    id: isValidGuid(r.id) ? r.id : `${selectedId.value}-backend-${index}`,
    assetName: r.assetName,
    assetTicker: r.assetName,
    assetType: r.assetType,
    currentMarketValue: Number(r.currentMarketValue) || 0,
    currentRatio:
      totalCurrent > 0 ? (Number(r.currentMarketValue) || 0) / totalCurrent : normalizeRatio(Number(r.currentRatio)),
    targetRatio: normalizeRatio(Number(r.targetRatio)),
    quantity: Number(r.quantity) || 0,
    notes: r.notes || '',
    rating: r.rating || 0
  }))
}

const mapHoldings = (portfolio: PortfolioResponse, fixedIncomeList: FixedIncomeAsset[] = [], fxRate: number, cryptoList: AssetLedgerResponse[] = []): AssetForDisplay[] => {
  console.log('[AssetTargetRatios] mapHoldings - portfolio:', portfolio)
  console.log('[AssetTargetRatios] mapHoldings - fixedIncomeList:', fixedIncomeList)
  console.log('[AssetTargetRatios] mapHoldings - fxRate:', fxRate)

  // Calculate total value across all asset types (all in BRL)
  const brAssets = (portfolio.brazilianStockSummaries || []).filter(a => a.assetTicker)
  const usAssets = (portfolio.americanStockSummaries || []).filter(a => a.assetTicker)
  // Use FixedIncomeService data instead of portfolio.fixedIncomeSummaries (same pattern as Dashboard.vue)
  const fiAssets = fixedIncomeList.filter(a => (a.quantity || 0) > 0)
  // Crypto holdings (priced in USD by the backend, like US assets)
  const cryptoAssetsList = (cryptoList || []).filter(a => a.assetTicker && (a.quantity || 0) > 0)

  // Helper to get USD value and convert to BRL using today's FX or row's FX as fallback
  const getValueBRL = (asset: any, isUSD: boolean): number => {
    const value = asset.totalCurrentValue || 0
    if (!isUSD) return value
    // For USD assets, convert to BRL
    const rowFx = asset.currentExchangeRate || asset.averageExchangeRate || 0
    const fx = fxRate > 0 ? fxRate : rowFx
    return fx > 0 ? value * fx : value
  }

  // Calculate total value in BRL
  const brTotal = brAssets.reduce((sum, a) => sum + getValueBRL(a, false), 0)
  const usTotal = usAssets.reduce((sum, a) => sum + getValueBRL(a, true), 0)
  const fiTotal = fiAssets.reduce((sum, a) => sum + (a.currentValue || 0), 0)
  const cryptoTotal = cryptoAssetsList.reduce((sum, a) => sum + getValueBRL(a, true), 0)
  const totalValue = brTotal + usTotal + fiTotal + cryptoTotal

  console.log('[AssetTargetRatios] mapHoldings - totals: BR=', brTotal, 'US(BRL)=', usTotal, 'FI=', fiTotal, 'Total=', totalValue)

  const result: AssetForDisplay[] = []

  // Map Brazilian assets - use assetType to distinguish stocks vs FIIs (same as Dashboard.vue)
  brAssets.forEach((asset, index) => {
    const assetType = ((asset as any)?.assetType || '').toLowerCase()
    // FIIs have assetType === 'fii', everything else is Brazilian Stock
    const normalizedType = assetType === 'fii' ? 'FII' : 'HomeStocks'
    const valueBRL = getValueBRL(asset, false)

    result.push({
      id: `${asset.portfolioId || selectedId.value}-br-${asset.assetTicker}-${index}`,
      assetName: asset.assetName || asset.assetTicker,
      assetTicker: asset.assetTicker,
      assetType: normalizedType,
      currentMarketValue: valueBRL,
      currentRatio: totalValue > 0 ? valueBRL / totalValue : 0,
      targetRatio: 0,
      quantity: asset.quantity || 0,
      notes: '',
      rating: 0
    })
  })

  // Map American assets - use assetType to distinguish stocks vs REITs (same as Dashboard.vue)
  usAssets.forEach((asset, index) => {
    const assetType = ((asset as any)?.assetType || '').toLowerCase()
    // REITs have assetType === 'reit', everything else is American Stock
    const normalizedType = assetType === 'reit' ? 'REIT' : 'American Stock'
    const valueBRL = getValueBRL(asset, true)

    result.push({
      id: `${asset.portfolioId || selectedId.value}-us-${asset.assetTicker}-${index}`,
      assetName: asset.assetName || asset.assetTicker,
      assetTicker: asset.assetTicker,
      assetType: normalizedType,
      currentMarketValue: valueBRL,
      currentRatio: totalValue > 0 ? valueBRL / totalValue : 0,
      targetRatio: 0,
      quantity: asset.quantity || 0,
      notes: '',
      rating: 0
    })
  })

  // Map Fixed Income assets GROUPED BY INDEX (IPCA, PREFIXADO, CDI, etc.)
  // This prevents individual bonds from being stored and causing 500 errors
  const fiByIndex = new Map<string, { totalValue: number; totalQuantity: number; bonds: string[] }>()

  fiAssets.forEach(asset => {
    // Use the index field (IPCA, PREFIXADO, CDI, etc.)
    const indexCode = (asset.index || 'OTHER').toUpperCase()
    const existing = fiByIndex.get(indexCode) || { totalValue: 0, totalQuantity: 0, bonds: [] }
    existing.totalValue += asset.currentValue || 0
    existing.totalQuantity += asset.quantity || 0
    existing.bonds.push(asset.bondCode || '')
    fiByIndex.set(indexCode, existing)
  })

  // Create one entry per index
  fiByIndex.forEach((data, indexCode) => {
    result.push({
      id: `${selectedId.value}-fi-${indexCode}`,
      assetName: indexCode,
      assetTicker: indexCode,
      assetType: 'FixedIncome-BR', // Use the expected type format
      currentMarketValue: data.totalValue,
      currentRatio: totalValue > 0 ? data.totalValue / totalValue : 0,
      targetRatio: 0,
      quantity: data.totalQuantity,
      notes: `Bonds: ${data.bonds.join(', ')}`,
      rating: 0
    })
  })

  // Map Crypto holdings (USD-priced) -> BRL
  cryptoAssetsList.forEach((asset, index) => {
    const valueBRL = getValueBRL(asset, true)
    result.push({
      id: `${asset.portfolioId || selectedId.value}-crypto-${asset.assetTicker}-${index}`,
      assetName: asset.assetName || asset.assetTicker,
      assetTicker: asset.assetTicker,
      assetType: 'Crypto',
      currentMarketValue: valueBRL,
      currentRatio: totalValue > 0 ? valueBRL / totalValue : 0,
      targetRatio: 0,
      quantity: asset.quantity || 0,
      notes: '',
      rating: 0
    })
  })

  console.log('[AssetTargetRatios] mapHoldings - result:', result)
  return result
}

const loadAssets = async () => {
  if (!selectedId.value) {
    assets.value = []
    return
  }

  loading.value = true
  console.log('[AssetTargetRatios] loadAssets - selectedId:', selectedId.value, 'ownerId:', UserService.ownerId)
  try {
    // 1. Load portfolio holdings, fixed income assets, crypto, AND exchange rate in parallel (same pattern as Dashboard.vue)
    const [portfolio, fixedIncomeAssets, cryptoAssetsList, fxRate] = await Promise.all([
      PortfolioService.getAssets(UserService.ownerId, selectedId.value),
      FixedIncomeService.list(selectedId.value).catch(() => [] as FixedIncomeAsset[]), // Pre-calculated by overnight service
      CryptoService.list(selectedId.value).catch(() => [] as AssetLedgerResponse[]),
      ExchangeRateService.usdToBrlOn(new Date()).catch(() => null)
    ])
    console.log('[AssetTargetRatios] loadAssets - portfolio response:', portfolio)
    console.log('[AssetTargetRatios] loadAssets - fixedIncomeAssets:', fixedIncomeAssets)
    console.log('[AssetTargetRatios] loadAssets - fxRate:', fxRate)
    usdBrlToday.value = fxRate
    const holdings = mapHoldings(portfolio, fixedIncomeAssets, fxRate || 0, cryptoAssetsList)
    console.log('[AssetTargetRatios] loadAssets - holdings mapped:', holdings)

    // 2. Load existing target ratios from backend
    const savedRatios: AssetTargetRatio[] = await AssetRatioService.queryAssetTargetRatios(selectedId.value).catch((err) => {
      console.log('[AssetTargetRatios] loadAssets - queryAssetTargetRatios error:', err)
      return [] as AssetTargetRatio[]
    })
    console.log('[AssetTargetRatios] loadAssets - savedRatios:', savedRatios)
    const savedMap = new Map<string, AssetTargetRatio>(savedRatios.map(r => [r.assetName.toUpperCase(), r]))

    // 3. If we have holdings, merge with saved ratios
    if (holdings.length > 0) {
      const holdingsMap = new Set(holdings.map(h => h.assetTicker.toUpperCase()))

      // Merge holdings with saved ratios
      const merged: AssetForDisplay[] = holdings.map(h => {
        const saved = savedMap.get(h.assetTicker.toUpperCase())
        return {
          ...h,
          id: saved?.id || h.id,
          targetRatio: saved ? normalizeRatio(Number(saved.targetRatio)) : h.currentRatio,
          notes: saved?.notes || '',
          rating: saved?.rating || h.rating || 0
        }
      })

      // Also add any saved ratios not in current holdings (e.g., assets added manually)
      savedRatios.forEach(saved => {
        if (!holdingsMap.has(saved.assetName.toUpperCase())) {
          merged.push({
            id: saved.id,
            assetName: saved.assetName,
            assetTicker: saved.assetName,
            assetType: saved.assetType,
            currentMarketValue: Number(saved.currentMarketValue) || 0,
            currentRatio: normalizeRatio(Number(saved.currentRatio)),
            targetRatio: normalizeRatio(Number(saved.targetRatio)),
            quantity: Number(saved.quantity) || 0,
            notes: saved.notes || '',
            rating: saved.rating || 0
          })
        }
      })

      // 4. AUTO-SAVE: Persist holdings without saved ratios
      const unsaved = merged.filter(a => !savedMap.has(a.assetTicker.toUpperCase()))

      // Deduplicate by assetTicker (backend throws if same key is sent twice)
      const seenTickers = new Set<string>()
      const uniqueUnsaved = unsaved.filter(a => {
        const key = a.assetTicker.toUpperCase()
        if (seenTickers.has(key)) return false
        seenTickers.add(key)
        return true
      })

      if (uniqueUnsaved.length > 0) {
        try {
          await AssetRatioService.batchCreateAssetTargetRatios(
            selectedId.value,
            uniqueUnsaved.map(a => ({
              assetName: a.assetTicker,
              targetRatio: a.targetRatio,
              totalInvestedValue: a.currentMarketValue,
              currentMarketValue: a.currentMarketValue,
              currentRatio: a.currentRatio,
              notes: ''
            }))
          )
          // Reload to get backend-assigned IDs
          const refreshedRatios = await AssetRatioService.queryAssetTargetRatios(selectedId.value)
          const refreshedMap = new Map(refreshedRatios.map(r => [r.assetName.toUpperCase(), r]))

          // Update IDs in merged array
          merged.forEach(a => {
            const refreshed = refreshedMap.get(a.assetTicker.toUpperCase())
            if (refreshed) {
              a.id = refreshed.id
            }
          })
          props.showToast('info', 'Target ratios initialized', `${unsaved.length} assets set to current allocation`)
        } catch (err) {
          console.error('Failed to auto-save asset ratios:', err)
        }
      }

      assets.value = merged
    } else if (savedRatios.length > 0) {
      // No holdings but have saved ratios - show them (fallback to backend data)
      assets.value = mapBackendRatios(savedRatios)
    } else {
      // No holdings and no saved ratios
      assets.value = []
    }
  } catch (error) {
    console.error('Failed to load assets:', error)
    props.showToast('error', 'Failed to load assets', String(error))
    assets.value = []
  } finally {
    loading.value = false
  }
}

/* ===== Edit Actions ===== */
const startEdit = (asset: AssetForDisplay) => {
  editingId.value = asset.id
  editForm.value = {
    targetRatio: asset.targetRatio * 100, // Convert 0-1 to 0-100 for display
    notes: asset.notes || ''
  }
}

const cancelEdit = () => {
  editingId.value = null
  editForm.value = {
    targetRatio: 0,
    notes: ''
  }
}

const saveEdit = async (assetId: string) => {
  if (editForm.value.targetRatio < 0 || editForm.value.targetRatio > 100) {
    props.showToast('error', 'Invalid target ratio', 'Target must be between 0% and 100%')
    return
  }

  saving.value = true
  try {
    // Convert percentage back to 0-1 ratio
    const targetRatio = editForm.value.targetRatio / 100

    // Check total target ratio constraint
    const projectedTotal = assets.value.reduce((sum, a) => {
      if (a.id === assetId) return sum + targetRatio
      return sum + (Number(a.targetRatio) || 0)
    }, 0)
    if (projectedTotal > 1 + 1e-6) {
      props.showToast('error', 'Targets exceed 100%', 'Adjust other assets before raising this target.')
      return
    }

    const asset = assets.value.find(a => a.id === assetId)
    if (!asset) {
      props.showToast('error', 'Asset not found')
      return
    }

    // Persist when we have a backend id (non-local)
    if (!asset.id.startsWith('local-') && !asset.id.startsWith('new-')) {
      try {
        await AssetRatioService.updateAssetTargetRatio(assetId, targetRatio, editForm.value.notes)
      } catch (err) {
        console.error('Failed to update asset ratio:', err)
        props.showToast('error', 'Failed to update target ratio', String(err))
        return
      }
    }

    asset.targetRatio = targetRatio
    asset.notes = editForm.value.notes

    // Refresh setup status so the menu warning icon updates
    await setupStatus.refresh()
    props.showToast('success', 'Target ratio updated')
    cancelEdit()
  } catch (error) {
    console.error('Failed to update asset ratio:', error)
    props.showToast('error', 'Failed to update target ratio', String(error))
  } finally {
    saving.value = false
  }
}

/* ===== Delete Asset ===== */
const deleteAsset = async (assetId: string) => {
  const asset = assets.value.find(a => a.id === assetId)
  if (!asset) {
    props.showToast('error', t('asset-ratios.delete-error'))
    return
  }

  // Double-check that asset has no money allocated
  if (asset.currentMarketValue >= 0.01) {
    props.showToast('warn', t('asset-ratios.delete-error'), 'Cannot delete an asset with allocated funds')
    return
  }

  // Confirm deletion
  if (!confirm(t('asset-ratios.delete-confirm-message', { ticker: asset.assetTicker }))) {
    return
  }

  try {
    // Delete from backend if it has a valid ID (not local, not new, not empty GUID)
    const isLocalId = asset.id.startsWith('local-') || asset.id.startsWith('new-') || asset.id.includes('-backend-') || asset.id.includes('-br-') || asset.id.includes('-us-') || asset.id.includes('-fi-')
    if (!isLocalId && isValidGuid(asset.id)) {
      await AssetRatioService.deleteAssetTargetRatio(assetId)
    }

    // Remove from local array
    assets.value = assets.value.filter(a => a.id !== assetId)

    props.showToast('success', t('asset-ratios.delete-success'))
  } catch (error) {
    console.error('Failed to delete asset:', error)
    props.showToast('error', t('asset-ratios.delete-error'), String(error))
  }
}

/* ===== Autocomplete Functions ===== */
// Cache for ticker searches to avoid repeated API calls
const tickerCache = ref<Map<string, AssetLookupResponse[]>>(new Map())

const onTickerInput = () => {
  const ticker = addForm.value.ticker.trim().toUpperCase()

  // Clear any existing timer
  if (debounceTimer) {
    clearTimeout(debounceTimer)
  }

  // Hide autocomplete if empty
  if (ticker.length === 0) {
    showAutocomplete.value = false
    autocompleteResults.value = []
    return
  }

  // Check cache first - show cached results immediately while fetching new ones
  const cachedResults = tickerCache.value.get(ticker)
  if (cachedResults && cachedResults.length > 0) {
    autocompleteResults.value = cachedResults
    showAutocomplete.value = true
  }

  // Debounce API call - shorter delay (200ms) for responsive filtering
  debounceTimer = setTimeout(async () => {
    try {
      // Use search endpoint for prefix matching (returns multiple results)
      const results = await AmericanStockService.search(ticker, 20)
      if (results.length > 0) {
        autocompleteResults.value = results
        tickerCache.value.set(ticker, results)
        showAutocomplete.value = true
      } else if (!cachedResults) {
        // Only clear if we don't have cached results
        autocompleteResults.value = []
        showAutocomplete.value = false
      }
    } catch (error) {
      console.error('Failed to search tickers:', error)
      if (!cachedResults) {
        autocompleteResults.value = []
        showAutocomplete.value = false
      }
    }
  }, 200)
}

const selectAutocompleteTicker = (result: AssetLookupResponse) => {
  addForm.value.ticker = result.ticker

  // Auto-fill asset type based on lookup result (type and exchange from database)
  const typeLC = (result.type || '').toLowerCase()
  const exchangeLC = (result.exchange || '').toLowerCase()

  if (typeLC === 'reit') {
    addForm.value.assetType = 'REIT'
  } else if (typeLC === 'fii' || typeLC === 'fundo imobiliário') {
    addForm.value.assetType = 'FII'
  } else if (typeLC === 'stock' || typeLC === 'brazilian stock') {
    // Check if Brazilian or American based on exchange
    if (exchangeLC === 'br' || exchangeLC === 'brazil' || exchangeLC === 'b3' || exchangeLC === 'bovespa') {
      addForm.value.assetType = 'HomeStocks'
    } else {
      addForm.value.assetType = 'InternationalStocks'
    }
  } else if (exchangeLC === 'us' || exchangeLC === 'usa' || exchangeLC === 'nyse' || exchangeLC === 'nasdaq') {
    addForm.value.assetType = 'InternationalStocks'
  } else if (exchangeLC === 'br' || exchangeLC === 'brazil' || exchangeLC === 'b3' || exchangeLC === 'bovespa') {
    addForm.value.assetType = 'HomeStocks'
  } else {
    // Default based on type string
    addForm.value.assetType = 'InternationalStocks'
  }

  showAutocomplete.value = false
  autocompleteResults.value = []
}

const hideAutocomplete = () => {
  // Small delay to allow click events on dropdown items to fire
  setTimeout(() => {
    showAutocomplete.value = false
  }, 200)
}

const addAssetManually = async () => {
  const ticker = addForm.value.ticker.trim().toUpperCase()
  let assetType = addForm.value.assetType
  const rating = Number(addForm.value.rating) || 0

  if (!ticker) {
    props.showToast('error', 'Ticker is required')
    return
  }

  // If no asset type detected, try to lookup from database
  if (!assetType) {
    try {
      const lookupResult = await AmericanStockService.lookup(ticker)
      if (lookupResult) {
        const typeLC = (lookupResult.type || '').toLowerCase()
        const exchangeLC = (lookupResult.exchange || '').toLowerCase()

        if (typeLC === 'reit') {
          assetType = 'REIT'
        } else if (typeLC === 'fii') {
          assetType = 'FII'
        } else if (exchangeLC === 'br' || exchangeLC === 'brazil' || exchangeLC === 'b3') {
          assetType = 'HomeStocks'
        } else {
          assetType = 'InternationalStocks'
        }
      }
    } catch {
      // Ignore lookup errors, default to InternationalStocks
    }
  }

  // Default to InternationalStocks if still no type
  if (!assetType) {
    assetType = 'InternationalStocks'
  }

  // Check if already exists
  const existingAsset = assets.value.find(a => a.assetTicker.toUpperCase() === ticker)
  if (existingAsset) {
    props.showToast('error', 'Asset already exists', `${ticker} is already in your target list`)
    return
  }

  // Create new asset object
  const newAsset: AssetForDisplay = {
    id: `new-${Date.now()}`,
    assetName: ticker,
    assetTicker: ticker,
    assetType,
    currentMarketValue: 0,
    currentRatio: 0,
    targetRatio: 0, // Will be calculated when "Apply Ratings" is clicked
    quantity: 0,
    notes: '',
    rating
  }

  // Persist to backend immediately
  if (selectedId.value) {
    try {
      const response = await AssetRatioService.batchCreateAssetTargetRatios(
        selectedId.value,
        [{
          assetName: ticker,
          targetRatio: 0,
          totalInvestedValue: 0,
          currentMarketValue: 0,
          currentRatio: 0,
          notes: '',
          rating
        }]
      )
      // Get the ID from backend response
      if (response.assetRatios && response.assetRatios.length > 0) {
        const createdRatio = response.assetRatios.find(r => r.assetName.toUpperCase() === ticker)
        if (createdRatio && createdRatio.id) {
          newAsset.id = createdRatio.id
        }
      }
    } catch (err) {
      console.error('Failed to persist asset:', err)
      props.showToast('error', 'Failed to save asset', 'Asset added locally but could not be saved to server')
    }
  }

  assets.value.push(newAsset)
  addForm.value = { ticker: '', assetType: '', rating: 0 }
  props.showToast('success', 'Asset added', `${ticker} added as ${getAssetTypeLabel(assetType)}. Click "Apply Ratings" to calculate allocation.`)
}

const addFixedIncomeIndex = async () => {
  const indexCode = addFixedIncomeForm.value.indexCode
  const rating = Number(addFixedIncomeForm.value.rating) || 0

  if (!indexCode) {
    props.showToast('error', 'Please select a Fixed Income index')
    return
  }

  const selectedIndex = fixedIncomeIndices.find(i => i.code === indexCode)
  if (!selectedIndex) {
    props.showToast('error', 'Invalid index selected')
    return
  }

  // Check if already exists
  const existingAsset = assets.value.find(a => a.assetTicker.toUpperCase() === indexCode.toUpperCase())
  if (existingAsset) {
    props.showToast('error', 'Index already exists', `${selectedIndex.name} is already in your target list`)
    return
  }

  const assetType = selectedIndex.country === 'BR' ? 'FixedIncome-BR' : 'FixedIncome-US'

  // Add to local list first
  const newAsset: AssetForDisplay = {
    id: `new-fi-${Date.now()}`,
    assetName: selectedIndex.name,
    assetTicker: selectedIndex.code,
    assetType,
    currentMarketValue: 0,
    currentRatio: 0,
    targetRatio: 0, // Will be calculated when "Apply Ratings" is clicked
    quantity: 0,
    notes: selectedIndex.description,
    rating
  }

  // Try to persist to backend
  if (selectedId.value) {
    try {
      const response = await AssetRatioService.batchCreateAssetTargetRatios(
        selectedId.value,
        [{
          assetName: selectedIndex.code,
          targetRatio: 0,
          totalInvestedValue: 0,
          currentMarketValue: 0,
          currentRatio: 0,
          notes: selectedIndex.description
        }]
      )
      // Get the ID from backend response
      if (response.assetRatios && response.assetRatios.length > 0) {
        const createdRatio = response.assetRatios.find(r => r.assetName.toUpperCase() === selectedIndex.code.toUpperCase())
        if (createdRatio && createdRatio.id) {
          newAsset.id = createdRatio.id
        }
      }
    } catch (err) {
      console.error('Failed to persist fixed income index:', err)
      // Continue anyway - will be persisted on next load
    }
  }

  assets.value.push(newAsset)
  addFixedIncomeForm.value = { indexCode: '', rating: 0 }
  props.showToast('success', `${selectedIndex.name} added`, `Click "Apply Ratings" to calculate allocation.`)
}

/* ===== Rating Update ===== */
const updateAssetRating = async (assetId: string, rating: number) => {
  const asset = assets.value.find(a => a.id === assetId)
  if (asset) {
    asset.rating = rating

    // Persist to backend if it has a valid ID
    if (asset.id && !asset.id.startsWith('local-') && !asset.id.startsWith('new-')) {
      try {
        await AssetRatioService.updateAssetTargetRatio(asset.id, asset.targetRatio, asset.notes, rating)
      } catch (err) {
        console.error(`Failed to persist rating for ${asset.assetTicker}:`, err)
      }
    }
  }
}

/* ===== Get Macro Allocation for Category ===== */
const getCategoryMacroAllocation = (category: 'brStocks' | 'fii' | 'fixedIncome' | 'usStocks' | 'reit' | 'crypto' | 'other'): number => {
  if (!macroAllocation.value) return 0

  switch (category) {
    case 'brStocks':
      return macroAllocation.value.homeStocksAllocation || 0
    case 'fii':
      return macroAllocation.value.fiiAllocation || 0
    case 'fixedIncome':
      return macroAllocation.value.fixedIncomeAllocation || 0
    case 'usStocks':
      return macroAllocation.value.internationalStocksAllocation || 0
    case 'reit':
      return macroAllocation.value.reitAllocation || 0
    case 'crypto':
      return macroAllocation.value.cryptoAllocation || 0
    case 'other':
      // Sum of other categories not covered (crypto now has its own category)
      return (macroAllocation.value.homeETFAllocation || 0) +
             (macroAllocation.value.internationalETFAllocation || 0) +
             (macroAllocation.value.alternativeAssetsAllocation || 0) +
             (macroAllocation.value.cashAllocation || 0)
    default:
      return 0
  }
}

/* ===== Equal Split Function ===== */
const equalSplit = async (categoryAssets: AssetForDisplay[], category: 'brStocks' | 'fii' | 'fixedIncome' | 'usStocks' | 'reit' | 'crypto' | 'other') => {
  if (categoryAssets.length === 0) return

  const macroTarget = getCategoryMacroAllocation(category)
  if (macroTarget === 0) {
    props.showToast('warn', 'No macro allocation', 'Please set macro allocation for this category first in Rebalance settings.')
    return
  }

  // Round to 4 decimal places (0.01% precision) to avoid floating point errors
  const roundTo4 = (n: number) => Math.round(n * 10000) / 10000
  const equalRatio = roundTo4(macroTarget / categoryAssets.length)

  // Calculate total assigned and adjust last asset for rounding
  let assignedTotal = 0

  // Update each asset's target ratio
  for (let i = 0; i < categoryAssets.length; i++) {
    const asset = categoryAssets[i]
    const isLast = i === categoryAssets.length - 1

    // Last asset gets the remainder to ensure exact sum
    const ratio = isLast ? roundTo4(macroTarget - assignedTotal) : equalRatio
    asset.targetRatio = ratio
    asset.rating = 0 // Reset rating when using equal split
    assignedTotal += ratio

    // Persist to backend if it has a valid ID
    if (asset.id && !asset.id.startsWith('local-') && !asset.id.startsWith('new-')) {
      try {
        await AssetRatioService.updateAssetTargetRatio(asset.id, ratio, asset.notes)
      } catch (err) {
        console.error(`Failed to update ${asset.assetTicker}:`, err)
      }
    }
  }

  props.showToast('success', 'Equal split applied', `${categoryAssets.length} assets set to ${formatPercentage(equalRatio)} each`)
}

/* ===== Apply Ratings Function ===== */
const applyRatings = async (categoryAssets: AssetForDisplay[], category: 'brStocks' | 'fii' | 'fixedIncome' | 'usStocks' | 'reit' | 'crypto' | 'other') => {
  if (categoryAssets.length === 0) return

  const macroTarget = getCategoryMacroAllocation(category)
  if (macroTarget === 0) {
    props.showToast('warn', 'No macro allocation', 'Please set macro allocation for this category first in Rebalance settings.')
    return
  }

  // ONLY process assets that have ratings > 0
  // Assets without ratings keep their existing targetRatio unchanged
  const ratedAssets = categoryAssets.filter(a => (a.rating || 0) > 0)
  const unratedAssets = categoryAssets.filter(a => (a.rating || 0) === 0)

  if (ratedAssets.length === 0) {
    props.showToast('warn', 'No ratings set', 'Please rate at least one asset in this category.')
    return
  }

  // Calculate total stars among rated assets only
  const totalStars = ratedAssets.reduce((sum, a) => sum + (a.rating || 0), 0)

  // Calculate existing allocation used by unrated assets (they keep their current targetRatio)
  const unratedAllocation = unratedAssets.reduce((sum, a) => sum + (a.targetRatio || 0), 0)

  // Available allocation for rated assets = macroTarget - allocation already used by unrated assets
  const availableForRated = Math.max(0, macroTarget - unratedAllocation)

  if (availableForRated <= 0) {
    props.showToast('warn', 'No allocation available', 'Unrated assets already use the full macro allocation. Reduce their targets or rate them.')
    return
  }

  // Calculate ratio per star using only the available allocation
  const ratioPerStar = availableForRated / totalStars

  // Round to 4 decimal places (0.01% precision) to avoid floating point errors
  const roundTo4 = (n: number) => Math.round(n * 10000) / 10000

  // First pass: calculate and round ratios for rated assets only, track assigned total
  const ratios: { asset: AssetForDisplay; ratio: number }[] = []
  let assignedTotal = 0

  for (const asset of ratedAssets) {
    const rating = asset.rating || 0
    const ratio = roundTo4(rating * ratioPerStar)
    ratios.push({ asset, ratio })
    assignedTotal += ratio
  }

  // Adjust for rounding to ensure we hit exactly availableForRated
  // The difference should be applied to the asset with highest rating
  const diff = roundTo4(availableForRated - assignedTotal)
  if (Math.abs(diff) > 0 && ratios.length > 0) {
    // Find asset with highest rating to absorb the rounding difference
    const maxRatingAsset = ratios.reduce((max, curr) =>
      (curr.asset.rating || 0) > (max.asset.rating || 0) ? curr : max
    )
    maxRatingAsset.ratio = roundTo4(maxRatingAsset.ratio + diff)
  }

  // Apply the calculated ratios ONLY to rated assets
  for (const { asset, ratio } of ratios) {
    asset.targetRatio = Math.max(0, ratio)

    // Persist to backend if it has a valid ID
    if (asset.id && !asset.id.startsWith('local-') && !asset.id.startsWith('new-')) {
      try {
        await AssetRatioService.updateAssetTargetRatio(asset.id, asset.targetRatio, asset.notes)
      } catch (err) {
        console.error(`Failed to update ${asset.assetTicker}:`, err)
      }
    }
  }

  props.showToast('success', 'Ratings applied', `${ratedAssets.length} rated assets updated based on ${totalStars} total stars (${unratedAssets.length} unrated assets unchanged)`)
}

/* ===== Apply All Ratings (Global) ===== */
const applyAllRatings = async () => {
  // Apply ratings across all categories that have assets
  const categories: { assets: AssetForDisplay[]; category: 'brStocks' | 'fii' | 'fixedIncome' | 'usStocks' | 'reit' | 'crypto' | 'other' }[] = [
    { assets: brStockAssets.value, category: 'brStocks' },
    { assets: fiiAssets.value, category: 'fii' },
    { assets: fixedIncomeAssets.value, category: 'fixedIncome' },
    { assets: usStockAssets.value, category: 'usStocks' },
    { assets: reitAssets.value, category: 'reit' },
    { assets: otherAssets.value, category: 'other' }
  ]

  let totalUpdated = 0
  let totalUnchanged = 0
  let categoriesWithNoRatings: string[] = []
  let categoriesWithNoMacro: string[] = []

  for (const { assets: categoryAssets, category } of categories) {
    if (categoryAssets.length === 0) continue

    const macroTarget = getCategoryMacroAllocation(category)
    if (macroTarget === 0) {
      categoriesWithNoMacro.push(category)
      continue
    }

    // ONLY process assets that have ratings > 0
    // Assets without ratings keep their existing targetRatio unchanged
    const ratedAssets = categoryAssets.filter(a => (a.rating || 0) > 0)
    const unratedAssets = categoryAssets.filter(a => (a.rating || 0) === 0)

    if (ratedAssets.length === 0) {
      categoriesWithNoRatings.push(category)
      continue
    }

    const totalStars = ratedAssets.reduce((sum, a) => sum + (a.rating || 0), 0)

    // Calculate existing allocation used by unrated assets (they keep their current targetRatio)
    const unratedAllocation = unratedAssets.reduce((sum, a) => sum + (a.targetRatio || 0), 0)

    // Available allocation for rated assets = macroTarget - allocation already used by unrated assets
    const availableForRated = Math.max(0, macroTarget - unratedAllocation)

    if (availableForRated <= 0) {
      // Skip this category but don't warn (global operation)
      continue
    }

    // Calculate ratio per star using only the available allocation
    const ratioPerStar = availableForRated / totalStars

    // Track rounding adjustments
    let assignedTotal = 0
    const ratios: { asset: AssetForDisplay; ratio: number }[] = []

    // First pass: calculate ratios for rated assets only
    for (const asset of ratedAssets) {
      const rating = asset.rating || 0
      const ratio = rating * ratioPerStar
      ratios.push({ asset, ratio })
      assignedTotal += ratio
    }

    // Adjust for rounding to ensure we hit exactly availableForRated
    const diff = availableForRated - assignedTotal
    if (Math.abs(diff) > 0.0001 && ratios.length > 0) {
      const maxRatingAsset = ratios.reduce((max, curr) =>
        (curr.asset.rating || 0) > (max.asset.rating || 0) ? curr : max
      )
      maxRatingAsset.ratio += diff
    }

    // Apply the calculated ratios ONLY to rated assets
    for (const { asset, ratio } of ratios) {
      asset.targetRatio = Math.max(0, ratio)

      // Persist to backend if it has a valid ID
      if (asset.id && !asset.id.startsWith('local-') && !asset.id.startsWith('new-')) {
        try {
          await AssetRatioService.updateAssetTargetRatio(asset.id, asset.targetRatio, asset.notes)
        } catch (err) {
          console.error(`Failed to update ${asset.assetTicker}:`, err)
        }
      }
      totalUpdated++
    }
    totalUnchanged += unratedAssets.length
  }

  if (totalUpdated > 0) {
    const unchangedMsg = totalUnchanged > 0 ? ` (${totalUnchanged} unrated assets unchanged)` : ''
    props.showToast('success', 'All ratings applied', `${totalUpdated} rated assets updated across all categories${unchangedMsg}`)
  } else if (categoriesWithNoRatings.length > 0) {
    props.showToast('warn', 'No ratings set', 'Please rate assets using the coin icons first.')
  } else if (categoriesWithNoMacro.length > 0) {
    props.showToast('warn', 'No macro allocation', 'Please set macro allocations in Rebalance settings first.')
  } else {
    props.showToast('info', 'No assets to update')
  }
}

/* ===== Set Allocations Per Sector (SectorAllocation mode) ===== */
const setAllocationsPerSector = async () => {
  if (!selectedId.value) return

  settingSectorAllocations.value = true
  try {
    // Step 1: Apply equal split to all asset types that support sectors
    const sectorAssetTypes = [
      { assets: brStockAssets.value, category: 'brStocks' as const, assetTypeName: 'HomeStocks' },
      { assets: usStockAssets.value, category: 'usStocks' as const, assetTypeName: 'InternationalStocks' },
      { assets: fiiAssets.value, category: 'fii' as const, assetTypeName: 'FII' },
      { assets: reitAssets.value, category: 'reit' as const, assetTypeName: 'REIT' }
    ]

    let totalAssetsUpdated = 0

    for (const { assets: categoryAssets, category } of sectorAssetTypes) {
      if (categoryAssets.length === 0) continue

      const macroTarget = getCategoryMacroAllocation(category)
      if (macroTarget === 0) continue

      // Apply equal split to all assets in this category
      const equalRatio = macroTarget / categoryAssets.length

      for (let i = 0; i < categoryAssets.length; i++) {
        const asset = categoryAssets[i]
        // Last asset gets remainder to ensure exact sum
        const isLast = i === categoryAssets.length - 1
        const assignedSoFar = equalRatio * i
        const ratio = isLast ? macroTarget - assignedSoFar : equalRatio

        asset.targetRatio = Math.round(ratio * 10000) / 10000
        asset.rating = 0 // Reset rating when using equal split

        // Persist to backend
        if (asset.id && !asset.id.startsWith('local-') && !asset.id.startsWith('new-')) {
          try {
            await AssetRatioService.updateAssetTargetRatio(asset.id, asset.targetRatio, asset.notes)
          } catch (err) {
            console.error(`Failed to update ${asset.assetTicker}:`, err)
          }
        }
        totalAssetsUpdated++
      }
    }

    // Step 2: Get sector composition from backend to know which sectors have assets
    const compositions = await SectorAllocationService.getSectorComposition(selectedId.value)

    // Step 3: Generate sector allocations from composition
    // Group compositions by asset type
    const compositionsByType = new Map<string, SectorComposition[]>()
    for (const comp of compositions) {
      const existing = compositionsByType.get(comp.assetType) || []
      existing.push(comp)
      compositionsByType.set(comp.assetType, existing)
    }

    // Build sector allocations with equal split per asset type
    // Sector allocations should sum to the macro allocation for each asset type (not 100%)
    const sectorAllocations: SaveSectorAllocationItem[] = []

    for (const { assetTypeName, category } of sectorAssetTypes) {
      const typeCompositions = compositionsByType.get(assetTypeName) || []
      if (typeCompositions.length === 0) continue

      // Get macro allocation for this asset type (as decimal ratio, e.g., 0.10 for 10%)
      const macroTarget = getCategoryMacroAllocation(category)
      if (macroTarget === 0) continue

      // Equal split among sectors that have assets
      // macroTarget is already a decimal ratio (0-1), so equalRatio is also 0-1
      const equalRatio = macroTarget / typeCompositions.length

      for (let i = 0; i < typeCompositions.length; i++) {
        const comp = typeCompositions[i]
        // Last sector gets remainder to ensure exact sum
        const isLast = i === typeCompositions.length - 1
        const assignedSoFar = equalRatio * i
        const ratio = isLast ? macroTarget - assignedSoFar : equalRatio

        sectorAllocations.push({
          assetType: assetTypeName,
          sector: comp.sector,
          // Already a decimal ratio (0-1), no conversion needed
          targetPercentage: Math.round(ratio * 10000) / 10000,
          priority: 0
        })
      }
    }

    // Step 4: Save sector allocations (will replace existing ones)
    if (sectorAllocations.length > 0) {
      // First delete existing allocations for these asset types
      const existingAllocations = await SectorAllocationService.getSectorAllocation(selectedId.value)
      for (const existing of existingAllocations) {
        try {
          await SectorAllocationService.deleteSectorAllocation(existing.id)
        } catch (err) {
          console.error(`Failed to delete sector allocation ${existing.id}:`, err)
        }
      }

      // Save new allocations
      await SectorAllocationService.saveSectorAllocation(selectedId.value, sectorAllocations)
    }

    props.showToast(
      'success',
      t('asset-ratios.set-allocations-per-sector-success'),
      `${totalAssetsUpdated} ${t('asset-ratios.assets-updated')}, ${sectorAllocations.length} ${t('asset-ratios.sector-allocations-created')}`
    )
  } catch (err) {
    console.error('Failed to set allocations per sector:', err)
    props.showToast('error', t('asset-ratios.set-allocations-per-sector-error'), String(err))
  } finally {
    settingSectorAllocations.value = false
  }
}

/* ===== Load Macro Allocation ===== */
const loadMacroAllocation = async () => {
  if (!selectedId.value) {
    macroAllocation.value = null
    return
  }

  try {
    const response = await AllocationService.getAllocation(selectedId.value)
    macroAllocation.value = response?.macroAllocation || null
  } catch (err) {
    console.error('Failed to load macro allocation:', err)
    macroAllocation.value = null
  }
}

/* ===== Portfolio Change ===== */
const onPortfolioChanged = (portfolioId: string) => {
  selectedId.value = portfolioId
}

watch(selectedId, () => {
  loadAssets()
  loadMacroAllocation()
})

// initial load if already selected
if (selectedId.value) {
  loadAssets()
  loadMacroAllocation()
}
</script>

<style scoped>
/* Additional styling if needed */
</style>
