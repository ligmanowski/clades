<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DataTable, Column } from 'primevue'
import InputText from 'primevue/inputtext'
import AutoComplete from 'primevue/autocomplete'
import Dropdown from 'primevue/dropdown'
// Chips removed — tags now use plain InputText (comma-separated)
import Button from 'primevue/button'
import ActionButton from '@/components/button/ActionButton.vue'
import Dialog from 'primevue/dialog'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import type { Entry } from '@/services/BudgetService'
import MoveBudgetEntryDialog from '@/components/dialog/MoveBudgetEntryDialog.vue'
import BillSplitDialog from '@/components/budget/BillSplitDialog.vue'

const { t } = useI18n()

// Translation helpers
const GROUP_KEY_MAP: Record<string, string> = {
  'need': 'home-budget.dashboard.groups.need',
  'want': 'home-budget.dashboard.groups.want',
  'saving': 'home-budget.dashboard.groups.saving',
  'income': 'home-budget.dashboard.groups.income',
  'other': 'home-budget.dashboard.groups.other',
}
function translateGroupName(name: string): string {
  const key = GROUP_KEY_MAP[(name || '').toLowerCase()]
  return key ? t(key) : name
}

const showEntryDialog = ref(false)
const isEditMode = ref(false)
const isChildEntry = ref(false)
const parentEntryName = ref('')
const parentCategoryGroup = ref('')
const currentEntry = ref<Partial<Entry>>({
  dayOfMonth: 1,
  name: '',
  amount: 0,
  categoryId: undefined,
  tags: []
})

// Amount text for natural decimal input — user types freely; parsed on blur
const amountText = ref('0.00')

// Split dialog
const showSplitDialog = ref(false)

// Autocomplete suggestions for description
const filteredNameSuggestions = ref<string[]>([])

// Move entry dialog state
const moveDialogVisible = ref(false)
const moveEntry = ref<Entry | null>(null)

function openMoveDialog(entry: Entry) {
  moveEntry.value = entry
  moveDialogVisible.value = true
}

function onEntryMoved(result: { entryName: string; targetBudgetName: string }) {
  emit('refresh-entries')
}

// Filter state
const viewingChildrenOf = ref<Entry | null>(null)
const savedPage = ref(0) // Track the page before viewing children
const globalSearchValue = ref('') // Global search value
const tagFilter = ref('')
const groupFilter = ref('')

// Tags text for the entry dialog (comma-separated, parsed on save)
const tagsText = ref('')

const props = defineProps<{
  entries: Entry[]
  groupedCategories: any[]
  editingRows: any
  month?: number
  year?: number
  nameSuggestions?: string[]
}>()

const emit = defineEmits([
  'save-entry',
  'bulk-save-entries',
  'delete-entry',
  'open-recurrence',
  'refresh-entries'
])

const allTags = computed(() => {
  const tags = new Set<string>()
  for (const e of props.entries) for (const t of e.tags || []) tags.add(t)
  return Array.from(tags).sort()
})

const allGroups = computed(() => {
  const groups = new Set<string>()
  for (const e of props.entries) if (e.categoryGroupName) groups.add(e.categoryGroupName)
  return Array.from(groups).sort()
})

const displayedEntries = computed(() => {
  let entries = viewingChildrenOf.value
    ? viewingChildrenOf.value.childEntries || []
    : props.entries.filter(e => !e.parentEntryId)

  // Apply global search filter
  if (globalSearchValue.value.trim()) {
    const searchLower = globalSearchValue.value.toLowerCase().trim()
    entries = entries.filter(entry => {
      return (
        entry.name?.toLowerCase().includes(searchLower) ||
        entry.categoryName?.toLowerCase().includes(searchLower) ||
        entry.categoryGroupName?.toLowerCase().includes(searchLower) ||
        entry.amount?.toString().includes(searchLower) ||
        entry.dayOfMonth?.toString().includes(searchLower) ||
        entry.tags?.some(tag => tag.toLowerCase().includes(searchLower))
      )
    })
  }

  if (tagFilter.value) entries = entries.filter(e => e.tags?.includes(tagFilter.value))
  if (groupFilter.value) entries = entries.filter(e => e.categoryGroupName === groupFilter.value)

  return entries
})

// Filtered categories for child entries - only show categories from the same group as parent
const filteredCategoriesForChild = computed(() => {
  if (!isChildEntry.value || !parentCategoryGroup.value) {
    return props.groupedCategories
  }

  let targetGroup = parentCategoryGroup.value === 'Income' ? 'Income' : 'Expenses';

  console.info('Filtering categories for group:', targetGroup, 'from', props.groupedCategories)

  // Filter to only show the group that matches the parent
  let filtered = props.groupedCategories.filter(g => g.label === targetGroup);

  console.info('Filtered categories for child entry:', filtered)

  // Return the filtered array (it's still an array of groups for the Dropdown)
  return filtered;
})

// Flat expense categories for the split dialog
const expenseCategories = computed(() =>
  props.groupedCategories
    .flatMap((g: any) => g.items || [])
    .filter((c: any) => (c.groupName || '').toLowerCase() !== 'income')
)

// ── Amount input helpers ──────────────────────────────────────
// Sync display text whenever the dialog opens (covers both add and edit)
watch(showEntryDialog, open => {
  if (open) amountText.value = (currentEntry.value.amount ?? 0).toFixed(2)
})

function onAmountInput(e: Event) {
  amountText.value = (e.target as HTMLInputElement).value
}

function commitAmount(e: FocusEvent) {
  const raw = (e.target as HTMLInputElement).value
    .replace(/[^\d.,]/g, '')
    .replace(',', '.')
  const parsed = parseFloat(raw)
  currentEntry.value.amount = isNaN(parsed) ? 0 : Math.abs(parsed)
  amountText.value = currentEntry.value.amount.toFixed(2)
}

function selectAllText(e: FocusEvent) {
  ;(e.target as HTMLInputElement)?.select()
}

// ── Description autocomplete ──────────────────────────────────
function searchNames(event: { query: string }) {
  const q = event.query.toLowerCase()
  filteredNameSuggestions.value = (props.nameSuggestions ?? [])
    .filter(n => n.toLowerCase().includes(q))
    .slice(0, 10)
}

// ── Split bill ────────────────────────────────────────────────
function onSplitConfirm(
  items: { name: string; amount: number; categoryId: string; dayOfMonth: number }[]
) {
  const parentId = viewingChildrenOf.value?.id
  if (!parentId) return
  emit('bulk-save-entries', items.map(e => ({ ...e, parentEntryId: parentId })))
}

// Validation computed property
const isFormValid = computed(() => {
  return !!(
    currentEntry.value.dayOfMonth &&
    currentEntry.value.dayOfMonth >= 1 &&
    currentEntry.value.dayOfMonth <= 31 &&
    currentEntry.value.name &&
    currentEntry.value.name.trim() !== '' &&
    currentEntry.value.amount !== undefined &&
    currentEntry.value.amount !== null &&
    currentEntry.value.amount >= 0 &&
    currentEntry.value.categoryId
  )
})

// Watch for entries changes and update viewingChildrenOf if needed
watch(() => props.entries, (newEntries) => {
  if (viewingChildrenOf.value) {
    // Find the updated parent entry by ID
    const updatedParent = newEntries.find(e => e.id === viewingChildrenOf.value?.id)
    if (updatedParent) {
      viewingChildrenOf.value = updatedParent
    }
  }
}, { deep: true })

function getMissingAmount(entry: Entry): number {
  if (!entry.childEntries || entry.childEntries.length === 0) return 0
  const childrenTotal = entry.childEntries.reduce((sum, child) => sum + child.amount, 0)
  const difference = entry.amount - childrenTotal
  return difference > 0 ? difference : 0
}

function openAddDialog(parentData?: any) {
  isEditMode.value = false
  isChildEntry.value = false
  parentCategoryGroup.value = ''
  currentEntry.value = {
    dayOfMonth: new Date().getDate(),
    name: '',
    amount: 0,
    categoryId: undefined,
    tags: []
  }
  tagsText.value = ''
  showEntryDialog.value = true
}

function openAddChildDialog(parentEntry: Entry) {
  console.info('Opening add child dialog for parent entry:', parentEntry)

  isEditMode.value = false
  isChildEntry.value = true
  parentEntryName.value = parentEntry.name
  parentCategoryGroup.value = parentEntry.categoryGroupName // Store parent's category group
  currentEntry.value = {
    dayOfMonth: new Date().getDate(),
    name: '',
    amount: 0,
    categoryId: parentEntry.categoryId,
    tags: [],
    parentEntryId: parentEntry.id
  }
  tagsText.value = ''
  showEntryDialog.value = true
}

function openEditDialog(entry: Entry) {
  isEditMode.value = true
  isChildEntry.value = false
  parentCategoryGroup.value = ''
  // Make a deep copy and ensure categoryId is set
  currentEntry.value = {
    ...entry,
    categoryId: entry.categoryId,
    tags: entry.tags ? [...entry.tags] : []
  }
  tagsText.value = (entry.tags || []).join(', ')
  showEntryDialog.value = true
}

function saveEntry() {
  const tags = tagsText.value.split(',').map(t => t.trim()).filter(t => t.length > 0)
  emit('save-entry', { ...currentEntry.value, tags })
  showEntryDialog.value = false

  // Request refresh if we're viewing children
  if (viewingChildrenOf.value) {
    emit('refresh-entries')
  }
}

function viewChildEntries(parentEntry: Entry) {
  // Save current page before switching to child view
  if (dataTableRef.value) {
    savedPage.value = dataTableRef.value.d_first / dataTableRef.value.rows
  }
  viewingChildrenOf.value = parentEntry
  globalSearchValue.value = ''
  tagFilter.value = ''
  groupFilter.value = ''
}

function backToAllEntries() {
  viewingChildrenOf.value = null
  globalSearchValue.value = '' // Clear search when going back
  // Restore the saved page after a short delay to ensure DOM is updated
  setTimeout(() => {
    if (dataTableRef.value && savedPage.value > 0) {
      dataTableRef.value.d_first = savedPage.value * dataTableRef.value.rows
    }
  }, 50)
}

function resetChildView() {
  viewingChildrenOf.value = null
  savedPage.value = 0
  globalSearchValue.value = ''
}

function getDialogHeader() {
  if (isEditMode.value) return `${currentEntry.value.name} `
  if (isChildEntry.value) return t('home-budget.entry-table.adding-detail-to', { name: parentEntryName.value })
  return t('home-budget.entry-table.add-new-entry')
}

// Expose resetChildView so parent can call it
defineExpose({
  resetChildView
})

const dataTableRef = ref()
</script>

<template>
  <DataTable
    ref="dataTableRef"
    paginator
    :rows="10"
    :value="displayedEntries"
    class="w-full"
    striped-rows
  >
<template #header>
  <div class="flex flex-col gap-3">
    <!-- First row: Back button, Breakdown text, and Missing amount warning -->
    <div v-if="viewingChildrenOf" class="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
      <!-- Back button -->
      <div class="flex items-center gap-2">
        <Button
          icon="pi pi-arrow-left"
          :label="t('home-budget.entry-table.back-to-all')"
          text
          @click="backToAllEntries"
        />
      </div>

      <!-- Breakdown info and Missing amount warning -->
      <div class="flex flex-col md:flex-row md:items-center gap-3">
        <!-- Breakdown text (desktop only) -->
        <div class="hidden md:flex items-center gap-4">
          <span class="text-lg font-semibold">
            {{ t('home-budget.entry-table.breakdown-of', { name: viewingChildrenOf.name }) }}
          </span>
          <span class="font-bold text-xl">
            ${{ (viewingChildrenOf.childEntries || []).reduce((sum, entry) => sum + entry.amount, 0).toFixed(2) }}
          </span>
        </div>

        <!-- Missing amount warning (desktop only) -->
        <div 
          v-if="getMissingAmount(viewingChildrenOf) > 0"
          class="hidden md:flex items-center"
        >
          <div class="flex items-center gap-2 px-4 py-2 bg-orange-50 border border-orange-200 rounded">
            <i class="pi pi-exclamation-triangle text-orange-600"></i>
            <span class="text-sm text-orange-700">
              {{ t('home-budget.entry-table.missing-amount', { amount: '$' + getMissingAmount(viewingChildrenOf).toFixed(2) }) }}
            </span>
            <span class="font-bold text-orange-700">
              Total: ${{ (viewingChildrenOf.childEntries || []).reduce((sum, entry) => sum + entry.amount, 0).toFixed(2) }} / ${{ viewingChildrenOf.amount.toFixed(2) }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Second row: Search + filters + Add button -->
    <div class="flex flex-col gap-2">
      <div class="flex flex-col md:flex-row md:items-center gap-3">
        <!-- Search input -->
        <div class="flex-1 max-w-md">
          <IconField iconPosition="left">
            <InputIcon class="pi pi-search" />
            <InputText
              v-model="globalSearchValue"
              :placeholder="t('home-budget.entry-table.search-items')"
              class="w-full"
            />
          </IconField>
        </div>

        <!-- Right side buttons -->
        <div class="flex items-center gap-2">
        <!-- Add child button when viewing children -->
        <ActionButton
          v-if="viewingChildrenOf"
          action="add-header"
          :label="t('home-budget.entry-table.detail')"
          @click="openAddChildDialog(viewingChildrenOf)"
        />

        <!-- Split bill button — opens the bulk-split dialog -->
        <Button
          v-if="viewingChildrenOf"
          icon="pi pi-sliders-h"
          :label="t('home-budget.split.open-button')"
          size="small"
          outlined
          @click="showSplitDialog = true"
        />

        <!-- Add button when not viewing children -->
        <ActionButton
          v-if="!viewingChildrenOf"
          action="add-header"
          :label="t('home-budget.entry-table.add-new-item')"
          @click="openAddDialog()"
        />
      </div>
    </div>

    <!-- Filter row: group + tag dropdowns (hidden when viewing children) -->
    <div v-if="!viewingChildrenOf && (allGroups.length || allTags.length)" class="flex flex-wrap items-center gap-2">
      <Dropdown
        v-if="allGroups.length"
        v-model="groupFilter"
        :options="[{ label: t('home-budget.entry-table.all-groups'), value: '' }, ...allGroups.map(g => ({ label: g, value: g }))]"
        optionLabel="label"
        optionValue="value"
        :placeholder="t('home-budget.entry-table.all-groups')"
        class="text-sm"
        style="min-width: 140px"
      />
      <Dropdown
        v-if="allTags.length"
        v-model="tagFilter"
        :options="[{ label: t('home-budget.entry-table.all-tags'), value: '' }, ...allTags.map(tag => ({ label: tag, value: tag }))]"
        optionLabel="label"
        optionValue="value"
        :placeholder="t('home-budget.entry-table.all-tags')"
        class="text-sm"
        style="min-width: 140px"
      />
      <button
        v-if="groupFilter || tagFilter"
        class="text-xs text-muted-color hover:text-primary flex items-center gap-1 px-2 py-1 border rounded"
        @click="groupFilter = ''; tagFilter = ''"
      >
        <i class="pi pi-filter-slash text-xs"></i>
        {{ t('home-budget.entry-table.clear-filters') }}
      </button>
    </div>
  </div>
</div>
</template>
<!-- Mobile Column - Shows only on mobile -->
<Column class="md:hidden">
<template #header>
  <div class="flex flex-col gap-2 w-full">
    <div class="flex items-center justify-between w-full">
      <span>{{ viewingChildrenOf ? t('home-budget.entry-table.breakdown-of', { name: viewingChildrenOf.name }) : t('home-budget.entry-table.items-for-month', { count: entries.length }) }}</span>
      <span v-if="viewingChildrenOf" class="font-bold">
        ${{ (viewingChildrenOf.childEntries || []).reduce((sum, entry) => sum + entry.amount, 0).toFixed(2) }}
      </span>
    </div>
    
    <!-- Missing amount warning in header -->
    <div 
      v-if="viewingChildrenOf && getMissingAmount(viewingChildrenOf) > 0"
      class="p-2 bg-orange-50 border border-orange-200 rounded"
    >
      <div class="flex items-center gap-2 text-xs text-orange-700">
        <i class="pi pi-exclamation-triangle"></i>
        <span>{{ t('home-budget.entry-table.missing-amount', { amount: '$' + getMissingAmount(viewingChildrenOf).toFixed(2) }) }}</span>
      </div>
    </div>
  </div>
</template>
      <template #body="{ data }">
        <div class="flex flex-col gap-2 py-2">
          <!-- Entry Info -->
          <div class="flex items-start justify-between">
            <div class="flex-1">
              <div class="flex items-center gap-2 mb-1">
                <i
                  :class="data.categoryGroupName === 'Income'
                    ? 'pi pi-dollar text-green-500'
                    : 'pi pi-dollar text-red-500'"
                />
                <span class="font-semibold">Day {{ data.dayOfMonth ?? '-' }}</span>
              </div>
              <div class="text-base font-medium mb-1">{{ data.name }}</div>
              <div class="text-lg font-bold text-primary">
                ${{ data.amount.toFixed(2) }}
              </div>
              <div class="text-sm text-gray-600 mt-1">
                {{ translateGroupName(data.categoryGroupName) }} • {{ data.categoryName }}
              </div>
              <!-- Tags -->
              <div v-if="data.tags?.length" class="flex gap-1 flex-wrap mt-2">
                <span
                  v-for="tag in data.tags"
                  :key="tag"
                  class="px-2 py-0.5 bg-gray-100 text-xs rounded"
                >
                  {{ tag }}
                </span>
              </div>
              
              <!-- Missing amount warning (mobile) -->
              <div 
                v-if="!viewingChildrenOf && getMissingAmount(data) > 0" 
                class="mt-2 p-2 bg-orange-50 border border-orange-200 rounded"
              >
                <div class="flex items-center gap-2 text-xs text-orange-700">
                  <i class="pi pi-exclamation-triangle"></i>
                  <span>{{ t('home-budget.entry-table.missing-from-detail', { amount: '$' + getMissingAmount(data).toFixed(2) }) }}</span>
                </div>
              </div>
            </div>
            
            <!-- Actions -->
            <div class="flex flex-col gap-1">
              <ActionButton action="edit" @click="openEditDialog(data)" />
              <ActionButton
                v-if="!viewingChildrenOf && data.childEntries?.length"
                action="view-children"
                v-tooltip.left="t('home-budget.entry-table.tooltips.view-detail')"
                v-badge="data.childEntries.length"
                @click="viewChildEntries(data)"
              />
              <ActionButton
                v-if="!viewingChildrenOf"
                action="add"
                v-tooltip.left="t('home-budget.entry-table.tooltips.add-detail')"
                @click="openAddChildDialog(data)"
              />
              <ActionButton action="recurrence" @click="emit('open-recurrence', data)" />
              <ActionButton v-if="!data.childEntries?.length" action="move" v-tooltip.left="t('move-entry.tooltip')" @click="openMoveDialog(data)" />
              <ActionButton action="delete" @click="emit('delete-entry', data)" />
            </div>
          </div>
        </div>
      </template>
    </Column>

    <!-- Desktop Columns - Hidden on mobile -->
    <!-- Icon column -->
    <Column header="" style="width:3rem;text-align:center;" class="hidden md:table-cell">
      <template #body="{ data }">
        <i
          :class="data.categoryGroupName === 'Income'
            ? 'pi pi-dollar text-green-500'
            : 'pi pi-dollar text-red-500'"
        />
      </template>
    </Column>

    <!-- Day -->
    <Column field="dayOfMonth" :header="t('home-budget.entry-table.day')" sortable class="hidden md:table-cell">
      <template #body="{ data }">
        {{ data.dayOfMonth ?? '' }}
      </template>
    </Column>

    <!-- Description -->
    <Column field="name" :header="t('home-budget.entry-table.description')" sortable class="hidden md:table-cell">
      <template #body="{ data }">
        <div class="flex flex-col gap-1">
          <span>{{ data.name }}</span>
          <!-- Missing amount warning (desktop) -->
          <span 
            v-if="!viewingChildrenOf && getMissingAmount(data) > 0" 
            class="text-xs text-orange-600 flex items-center gap-1"
          >
            <i class="pi pi-exclamation-triangle text-xs"></i>
            {{ t('home-budget.entry-table.missing-from-detail', { amount: '$' + getMissingAmount(data).toFixed(2) }) }}
          </span>
        </div>
      </template>
    </Column>

    <!-- Amount -->
    <Column field="amount" :header="t('home-budget.entry-table.amount')" sortable class="hidden md:table-cell">
      <template #body="{ data }">
        {{ data.amount.toFixed(2) }}
      </template>
    </Column>

    <!-- Group (read-only) -->
    <Column field="categoryGroupName" :header="t('home-budget.entry-table.group')" sortable class="hidden md:table-cell" />

    <!-- Category -->
    <Column field="categoryName" :header="t('home-budget.entry-table.category')" sortable class="hidden md:table-cell" />

    <!-- Tags -->
    <Column field="tags" :header="t('home-budget.entry-table.tags')" class="hidden md:table-cell">
      <template #body="{ data }">
        <div class="flex gap-1 flex-wrap">
          <span
            v-for="tag in data.tags || []"
            :key="tag"
            class="px-2 py-0.5 bg-gray-100 text-sm rounded"
          >
            {{ tag }}
          </span>
        </div>
      </template>
    </Column>

    <!-- Actions -->
    <Column header="" style="text-align:center;width:14rem;" class="hidden md:table-cell">
      <template #body="{ data }">
        <ActionButton action="edit" v-tooltip.top="t('home-budget.entry-table.tooltips.edit')" @click="openEditDialog(data)" />
        <ActionButton
          v-if="!viewingChildrenOf && data.childEntries?.length"
          action="view-children"
          v-tooltip.top="t('home-budget.entry-table.tooltips.view-detail')"
          v-badge="data.childEntries.length"
          @click="viewChildEntries(data)"
        />
        <ActionButton
          v-if="!viewingChildrenOf"
          action="add"
          v-tooltip.top="t('home-budget.entry-table.tooltips.add-detail')"
          @click="openAddChildDialog(data)"
        />
        <ActionButton action="recurrence" v-tooltip.top="t('home-budget.entry-table.tooltips.recurrence')" @click="emit('open-recurrence', data)" />
        <ActionButton v-if="!data.childEntries?.length" action="move" v-tooltip.top="t('move-entry.tooltip')" @click="openMoveDialog(data)" />
        <ActionButton action="delete" v-tooltip.top="t('home-budget.entry-table.tooltips.delete')" @click="emit('delete-entry', data)" />
      </template>
    </Column>

  </DataTable>

  <!-- Add/Edit Entry Dialog -->
  <Dialog
    v-model:visible="showEntryDialog"
    modal
    :header="getDialogHeader()"
    :style="{ width: '30rem' }"
    :breakpoints="{ '960px': '75vw', '640px': '95vw' }"
  >
    <div class="flex flex-col gap-4 py-4">
      <!-- Parent Entry Info (shown only for child entries) -->
      <div v-if="isChildEntry" class="p-3 bg-blue-50 border border-blue-200 rounded">
        <div class="text-sm text-blue-800">
          <i class="pi pi-info-circle mr-2"></i>
          {{ t('home-budget.entry-table.detail-item-of', { name: parentEntryName }) }}
        </div>
      </div>

      <!-- Day of Month -->
      <div class="flex flex-col gap-2">
        <label for="dayOfMonth" class="font-semibold">
          {{ t('home-budget.entry-table.day-of-month') }} <span class="text-red-500">*</span>
        </label>
        <input
          id="dayOfMonth"
          type="number"
          inputmode="numeric"
          min="1"
          max="31"
          step="1"
          v-model.number="currentEntry.dayOfMonth"
          class="p-inputtext w-full"
          :class="{ 'p-invalid': !currentEntry.dayOfMonth || currentEntry.dayOfMonth < 1 || currentEntry.dayOfMonth > 31 }"
        />
      </div>

      <!-- Description (with autocomplete from existing entries) -->
      <div class="flex flex-col gap-2">
        <label for="description" class="font-semibold">
          {{ t('home-budget.entry-table.description') }} <span class="text-red-500">*</span>
        </label>
        <AutoComplete
          id="description"
          v-model="currentEntry.name"
          :suggestions="filteredNameSuggestions"
          @complete="searchNames"
          :placeholder="t('home-budget.entry-table.enter-description')"
          class="w-full"
          fluid
          :class="{ 'p-invalid': !currentEntry.name || currentEntry.name.trim() === '' }"
        />
      </div>

      <!-- Amount (plain text input so user can type naturally without decimal cursor issues) -->
      <div class="flex flex-col gap-2">
        <label for="amount" class="font-semibold">
          {{ t('home-budget.entry-table.amount') }} <span class="text-red-500">*</span>
        </label>
        <input
          id="amount"
          type="text"
          inputmode="decimal"
          :value="amountText"
          @input="onAmountInput"
          @blur="commitAmount"
          @focus="selectAllText"
          class="p-inputtext w-full text-right font-mono"
          :class="{ 'p-invalid': currentEntry.amount !== undefined && currentEntry.amount < 0 }"
        />
      </div>

      <!-- Category -->
      <div class="flex flex-col gap-2">
        <label for="category" class="font-semibold">
          {{ t('home-budget.entry-table.category') }} <span class="text-red-500">*</span>
        </label>
        <Dropdown
          id="category"
          :options="filteredCategoriesForChild"
          optionLabel="name"
          optionValue="id"
          optionGroupLabel="label"
          optionGroupChildren="items"
          v-model="currentEntry.categoryId"
          :placeholder="t('home-budget.entry-table.select-category')"
          :showClear="false"
          :class="{ 'p-invalid': !currentEntry.categoryId }"
        >
          <template #optiongroup="{ option }">
            <div class="flex items-center gap-2 px-2 py-1">
              <i
                v-if="option.label === 'Income'"
                class="pi pi-dollar text-green-500"
              />
              <i
                v-else
                class="pi pi-dollar text-red-500"
              />
              <span class="font-semibold">{{ option.label }}</span>
            </div>
          </template>
        </Dropdown>
      </div>

      <!-- Tags -->
      <div class="flex flex-col gap-2">
        <label for="tags" class="font-semibold">{{ t('home-budget.entry-table.tags') }}</label>
        <InputText
          id="tags"
          v-model="tagsText"
          :placeholder="t('home-budget.entry-table.tags-hint')"
          class="w-full"
        />
        <div v-if="tagsText.trim()" class="flex flex-wrap gap-1">
          <span
            v-for="tag in tagsText.split(',').map(s => s.trim()).filter(s => s)"
            :key="tag"
            class="px-2 py-0.5 text-xs rounded-full bg-primary/10 text-primary"
          >{{ tag }}</span>
        </div>
      </div>
    </div>

    <template #footer>
      <Button :label="t('home-budget.entry-table.cancel')" text @click="showEntryDialog = false" />
      <Button
        :label="isEditMode ? t('home-budget.entry-table.update') : t('home-budget.entry-table.save')" 
        @click="saveEntry"
        :disabled="!isFormValid"
      />
    </template>
  </Dialog>

  <!-- Bill Split Dialog -->
  <BillSplitDialog
    v-if="viewingChildrenOf"
    v-model:visible="showSplitDialog"
    :totalAmount="viewingChildrenOf.amount"
    :dayOfMonth="new Date().getDate()"
    :categories="expenseCategories"
    @confirm="onSplitConfirm"
  />

  <!-- Move Entry Dialog -->
  <MoveBudgetEntryDialog
    v-model="moveDialogVisible"
    :entry="moveEntry"
    :sourceLedgerId="moveEntry?.ledgerId || ''"
    :month="(props.month ?? new Date().getMonth()) + 1"
    :year="props.year ?? new Date().getFullYear()"
    @moved="onEntryMoved"
    @error="(e) => console.error('[EntryTable] move error:', e)"
  />
</template>