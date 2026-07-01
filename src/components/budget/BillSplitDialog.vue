<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Dialog from 'primevue/dialog'
import Dropdown from 'primevue/dropdown'
import Slider from 'primevue/slider'
import InputText from 'primevue/inputtext'
import Button from 'primevue/button'

const { t } = useI18n()

interface Category { id: string; name: string }
interface SplitRow {
  uid: number
  categoryId: string
  description: string
  pct: number
  amtText: string
  amount: number
  showCalc: boolean
  calcInput: string
}

const props = defineProps<{
  visible: boolean
  totalAmount: number
  dayOfMonth: number
  categories: Category[]
}>()

const emit = defineEmits<{
  (e: 'update:visible', v: boolean): void
  (e: 'confirm', entries: { name: string; amount: number; categoryId: string; dayOfMonth: number }[]): void
}>()

const show = computed({
  get: () => props.visible,
  set: v => emit('update:visible', v),
})

const mode = ref<'pct' | 'amt'>('pct')
let nextUid = 1
const rows = ref<SplitRow[]>([])

watch(
  () => props.visible,
  open => {
    if (!open) return
    mode.value = 'pct'
    rows.value = []
    const cats = props.categories.slice(0, 2)
    cats.forEach(c => pushRow(c.id))
    if (rows.value.length > 0) rows.value[0].pct = 70
    if (rows.value.length > 1) rows.value[1].pct = 30
  },
)

function pushRow(catId: string) {
  const cat = props.categories.find(c => c.id === catId)
  rows.value.push({
    uid: nextUid++,
    categoryId: catId,
    description: cat?.name ?? '',
    pct: 0,
    amtText: '0.00',
    amount: 0,
    showCalc: false,
    calcInput: '',
  })
}

function addRow() {
  const used = new Set(rows.value.map(r => r.categoryId))
  const next = props.categories.find(c => !used.has(c.id)) ?? props.categories[0]
  if (!next) return
  pushRow(next.id)
}

function removeRow(i: number) {
  rows.value.splice(i, 1)
}

function syncDescription(row: SplitRow) {
  if (!row.description) {
    const cat = props.categories.find(c => c.id === row.categoryId)
    row.description = cat?.name ?? ''
  }
}

/* ── Percentage mode ────────────────────────────────── */
const totalPct = computed(() => rows.value.reduce((s, r) => s + (r.pct || 0), 0))
const pctValid = computed(() => Math.round(totalPct.value) === 100)

function evenSplit() {
  if (!rows.value.length) return
  const share = Math.floor(100 / rows.value.length)
  const rem = 100 - share * rows.value.length
  rows.value.forEach((r, i) => {
    r.pct = share + (i === 0 ? rem : 0)
  })
}

/* ── Amount mode ────────────────────────────────────── */
const totalAmt = computed(() => rows.value.reduce((s, r) => s + r.amount, 0))
const remaining = computed(() => props.totalAmount - totalAmt.value)

function parseAmtRow(row: SplitRow) {
  const raw = row.amtText.replace(/[^\d.,]/g, '').replace(',', '.')
  const n = parseFloat(raw)
  row.amount = isNaN(n) ? 0 : Math.abs(n)
  row.amtText = row.amount.toFixed(2)
}

function calcSum(input: string): number {
  return input
    .trim()
    .split(/[\s\n]+/)
    .reduce((s, p) => {
      const v = parseFloat(p.replace(',', '.'))
      return s + (isNaN(v) ? 0 : v)
    }, 0)
}

function applyCalc(row: SplitRow) {
  row.amount = Math.round(calcSum(row.calcInput) * 100) / 100
  row.amtText = row.amount.toFixed(2)
}

/* ── Confirm ─────────────────────────────────────────── */
const canConfirm = computed(() => {
  if (!rows.value.length) return false
  if (mode.value === 'pct') return pctValid.value && rows.value.every(r => r.categoryId)
  return rows.value.some(r => r.amount > 0 && r.categoryId)
})

function confirm() {
  const entries = rows.value
    .filter(r => r.categoryId && (mode.value === 'pct' ? r.pct > 0 : r.amount > 0))
    .map(r => ({
      name: r.description || (props.categories.find(c => c.id === r.categoryId)?.name ?? ''),
      amount:
        mode.value === 'pct'
          ? Math.round((props.totalAmount * r.pct) / 100 * 100) / 100
          : r.amount,
      categoryId: r.categoryId,
      dayOfMonth: props.dayOfMonth,
    }))
  emit('confirm', entries)
  show.value = false
}

const fmtBRL = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
</script>

<template>
  <Dialog
    v-model:visible="show"
    modal
    :header="t('home-budget.split.title')"
    :style="{ width: '640px' }"
    :breakpoints="{ '960px': '90vw', '640px': '98vw' }"
  >
    <div class="py-2 flex flex-col gap-4">

      <!-- Bill total badge -->
      <div class="flex items-center gap-3 px-4 py-3 rounded-xl"
           :style="{ background: 'var(--surface-hover)' }">
        <i class="pi pi-receipt text-primary text-lg"></i>
        <span class="text-sm text-muted-color">{{ t('home-budget.split.bill-total') }}:</span>
        <span class="font-bold text-xl">{{ fmtBRL(totalAmount) }}</span>
      </div>

      <!-- Mode toggle -->
      <div class="flex gap-2">
        <button
          class="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          :class="mode === 'pct' ? 'bg-primary text-white' : 'bg-surface-hover text-color'"
          @click="mode = 'pct'"
        >
          <i class="pi pi-percentage text-xs"></i>
          {{ t('home-budget.split.by-percent') }}
        </button>
        <button
          class="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          :class="mode === 'amt' ? 'bg-primary text-white' : 'bg-surface-hover text-color'"
          @click="mode = 'amt'"
        >
          <i class="pi pi-dollar text-xs"></i>
          {{ t('home-budget.split.by-amount') }}
        </button>
      </div>

      <!-- ── Percentage mode ───────────────────────────────── -->
      <div v-if="mode === 'pct'" class="flex flex-col gap-3">
        <div v-for="(row, i) in rows" :key="row.uid"
             class="rounded-xl p-3 flex flex-col gap-2"
             :style="{ border: '1px solid var(--surface-border)' }">

          <!-- Category + description -->
          <div class="flex items-center gap-2">
            <Dropdown
              v-model="row.categoryId"
              :options="categories"
              optionLabel="name"
              optionValue="id"
              class="flex-1"
              @change="syncDescription(row)"
            />
            <InputText
              v-model="row.description"
              :placeholder="t('home-budget.split.description')"
              class="flex-1 text-sm"
            />
            <button class="text-muted-color hover:text-red-500" @click="removeRow(i)">
              <i class="pi pi-times"></i>
            </button>
          </div>

          <!-- Slider + percent + preview -->
          <div class="flex items-center gap-3">
            <Slider v-model="row.pct" :min="0" :max="100" class="flex-1" />
            <span class="w-12 text-right font-mono font-bold text-sm">{{ row.pct }}%</span>
            <span class="w-28 text-right text-sm text-muted-color">
              = {{ fmtBRL(totalAmount * row.pct / 100) }}
            </span>
          </div>
        </div>

        <!-- Footer row -->
        <div class="flex items-center justify-between pt-2"
             :style="{ borderTop: '1px solid var(--surface-border)' }">
          <button class="text-primary text-sm flex items-center gap-1" @click="addRow">
            <i class="pi pi-plus text-xs"></i> {{ t('home-budget.split.add-category') }}
          </button>
          <div class="flex items-center gap-3">
            <button class="text-xs text-muted-color underline" @click="evenSplit">
              {{ t('home-budget.split.even-split') }}
            </button>
            <span class="font-semibold" :class="pctValid ? 'text-green-600' : 'text-orange-500'">
              {{ t('home-budget.split.total') }}: {{ totalPct }}%
            </span>
          </div>
        </div>
        <p v-if="!pctValid && rows.length" class="text-xs text-orange-500 text-right -mt-2">
          {{ t('home-budget.split.must-total-100') }}
        </p>
      </div>

      <!-- ── Amount mode ──────────────────────────────────── -->
      <div v-if="mode === 'amt'" class="flex flex-col gap-3">
        <div v-for="(row, i) in rows" :key="row.uid"
             class="rounded-xl p-3 flex flex-col gap-2"
             :style="{ border: '1px solid var(--surface-border)' }">

          <!-- Category + description + amount -->
          <div class="flex items-center gap-2">
            <Dropdown
              v-model="row.categoryId"
              :options="categories"
              optionLabel="name"
              optionValue="id"
              class="flex-1"
              @change="syncDescription(row)"
            />
            <InputText
              v-model="row.description"
              :placeholder="t('home-budget.split.description')"
              class="flex-1 text-sm"
            />
            <InputText
              v-model="row.amtText"
              @blur="parseAmtRow(row)"
              inputmode="decimal"
              class="w-32 text-right font-mono shrink-0"
            />
            <button
              class="shrink-0 transition-colors"
              :class="row.showCalc ? 'text-primary' : 'text-muted-color hover:text-primary'"
              @click="row.showCalc = !row.showCalc"
              v-tooltip.top="t('home-budget.split.calculator')"
            >
              <i class="pi pi-calculator"></i>
            </button>
            <button class="text-muted-color hover:text-red-500 shrink-0" @click="removeRow(i)">
              <i class="pi pi-times"></i>
            </button>
          </div>

          <!-- Mini calculator -->
          <div v-if="row.showCalc" class="rounded-lg p-3 text-sm"
               :style="{ background: 'var(--surface-hover)' }">
            <p class="text-xs text-muted-color mb-1">{{ t('home-budget.split.calc-hint') }}</p>
            <textarea
              v-model="row.calcInput"
              rows="3"
              :placeholder="t('home-budget.split.calc-placeholder')"
              class="w-full rounded border p-2 text-sm font-mono resize-none"
              :style="{ borderColor: 'var(--surface-border)', background: 'var(--surface-card)', color: 'var(--text-color)' }"
            />
            <div class="flex items-center justify-between mt-1">
              <span class="text-xs text-muted-color">
                {{ t('home-budget.split.calc-sum') }}:
                <strong>{{ fmtBRL(calcSum(row.calcInput)) }}</strong>
              </span>
              <button class="text-xs text-primary font-semibold" @click="applyCalc(row)">
                {{ t('home-budget.split.calc-apply') }} →
              </button>
            </div>
          </div>
        </div>

        <!-- Footer row -->
        <div class="flex items-center justify-between pt-2"
             :style="{ borderTop: '1px solid var(--surface-border)' }">
          <button class="text-primary text-sm flex items-center gap-1" @click="addRow">
            <i class="pi pi-plus text-xs"></i> {{ t('home-budget.split.add-category') }}
          </button>
          <div class="text-sm text-right">
            <span class="text-muted-color">{{ t('home-budget.split.total') }}: {{ fmtBRL(totalAmt) }}</span>
            <span class="ml-3 font-semibold"
                  :class="Math.abs(remaining) < 0.01 ? 'text-green-600' : 'text-orange-500'">
              {{ t('home-budget.split.remaining') }}: {{ fmtBRL(remaining) }}
            </span>
          </div>
        </div>
      </div>

    </div>

    <template #footer>
      <Button :label="t('home-budget.split.cancel')" text @click="show = false" />
      <Button
        :label="t('home-budget.split.confirm', { count: rows.filter(r => mode === 'pct' ? r.pct > 0 : r.amount > 0).length })"
        :disabled="!canConfirm"
        @click="confirm"
      />
    </template>
  </Dialog>
</template>
