<template>
  <div class="card max-w-4xl mx-auto p-6 space-y-6">
    <div>
      <h4 class="text-2xl font-semibold">{{ t('home-budget.import.title') }}</h4>
      <p class="text-muted-color mt-1">{{ t('home-budget.import.description') }}</p>
    </div>

    <!-- Budget selector -->
    <div class="flex flex-col gap-2">
      <label class="font-semibold">{{ t('home-budget.import.select-budget') }}</label>
      <Dropdown
        v-model="selectedBudget"
        :options="budgets"
        optionLabel="name"
        :placeholder="t('home-budget.import.select-budget-placeholder')"
        class="max-w-sm"
        @change="onBudgetChanged"
      />
    </div>

    <!-- Month + Year -->
    <div class="flex gap-4 flex-wrap">
      <div class="flex flex-col gap-2">
        <label class="font-semibold">{{ t('home-budget.import.select-month') }}</label>
        <Dropdown
          v-model="selectedMonth"
          :options="monthOptions"
          optionLabel="label"
          optionValue="value"
          style="min-width: 160px"
        />
      </div>
      <div class="flex flex-col gap-2">
        <label class="font-semibold">{{ t('home-budget.import.select-year') }}</label>
        <DatePicker v-model="selectedYear" view="year" dateFormat="yy" showIcon />
      </div>
    </div>

    <!-- File upload area -->
    <div
      class="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors"
      :class="dragging ? 'border-blue-400 bg-blue-50' : 'border-gray-300 hover:border-primary'"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="onDrop"
      @click="fileInputRef?.click()"
    >
      <input type="file" ref="fileInputRef" class="hidden" accept=".csv,.xlsx,.xls" @change="onFileChange" />
      <div class="flex flex-col items-center gap-3">
        <i class="pi pi-file-import text-5xl text-primary"></i>
        <p class="text-lg">{{ t('home-budget.import.drag-drop') }}</p>
        <small class="text-muted-color">{{ t('home-budget.import.file-types') }}</small>
      </div>
    </div>

    <!-- Preview -->
    <div v-if="previewRows.length">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-3">
        <h5 class="text-lg font-semibold">
          {{ t('home-budget.import.preview', { count: previewRows.length }) }}
        </h5>
        <div class="flex items-center gap-3">
          <span v-if="unmatchedCount" class="text-sm text-yellow-600 flex items-center gap-1">
            <i class="pi pi-exclamation-triangle"></i>
            {{ t('home-budget.import.some-unmatched', { count: unmatchedCount }) }}
          </span>
          <Button
            :label="t('home-budget.import.confirm', { count: matchedCount })"
            icon="pi pi-cloud-upload"
            @click="doImport"
            :loading="importing"
            :disabled="!selectedBudget || matchedCount === 0"
          />
        </div>
      </div>

      <DataTable :value="previewRows" size="small" paginator :rows="20" class="text-sm">
        <Column field="dayOfMonth" :header="t('home-budget.import.col-day')" style="width: 65px" />
        <Column field="name" :header="t('home-budget.import.col-name')" />
        <Column :header="t('home-budget.import.col-amount')" style="width: 110px">
          <template #body="{ data }">
            <span :class="data.amount < 0 ? 'text-red-500' : 'text-green-500'">
              {{ data.amount.toFixed(2) }}
            </span>
          </template>
        </Column>
        <Column :header="t('home-budget.import.col-category')">
          <template #body="{ data }">
            <span v-if="data.categoryId" class="text-green-600">{{ data.categoryName }}</span>
            <span v-else class="text-red-400 text-xs italic">
              {{ data.rawCategory || '—' }} ({{ t('home-budget.import.category-not-found') }})
            </span>
          </template>
        </Column>
        <Column :header="t('home-budget.import.col-tags')" style="width: 150px">
          <template #body="{ data }">
            <div class="flex flex-wrap gap-1">
              <span
                v-for="tag in data.tags"
                :key="tag"
                class="px-1.5 py-0.5 text-xs rounded-full bg-primary/10 text-primary"
              >{{ tag }}</span>
            </div>
          </template>
        </Column>
      </DataTable>
    </div>

    <Toast />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import * as XLSX from 'xlsx'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import DatePicker from 'primevue/datepicker'
import Dropdown from 'primevue/dropdown'
import Toast from 'primevue/toast'
import { useToast } from 'primevue/usetoast'
import { Budget, BudgetService, Category } from '@/services/BudgetService'

const { t } = useI18n()
const toast = useToast()

interface PreviewRow {
  dayOfMonth: number
  name: string
  amount: number
  rawCategory: string
  categoryId: string | null
  categoryName: string | null
  tags: string[]
}

const budgets = ref<Budget[]>([])
const selectedBudget = ref<Budget | null>(null)
const categories = ref<Category[]>([])
const selectedYear = ref(new Date())
const selectedMonth = ref(new Date().getMonth() + 1) // 1-indexed for UI display
const dragging = ref(false)
const fileInputRef = ref<HTMLInputElement>()
const previewRows = ref<PreviewRow[]>([])
const importing = ref(false)

const monthOptions = computed(() =>
  [
    t('home-budget.months.january'), t('home-budget.months.february'),
    t('home-budget.months.march'), t('home-budget.months.april'),
    t('home-budget.months.may'), t('home-budget.months.june'),
    t('home-budget.months.july'), t('home-budget.months.august'),
    t('home-budget.months.september'), t('home-budget.months.october'),
    t('home-budget.months.november'), t('home-budget.months.december'),
  ].map((label, i) => ({ label, value: i + 1 }))
)

const matchedCount = computed(() => previewRows.value.filter(r => r.categoryId).length)
const unmatchedCount = computed(() => previewRows.value.filter(r => !r.categoryId).length)

onMounted(async () => {
  try {
    budgets.value = await BudgetService.listBudgets()
  } catch {
    toast.add({ severity: 'error', summary: t('home-budget.import.error-loading'), life: 4000 })
  }
})

async function onBudgetChanged() {
  previewRows.value = []
  if (!selectedBudget.value) return
  try {
    categories.value = await BudgetService.getCategories(selectedBudget.value.id)
  } catch {
    toast.add({ severity: 'error', summary: t('home-budget.import.error-loading-categories'), life: 4000 })
  }
}

function matchCategory(rawName: string): { id: string; name: string } | null {
  if (!rawName?.trim()) return null
  const target = rawName.toLowerCase().trim()
  const exact = categories.value.find(c => c.name.toLowerCase() === target)
  if (exact) return { id: exact.id, name: exact.name }
  const partial = categories.value.find(c =>
    c.name.toLowerCase().includes(target) || target.includes(c.name.toLowerCase())
  )
  return partial ? { id: partial.id, name: partial.name } : null
}

function rowsToPreview(rows: string[][]): PreviewRow[] {
  // Skip header row
  const dataRows = rows.slice(1).filter(r => r.some(cell => cell?.toString().trim()))
  return dataRows.map(cols => {
    const day = parseInt(cols[0] ?? '1', 10) || 1
    const name = (cols[1] ?? '').trim()
    const amount = parseFloat((cols[2] ?? '0').replace(',', '.')) || 0
    // cols[3] = Group (informational), cols[4] = Category, cols[5] = Tags
    const rawCategory = cols[4]?.trim() || cols[3]?.trim() || ''
    const rawTags = cols[5]?.trim() || ''
    const tags = rawTags ? rawTags.split(',').map(t => t.trim()).filter(t => t) : []
    const matched = matchCategory(rawCategory)
    return {
      dayOfMonth: day,
      name,
      amount,
      rawCategory,
      categoryId: matched?.id ?? null,
      categoryName: matched?.name ?? null,
      tags,
    }
  })
}

async function parseFile(file: File): Promise<string[][]> {
  if (file.name.endsWith('.csv')) {
    const text = await file.text()
    return parseCsvText(text)
  }
  // XLSX / XLS
  const buffer = await file.arrayBuffer()
  const wb = XLSX.read(new Uint8Array(buffer), { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  return XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: '' })
}

function parseCsvText(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter(l => l.trim())
  return lines.map(line => {
    const result: string[] = []
    let current = ''
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '"') { inQuotes = !inQuotes; continue }
      if (line[i] === ',' && !inQuotes) { result.push(current); current = ''; continue }
      current += line[i]
    }
    result.push(current)
    return result
  })
}

async function processFile(file: File) {
  if (!selectedBudget.value) {
    toast.add({ severity: 'warn', summary: t('home-budget.import.select-budget-first'), life: 3000 })
    return
  }
  try {
    const rows = await parseFile(file)
    previewRows.value = rowsToPreview(rows)
    if (!previewRows.value.length) {
      toast.add({ severity: 'warn', summary: t('home-budget.import.no-rows'), life: 3000 })
    }
  } catch (err) {
    console.error('[BudgetImport] parse error:', err)
    toast.add({ severity: 'error', summary: t('home-budget.import.parse-error'), life: 4000 })
  }
}

function onFileChange(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (file) processFile(file)
}

function onDrop(e: DragEvent) {
  dragging.value = false
  const file = e.dataTransfer?.files?.[0]
  if (file) processFile(file)
}

async function doImport() {
  if (!selectedBudget.value) return
  const toImport = previewRows.value.filter(r => r.categoryId)
  if (!toImport.length) return

  importing.value = true
  const year = selectedYear.value.getFullYear()
  let ok = 0, fail = 0

  for (const row of toImport) {
    try {
      await BudgetService.createEntry({
        name: row.name,
        amount: row.amount,
        ledgerId: selectedBudget.value.id,
        categoryId: row.categoryId!,
        monthBase12: selectedMonth.value,
        year,
        category: null,
        dayOfMonth: row.dayOfMonth,
        tags: row.tags,
        parentEntryId: null,
      })
      ok++
    } catch {
      fail++
    }
  }

  importing.value = false
  if (ok) toast.add({ severity: 'success', summary: t('home-budget.import.imported', { count: ok }), life: 4000 })
  if (fail) toast.add({ severity: 'warn', summary: t('home-budget.import.import-failed', { count: fail }), life: 5000 })
  if (ok) previewRows.value = []
}
</script>
