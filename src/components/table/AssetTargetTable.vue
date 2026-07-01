<template>
  <div>
    <!-- MOBILE: Stacked cards (below md) -->
    <div class="md:hidden space-y-3">
      <div
        v-for="asset in sortedAssets"
        :key="asset.id"
        class="p-3 rounded-lg border"
        :style="{ borderColor: 'var(--surface-border)', backgroundColor: 'var(--surface-ground)' }"
      >
        <!-- Row 1: Ticker + Actions -->
        <div class="flex justify-between items-center mb-2">
          <span class="font-semibold text-sm">{{ asset.assetTicker }}</span>
          <div v-if="editingId !== asset.id" class="flex gap-1">
            <button
              @click="$emit('start-edit', asset)"
              class="p-1.5 rounded-full transition-colors hover:bg-gray-200 dark:hover:bg-gray-700"
              :style="{ color: 'var(--text-color)' }"
            >
              <i class="pi pi-pencil text-sm"></i>
            </button>
            <button
              v-if="canDelete(asset)"
              @click="$emit('delete-asset', asset.id)"
              class="p-1.5 rounded-full transition-colors hover:bg-red-100 dark:hover:bg-red-900"
              :style="{ color: 'var(--red-500)' }"
            >
              <i class="pi pi-trash text-sm"></i>
            </button>
          </div>
          <div v-else class="flex gap-1">
            <button
              @click="$emit('save-edit', asset.id)"
              :disabled="saving"
              class="p-1.5 rounded-full bg-green-500 text-white transition-colors hover:bg-green-600 disabled:opacity-50"
            >
              <i class="pi pi-check text-sm"></i>
            </button>
            <button
              @click="$emit('cancel-edit')"
              :disabled="saving"
              class="p-1.5 rounded-full bg-gray-500 text-white transition-colors hover:bg-gray-600 disabled:opacity-50"
            >
              <i class="pi pi-times text-sm"></i>
            </button>
          </div>
        </div>

        <!-- Row 2: Rating -->
        <div class="mb-2">
          <FinanceRatingAssets
            :modelValue="asset.rating || 0"
            @update:modelValue="$emit('update-rating', asset.id, $event)"
          />
        </div>

        <!-- Row 3: Current | Target -->
        <div class="flex justify-between items-center text-xs">
          <span class="text-muted-color">
            {{ t('asset-ratios.table-current-allocation') }}: <strong :style="{ color: 'var(--text-color)' }">{{ formatPercentage(asset.currentRatio) }}</strong>
          </span>
          <span class="text-muted-color">
            <template v-if="editingId === asset.id">
              {{ t('asset-ratios.table-ideal-allocation') }}:
              <input
                type="number"
                :value="editForm.targetRatio"
                @input="$emit('update:editForm', { ...editForm, targetRatio: Number(($event.target as HTMLInputElement).value) })"
                min="0"
                max="100"
                step="0.01"
                class="w-16 px-1 py-0.5 border rounded text-right text-xs ml-1"
                :style="{
                  backgroundColor: 'var(--surface-card)',
                  color: 'var(--text-color)',
                  borderColor: 'var(--surface-border)'
                }"
              />
            </template>
            <template v-else>
              {{ t('asset-ratios.table-ideal-allocation') }}: <strong :style="{ color: 'var(--text-color)' }">{{ formatPercentage(asset.targetRatio) }}</strong>
            </template>
          </span>
        </div>
      </div>
    </div>

    <!-- DESKTOP: Table (md and above) -->
    <div class="hidden md:block overflow-x-auto">
      <table class="w-full border-collapse">
        <thead>
          <tr
            class="border-b"
            :style="{
              backgroundColor: 'var(--surface-ground)',
              color: 'var(--text-color-secondary)'
            }"
          >
            <th
              class="p-4 text-left font-semibold cursor-pointer select-none hover:bg-gray-100 dark:hover:bg-gray-700"
              @click="toggleSort('ticker')"
            >
              <span class="flex items-center gap-1">
                {{ props.tickerHeader || t('asset-ratios.table-ticker') }}
                <i v-if="sortField === 'ticker'" :class="['pi text-xs', sortOrder === 1 ? 'pi-arrow-up' : 'pi-arrow-down']" />
              </span>
            </th>
            <th class="p-4 text-right font-semibold">{{ t('asset-ratios.table-current-allocation') }}</th>
            <th
              class="p-4 text-center font-semibold cursor-pointer select-none hover:bg-gray-100 dark:hover:bg-gray-700"
              style="width: 100px;"
              v-tooltip.top="t('asset-ratios.table-priority-tooltip')"
              @click="toggleSort('priority')"
            >
              <span class="flex items-center justify-center gap-1">
                {{ t('asset-ratios.table-priority') }}
                <i v-if="sortField === 'priority'" :class="['pi text-xs', sortOrder === 1 ? 'pi-arrow-up' : 'pi-arrow-down']" />
              </span>
            </th>
            <th
              class="p-4 text-right font-semibold cursor-pointer select-none hover:bg-gray-100 dark:hover:bg-gray-700"
              @click="toggleSort('idealAllocation')"
            >
              <span class="flex items-center justify-end gap-1">
                {{ t('asset-ratios.table-ideal-allocation') }}
                <i v-if="sortField === 'idealAllocation'" :class="['pi text-xs', sortOrder === 1 ? 'pi-arrow-up' : 'pi-arrow-down']" />
              </span>
            </th>
            <th class="p-4 text-center font-semibold">{{ t('asset-ratios.table-action') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="asset in sortedAssets"
            :key="asset.id"
            class="border-b hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
          >
            <!-- Ticker -->
            <td class="p-4 font-medium">{{ asset.assetTicker }}</td>

            <!-- Current Ratio % -->
            <td class="p-4 text-right font-medium">
              {{ formatPercentage(asset.currentRatio) }}
            </td>

            <!-- Rating (Priority) -->
            <td class="p-4 text-center">
              <FinanceRatingAssets
                :modelValue="asset.rating || 0"
                @update:modelValue="$emit('update-rating', asset.id, $event)"
              />
            </td>

            <!-- Target Ratio % (Editable) -->
            <td class="p-4">
              <input
                v-if="editingId === asset.id"
                type="number"
                :value="editForm.targetRatio"
                @input="$emit('update:editForm', { ...editForm, targetRatio: Number(($event.target as HTMLInputElement).value) })"
                min="0"
                max="100"
                step="0.01"
                class="w-24 px-2 py-1 border rounded text-right"
                :style="{
                  backgroundColor: 'var(--surface-ground)',
                  color: 'var(--text-color)',
                  borderColor: 'var(--surface-border)'
                }"
              />
              <span v-else class="text-right block">
                {{ formatPercentage(asset.targetRatio) }}
              </span>
            </td>

            <!-- Action Buttons -->
            <td class="p-4 text-center">
              <div v-if="editingId !== asset.id" class="flex gap-1 justify-center">
                <button
                  @click="$emit('start-edit', asset)"
                  class="p-2 rounded-full transition-colors hover:bg-gray-200 dark:hover:bg-gray-700"
                  :style="{ color: 'var(--text-color)' }"
                  v-tooltip.top="t('asset-ratios.table-edit')"
                >
                  <i class="pi pi-pencil text-lg"></i>
                </button>
                <button
                  v-if="canDelete(asset)"
                  @click="$emit('delete-asset', asset.id)"
                  class="p-2 rounded-full transition-colors hover:bg-red-100 dark:hover:bg-red-900"
                  :style="{ color: 'var(--red-500)' }"
                  v-tooltip.top="t('asset-ratios.table-delete')"
                >
                  <i class="pi pi-trash text-lg"></i>
                </button>
              </div>
              <div v-else class="flex gap-2 justify-center">
                <button
                  @click="$emit('save-edit', asset.id)"
                  :disabled="saving"
                  class="p-2 rounded-full bg-green-500 text-white transition-colors hover:bg-green-600 disabled:opacity-50"
                  v-tooltip.top="t('asset-ratios.table-save')"
                >
                  <i class="pi pi-check text-lg"></i>
                </button>
                <button
                  @click="$emit('cancel-edit')"
                  :disabled="saving"
                  class="p-2 rounded-full bg-gray-500 text-white transition-colors hover:bg-gray-600 disabled:opacity-50"
                  v-tooltip.top="t('asset-ratios.table-cancel')"
                >
                  <i class="pi pi-times text-lg"></i>
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import FinanceRatingAssets from '@/components/rating/FinanceRatingAssets.vue'

const { t } = useI18n()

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
  rating?: number
}

const props = defineProps<{
  assets: AssetForDisplay[]
  editingId: string | null
  editForm: { targetRatio: number; notes: string }
  saving: boolean
  tickerHeader?: string // Custom header for the first column (e.g., "Index" for Fixed Income)
}>()

// Sorting state - default to Ideal Allocation descending
type SortField = 'ticker' | 'priority' | 'idealAllocation' | null
const sortField = ref<SortField>('idealAllocation')
const sortOrder = ref<1 | -1>(-1) // 1 = ascending, -1 = descending

function toggleSort(field: SortField) {
  if (sortField.value === field) {
    // Toggle order or reset
    if (sortOrder.value === -1) {
      sortField.value = null
      sortOrder.value = 1
    } else {
      sortOrder.value = -1
    }
  } else {
    sortField.value = field
    sortOrder.value = 1
  }
}

const sortedAssets = computed(() => {
  if (!sortField.value) return props.assets

  return [...props.assets].sort((a, b) => {
    let cmp = 0
    switch (sortField.value) {
      case 'ticker':
        cmp = a.assetTicker.localeCompare(b.assetTicker)
        break
      case 'priority':
        cmp = (a.rating ?? 0) - (b.rating ?? 0)
        break
      case 'idealAllocation':
        cmp = a.targetRatio - b.targetRatio
        break
    }
    return cmp * sortOrder.value
  })
})

defineEmits<{
  (e: 'start-edit', asset: AssetForDisplay): void
  (e: 'save-edit', assetId: string): void
  (e: 'cancel-edit'): void
  (e: 'update:editForm', form: { targetRatio: number; notes: string }): void
  (e: 'update-rating', assetId: string, rating: number): void
  (e: 'delete-asset', assetId: string): void
}>()

// Check if asset can be deleted (only when currentMarketValue is 0 or very small)
const canDelete = (asset: AssetForDisplay): boolean => {
  return asset.currentMarketValue < 0.01
}

const formatPercentage = (ratio: number): string => {
  return `${(ratio * 100).toFixed(2)}%`
}
</script>
