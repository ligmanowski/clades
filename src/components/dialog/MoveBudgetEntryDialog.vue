<template>
  <Dialog
    v-model:visible="visible"
    :header="t('move-entry.title')"
    modal
    :style="{ width: '28rem' }"
    :closable="!loading"
    :closeOnEscape="!loading"
  >
    <div class="space-y-4">
      <!-- Entry info -->
      <div class="p-3 bg-surface-100 dark:bg-surface-800 rounded-lg">
        <div class="text-sm text-muted-color">{{ t('move-entry.entry') }}</div>
        <div class="font-semibold text-lg">{{ entry?.name }}</div>
        <div class="text-sm text-muted-color">
          {{ entry?.categoryGroupName }} / {{ entry?.categoryName }} &mdash;
          <span :class="entry?.categoryGroupName === 'Income' ? 'text-green-600' : 'text-red-500'">
            ${{ Math.abs(entry?.amount ?? 0).toFixed(2) }}
          </span>
        </div>
      </div>

      <!-- Has children warning -->
      <div v-if="hasChildren" class="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
        <div class="flex items-start gap-2">
          <i class="pi pi-exclamation-triangle text-red-600 dark:text-red-400 mt-0.5"></i>
          <div class="text-sm text-red-800 dark:text-red-200">
            {{ t('move-entry.has-children-warning') }}
          </div>
        </div>
      </div>

      <template v-if="!hasChildren">
        <!-- Target budget selector -->
        <div>
          <label class="block text-sm font-medium mb-2">{{ t('move-entry.target-budget') }}</label>
          <Select
            v-model="targetBudgetId"
            :options="availableBudgets"
            optionLabel="name"
            optionValue="id"
            filter
            :placeholder="t('move-entry.select-budget')"
            class="w-full"
            :disabled="loading || budgetsLoading"
            :loading="budgetsLoading"
          >
            <template #option="{ option }">
              <div class="flex items-center gap-2">
                <span class="font-semibold">{{ option.name }}</span>
                <span v-if="option.id === sourceLedgerId" class="text-xs text-muted-color">({{ t('move-entry.current') }})</span>
              </div>
            </template>
          </Select>
        </div>

        <!-- Target category selector -->
        <div v-if="targetBudgetId">
          <label class="block text-sm font-medium mb-2">{{ t('move-entry.target-category') }}</label>
          <Select
            v-model="targetCategoryId"
            :options="targetCategories"
            optionLabel="label"
            optionValue="id"
            :optionGroupLabel="'group'"
            :optionGroupChildren="'items'"
            :placeholder="categoriesLoading ? t('move-entry.loading-categories') : t('move-entry.select-category')"
            class="w-full"
            :disabled="loading || categoriesLoading"
            :loading="categoriesLoading"
          />
        </div>

        <!-- Warning -->
        <div class="p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
          <div class="flex items-start gap-2">
            <i class="pi pi-exclamation-triangle text-yellow-600 dark:text-yellow-400 mt-0.5"></i>
            <div class="text-sm text-yellow-800 dark:text-yellow-200">
              {{ t('move-entry.warning') }}
            </div>
          </div>
        </div>
      </template>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <Button
          :label="t('move-entry.cancel')"
          text
          :disabled="loading"
          @click="onCancel"
        />
        <Button
          v-if="!hasChildren"
          :label="t('move-entry.confirm')"
          icon="pi pi-sync"
          :loading="loading"
          :disabled="!canConfirm"
          @click="onConfirm"
        />
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import Dialog from 'primevue/dialog'
import Select from 'primevue/select'
import Button from 'primevue/button'
import { BudgetService, type Budget, type Category, type Entry } from '@/services/BudgetService'

const { t } = useI18n()

const props = defineProps<{
  modelValue: boolean
  entry: Entry | null
  sourceLedgerId: string
  month: number
  year: number
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'moved', result: { entryName: string; targetBudgetName: string }): void
  (e: 'error', error: string): void
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v)
})

const loading = ref(false)
const budgetsLoading = ref(false)
const categoriesLoading = ref(false)
const budgets = ref<Budget[]>([])
const targetBudgetId = ref<string | null>(null)
const targetCategoryId = ref<string | null>(null)
const rawCategories = ref<Category[]>([])

const hasChildren = computed(() => (props.entry?.childEntries?.length ?? 0) > 0)

const availableBudgets = computed(() =>
  budgets.value.filter(b => b.id !== props.sourceLedgerId)
)

// Group categories by groupName for the grouped dropdown
const targetCategories = computed(() => {
  const groups: Record<string, { group: string; items: { id: string; label: string }[] }> = {}
  for (const cat of rawCategories.value) {
    if (!groups[cat.groupName]) groups[cat.groupName] = { group: cat.groupName, items: [] }
    groups[cat.groupName].items.push({ id: cat.id, label: cat.name })
  }
  return Object.values(groups)
})

const canConfirm = computed(() =>
  targetBudgetId.value &&
  targetCategoryId.value &&
  targetBudgetId.value !== props.sourceLedgerId &&
  !loading.value
)

async function loadBudgets() {
  budgetsLoading.value = true
  try {
    budgets.value = await BudgetService.listBudgets()
  } catch (e) {
    console.error('[MoveBudgetEntryDialog] Failed to load budgets:', e)
    budgets.value = []
  } finally {
    budgetsLoading.value = false
  }
}

async function loadCategories(ledgerId: string) {
  categoriesLoading.value = true
  rawCategories.value = []
  targetCategoryId.value = null
  try {
    rawCategories.value = await BudgetService.getCategories(ledgerId)
    // Auto-select matching category by name if exists
    if (props.entry) {
      const match = rawCategories.value.find(c => c.name === props.entry!.categoryName && c.groupName === props.entry!.categoryGroupName)
      if (match) targetCategoryId.value = match.id
    }
  } catch (e) {
    console.error('[MoveBudgetEntryDialog] Failed to load categories:', e)
  } finally {
    categoriesLoading.value = false
  }
}

function onCancel() {
  visible.value = false
  targetBudgetId.value = null
  targetCategoryId.value = null
}

async function onConfirm() {
  if (!targetBudgetId.value || !targetCategoryId.value || !props.entry) return

  loading.value = true
  try {
    const result = await BudgetService.moveEntry({
      entry: props.entry,
      targetLedgerId: targetBudgetId.value,
      targetCategoryId: targetCategoryId.value,
      month: props.month,
      year: props.year,
    })

    if (result.success) {
      const targetBudget = budgets.value.find(b => b.id === targetBudgetId.value)
      emit('moved', {
        entryName: props.entry.name,
        targetBudgetName: targetBudget?.name || ''
      })
      visible.value = false
      targetBudgetId.value = null
      targetCategoryId.value = null
    } else {
      emit('error', result.message || t('move-entry.error-generic'))
    }
  } catch (e: any) {
    console.error('[MoveBudgetEntryDialog] Move failed:', e)
    emit('error', e?.message || t('move-entry.error-generic'))
  } finally {
    loading.value = false
  }
}

// Load categories when target budget changes
watch(targetBudgetId, (newId) => {
  if (newId) loadCategories(newId)
  else { rawCategories.value = []; targetCategoryId.value = null }
})

// Reset when dialog opens
watch(() => props.modelValue, (newVal) => {
  if (newVal) {
    targetBudgetId.value = null
    targetCategoryId.value = null
    rawCategories.value = []
    loadBudgets()
  }
})

onMounted(() => {
  if (props.modelValue) loadBudgets()
})
</script>
