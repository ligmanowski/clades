<!-- FixedIncomeTable.vue (TESOURO groups + safe actions) -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import Dropdown from 'primevue/dropdown'
import Calendar from 'primevue/calendar'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Tag from 'primevue/tag'
import Toast from 'primevue/toast'
import Panel from 'primevue/panel'
import { useToast } from 'primevue/usetoast'
import { FixedIncomeService } from '@/services/FixedIncomeService'
import { useDateFormat } from '@/composables/useDateFormat'
import { useBudgetIntegration } from '@/composables/useBudgetIntegration'
import ActionButton from '@/components/button/ActionButton.vue'
import MoveAssetDialog from '@/components/dialog/MoveAssetDialog.vue'

const { t } = useI18n()
const { formatDate, calendarDateFormat } = useDateFormat()
const { recordAssetPurchase } = useBudgetIntegration()

type FixedIncomeRow = {
  id?: string
  portfolioId?: string
  bondType: string
  bondCode: string
  issuer: string
  index: string
  quantity: number
  totalInvested: number
  currentValue: number
  interestRate: number
  purchaseDate: string
  maturityDate: string
  purchasePrice?: number
  nominalValue?: number
  alias?: string
  marketUnitPrice?: number | null
  marketValue?: number | null
  // Tax-related fields
  taxWithheld?: number
  taxRate?: number
  netValue?: number
  estimatedTax?: number
}
type DisplayRow = Required<FixedIncomeRow> & {
  _isGroup?: boolean
  _marketValue?: number | null
  _weightedRate?: number | null  // weighted average rate for grouped Tesouro rows
  _plPercent?: number | null     // computed P/L % for sorting
  _netValue?: number | null      // grouped net value
} // internal flag for grouped rows

const props = defineProps<{
  portfolioId: string
  data?: FixedIncomeRow[] | null | undefined
}>()
const emit  = defineEmits<{ (e: 'refresh'): void }>()
const toast = useToast()
const search = ref('')

/* -------- Matured assets state -------- */
const maturedAssets = ref<Required<FixedIncomeRow>[]>([])
const maturedLoading = ref(false)
const maturedExpanded = ref(false)

async function loadMaturedAssets() {
  if (!props.portfolioId || !/^[0-9a-fA-F-]{36}$/.test(props.portfolioId)) return
  maturedLoading.value = true
  try {
    const list = await FixedIncomeService.listMatured(props.portfolioId)
    maturedAssets.value = list.map(r => ({
      ...r,
      id: String(r.id ?? ''),
      portfolioId: props.portfolioId,
      purchasePrice: Number(r.purchasePrice ?? 0),
      nominalValue: Number(r.nominalValue ?? 0),
      alias: r.alias ?? '',
    })) as Required<FixedIncomeRow>[]
  } catch (e: any) {
    console.error('Failed to load matured assets:', e)
    maturedAssets.value = []
  } finally {
    maturedLoading.value = false
  }
}

// Load matured assets when portfolioId changes or when expanded
watch(() => props.portfolioId, () => {
  if (maturedExpanded.value) loadMaturedAssets()
}, { immediate: true })

watch(maturedExpanded, (expanded) => {
  if (expanded && maturedAssets.value.length === 0) loadMaturedAssets()
})

/* -------- normalize incoming rows -------- */
const rawRows = computed<Required<FixedIncomeRow>[]>(() => {
  const list = Array.isArray(props.data) ? props.data : []
  return list.map(r => ({
    ...r,
    id: String(r.id ?? ''),
    portfolioId: props.portfolioId,
    purchasePrice: Number(r.purchasePrice ?? 0),
    nominalValue: Number(r.nominalValue ?? 0),
    alias: r.alias ?? '',
    // Tax fields with defaults
    taxWithheld: Number(r.taxWithheld ?? 0),
    taxRate: Number(r.taxRate ?? 0),
    netValue: Number(r.netValue ?? r.currentValue ?? 0),
    estimatedTax: Number(r.estimatedTax ?? 0),
  })) as Required<FixedIncomeRow>[]
})

/* -------- sort state (shared between mobile and desktop) -------- */
const sortField = ref<string>('currentValue')
const sortOrder = ref<number>(-1)

function onSort(event: any) {
  sortField.value = event.sortField
  sortOrder.value = event.sortOrder
}

/* -------- helpers -------- */
function formatMoney(v: unknown) {
  const n = Number(v); return Number.isFinite(n) ? n.toFixed(2) : '0.00'
}
function formatNumber(v: unknown) {
  const n = Number(v); return Number.isFinite(n) ? String(n) : '0'
}
// formatDate is now provided by useDateFormat composable
function getIndexSeverity(idx: string | null | undefined) {
  const key = String(idx || '').toUpperCase()
  if (key === 'CDI' || key === 'SELIC') return 'info'
  if (key === 'IPCA') return 'success'
  if (key === 'PRE' || key === 'PREFIXADO') return 'warning'
  return 'secondary'
}
function getBondTypeSeverity(bondType: string | null | undefined) {
  const key = String(bondType || '').toUpperCase()
  // Tax-exempt bonds (green) - LCI, LCA, CRA, CRI
  if (key.includes('LCI') || key.includes('LCA') || key.includes('CRA') || key.includes('CRI')) return 'success'
  // Tesouro Direto (blue)
  if (key.includes('TESOURO')) return 'info'
  // CDB, Debêntures, etc. (warning/orange)
  if (key.includes('CDB') || key.includes('DEBENTURE') || key.includes('DEBÊNTURE')) return 'warning'
  return 'secondary'
}
function calcPLPercent(invested: number, current: number): number | null {
  if (!invested || invested <= 0) return null
  return ((current - invested) / invested) * 100
}
function formatPL(invested: number, current: number): string {
  const pct = calcPLPercent(invested, current)
  if (pct == null) return '-'
  const sign = pct >= 0 ? '+' : ''
  return `${sign}${pct.toFixed(2)}%`
}
function getPLClass(invested: number, current: number): string {
  const pct = calcPLPercent(invested, current)
  if (pct == null) return 'text-gray-400'
  return pct >= 0 ? 'text-green-600 font-medium' : 'text-red-600 font-medium'
}
function isTesouro(r: FixedIncomeRow) {
  return (`${r.bondType ?? ''} ${r.bondCode ?? ''}`.toLowerCase()).includes('tesouro')
}
function parseDateSafe(v: unknown): Date | null {
  if (!v) return null
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v
  const s = String(v)
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00` : s)
  return isNaN(d.getTime()) ? null : d
}

/* -------- group TESOURO rows by bondCode -------- */
function buildGroupedRows(src: Required<FixedIncomeRow>[]): DisplayRow[] {
  // Track weighted rate accumulators: sum(rate * quantity) and sum(quantity)
  type RateAccum = { rateQtySum: number; qtySum: number }
  const groups = new Map<string, DisplayRow & { _childIds: string[]; _rateAccum: RateAccum }>()
  const out: DisplayRow[] = []

  for (const r of src) {
    if (isTesouro(r)) {
      const key = (r.bondCode || '').trim().toUpperCase()
      if (!key) { out.push(r as DisplayRow); continue }

      const qty = Number(r.quantity || 0)
      const rate = Number(r.interestRate || 0)

      const existing = groups.get(key)
      if (!existing) {
        const seeded: DisplayRow & { _childIds: string[]; _rateAccum: RateAccum } = {
          ...r,
          id: `group:${key}`,                 // synthetic id for aggregate row
          quantity: qty,
          totalInvested: Number(r.totalInvested || 0),
          currentValue: Number(r.currentValue || 0),
          // keep interestRate/index/issuer/bondType/bondCode from first row
          _isGroup: true,
          _childIds: [String(r.id)],
          // Calculate market value for group (sum of all market values)
          _marketValue: r.marketValue ?? null,
          // Track weighted rate: sum(rate * quantity) / sum(quantity)
          _rateAccum: { rateQtySum: rate * qty, qtySum: qty },
          _weightedRate: rate, // initial single row rate
          // Sum net values for grouped rows
          _netValue: Number(r.netValue || r.currentValue || 0),
        }
        groups.set(key, seeded)
      } else {
        existing.quantity += qty
        existing.totalInvested += Number(r.totalInvested || 0)
        existing.currentValue += Number(r.currentValue || 0)
        existing._childIds.push(String(r.id))

        // Sum market values for grouped rows
        if (r.marketValue != null) {
          existing._marketValue = (existing._marketValue ?? 0) + r.marketValue
        }

        // Sum net values for grouped rows
        existing._netValue = (existing._netValue ?? 0) + Number(r.netValue || r.currentValue || 0)

        // Accumulate for weighted average rate
        existing._rateAccum.rateQtySum += rate * qty
        existing._rateAccum.qtySum += qty

        // earliest purchase date for display
        const dOld = parseDateSafe(existing.purchaseDate)
        const dNew = parseDateSafe(r.purchaseDate)
        if (dOld && dNew && dNew < dOld) existing.purchaseDate = dNew.toISOString().slice(0, 10)
      }
    } else {
      out.push(r as DisplayRow)
    }
  }

  // Calculate weighted average rate for each group
  groups.forEach((g) => {
    if (g._rateAccum.qtySum > 0) {
      g._weightedRate = g._rateAccum.rateQtySum / g._rateAccum.qtySum
    }
    // Clean up temporary accumulator (optional)
    delete (g as any)._rateAccum
    out.push(g as DisplayRow)
  })
  return out
}

/* -------- table rows (grouped + search) -------- */
const tableRows = computed<DisplayRow[]>(() => {
  const aggregated = buildGroupedRows(rawRows.value)
  // Add computed _plPercent for sorting
  const withPL = aggregated.map(r => ({
    ...r,
    _plPercent: calcPLPercent(r.totalInvested, r.currentValue)
  }))
  const q = search.value.trim().toLowerCase()
  if (!q) return withPL
  return withPL.filter(r =>
    `${r.bondCode} ${r.issuer} ${r.index} ${r.alias || ''}`.toLowerCase().includes(q)
  )
})

/** Sorted rows for mobile - applies same sorting as desktop DataTable */
const sortedRows = computed(() => {
  const rows = [...tableRows.value]
  const field = sortField.value
  const order = sortOrder.value

  rows.sort((a: any, b: any) => {
    let valA = a[field]
    let valB = b[field]

    // Handle null/undefined
    if (valA == null) valA = 0
    if (valB == null) valB = 0

    // Handle string comparison
    if (typeof valA === 'string') valA = valA.toLowerCase()
    if (typeof valB === 'string') valB = valB.toLowerCase()

    let result = 0
    if (valA < valB) result = -1
    else if (valA > valB) result = 1

    return result * order
  })

  return rows
})

/* =========================================================================
   EDIT existing row
   ========================================================================= */
type EditForm = {
  id: string
  bondCode: string
  bondType: string
  issuer: string
  index: string
  quantity: number
  totalInvested: number
  currentValue: number
  purchasePrice: number
  nominalValue: number
  interestRate: number
  purchaseDate: Date | null
  maturityDate: Date | null
  alias: string
  isGroupEdit?: boolean  // flag to indicate grouped Tesouro edit (limited fields)
  groupChildIds?: string[]  // child IDs for batch update
}

// Fixed income index options for dropdown
const indexOptions = [
  { label: 'CDI', value: 'CDI' },
  { label: 'SELIC', value: 'SELIC' },
  { label: 'PREFIXADO', value: 'PREFIXADO' },
  { label: 'IPCA', value: 'IPCA' }
]

// Bond type options (for tax purposes: LCI/LCA/CRA/CRI are tax-exempt, others are 17.5%)
const bondTypeOptions = [
  { label: 'CDB', value: 'CDB', taxExempt: false },
  { label: 'LCI', value: 'LCI', taxExempt: true },
  { label: 'LCA', value: 'LCA', taxExempt: true },
  { label: 'CRA', value: 'CRA', taxExempt: true },
  { label: 'CRI', value: 'CRI', taxExempt: true },
  { label: 'Debênture', value: 'Debênture', taxExempt: false },
  { label: 'Debênture Incentivada', value: 'Debênture Incentivada', taxExempt: true },
  { label: 'Tesouro Direto', value: 'Tesouro Direto', taxExempt: false },
  { label: 'Tesouro IPCA+', value: 'Tesouro IPCA+', taxExempt: false },
  { label: 'Tesouro Prefixado', value: 'Tesouro Prefixado', taxExempt: false },
  { label: 'Tesouro Selic', value: 'Tesouro Selic', taxExempt: false },
]

// Check if bond type is tax-exempt
function isTaxExemptBondType(bondType: string): boolean {
  const upper = String(bondType || '').toUpperCase()
  return upper.includes('LCI') || upper.includes('LCA') ||
         upper.includes('CRA') || upper.includes('CRI') ||
         upper.includes('INCENTIVADA')
}
const showEdit = ref(false)
const editForm = ref<EditForm | null>(null)

function onEditClick(r: DisplayRow) {
  // For grouped Tesouro rows, allow editing alias and maturity date only
  const isGroupEdit = !!r._isGroup
  const groupChildIds = isGroupEdit ? (r as any)._childIds as string[] : undefined

  editForm.value = {
    id: String(r.id || ''),
    bondCode: r.bondCode,
    bondType: r.bondType,
    issuer: r.issuer,
    index: r.index || 'CDI',
    quantity: Number(r.quantity ?? 0),
    totalInvested: Number(r.totalInvested ?? 0),
    currentValue: Number(r.currentValue ?? 0),
    purchasePrice: Number(r.purchasePrice ?? 0),
    nominalValue: Number(r.nominalValue ?? 0),
    interestRate: Number(r.interestRate ?? 0),
    purchaseDate: parseDateSafe(r.purchaseDate),
    maturityDate: parseDateSafe(r.maturityDate),
    alias: r.alias || '',
    isGroupEdit,
    groupChildIds,
  }
  showEdit.value = true
}

async function saveEdit() {
  if (!editForm.value) return
  const f = editForm.value
  const portfolioId = (props.portfolioId || '').trim()
  const GUID = /^[0-9a-fA-F-]{36}$/

  if (!GUID.test(portfolioId)) {
    toast.add({ severity: 'error', summary: 'Save failed', detail: 'Missing/invalid portfolioId for update.', life: 3500 })
    return
  }

  try {
    // Handle grouped Tesouro edit - update all child rows with alias and maturity date
    if (f.isGroupEdit && f.groupChildIds?.length) {
      for (const childId of f.groupChildIds) {
        if (!GUID.test(childId)) continue
        const childRow = rawRows.value.find(x => x.id === childId)
        if (!childRow) continue

        await FixedIncomeService.update(childId, portfolioId, {
          bondType: childRow.bondType,
          bondCode: childRow.bondCode,
          issuer: childRow.issuer,
          purchasePrice: childRow.purchasePrice,
          nominalValue: childRow.nominalValue,
          quantity: childRow.quantity,
          totalInvested: childRow.totalInvested,
          currentValue: childRow.currentValue,
          interestRate: childRow.interestRate,
          purchaseDate: parseDateSafe(childRow.purchaseDate)!,
          maturityDate: f.maturityDate,       // Apply new maturity date to all (nullable)
          index: f.index,                     // Apply new index to all
          alias: f.alias || undefined,        // Apply new alias to all
        })
      }
    } else {
      // Regular single-row edit
      const id = (f.id || '').trim()
      if (!GUID.test(id)) {
        toast.add({ severity: 'error', summary: 'Save failed', detail: 'Missing/invalid id for update.', life: 3500 })
        return
      }

      await FixedIncomeService.update(id, portfolioId, {
        bondType: f.bondType,
        bondCode: f.bondCode,
        issuer: f.issuer,
        purchasePrice: f.purchasePrice,
        nominalValue: f.nominalValue,
        quantity: f.quantity,
        totalInvested: f.totalInvested,
        currentValue: f.currentValue,
        interestRate: f.interestRate,
        purchaseDate: f.purchaseDate!,      // Date -> ISO by service
        maturityDate: f.maturityDate,       // Now nullable - can be null
        index: f.index,                     // Use the edited index value
        alias: f.alias || undefined,
      })

      const idx = (props.data ?? []).findIndex(x => String(x?.id ?? '') === f.id)
      if (idx >= 0 && Array.isArray(props.data)) {
        const row = props.data[idx]!
        row.interestRate = f.interestRate
        row.purchaseDate = f.purchaseDate ? f.purchaseDate.toISOString().slice(0, 10) : ''
        row.maturityDate = f.maturityDate ? f.maturityDate.toISOString().slice(0, 10) : ''
        row.alias = f.alias || ''
        row.index = f.index
      }
    }

    toast.add({ severity: 'success', summary: 'Saved', detail: f.bondCode, life: 1500 })
    showEdit.value = false
    editForm.value = null
    emit('refresh')
  } catch (err: any) {
    const detail = err?.response?.data?.detail || err?.response?.data?.message || err?.message || 'Unknown error'
    toast.add({ severity: 'error', summary: 'Save failed', detail, life: 4000 })
  }
}

/* -------- Delete (blocked for grouped rows) -------- */
async function onDeleteClick(r: DisplayRow) {
  if (r._isGroup) {
    toast.add({ severity: 'info', summary: 'Group row', detail: 'Delete is disabled for grouped Tesouro rows.', life: 2200 })
    return
  }

  const id = String(r?.id || '').trim()
  const GUID = /^[0-9a-fA-F-]{36}$/
  if (!GUID.test(id)) {
    toast.add({ severity: 'warn', summary: 'Delete unavailable', detail: 'Row is missing a valid Id.', life: 2200 })
    return
  }
  if (!window.confirm(`Delete fixed income "${r.bondCode}"?`)) return

  try {
    await FixedIncomeService.remove(id)
    toast.add({ severity: 'success', summary: 'Deleted', detail: r.bondCode, life: 1500 })
    emit('refresh')
  } catch (e: any) {
    const detail = e?.response?.data?.message || e?.response?.data?.detail || e?.message || 'Delete failed'
    toast.add({ severity: 'error', summary: 'Delete failed', detail, life: 3500 })
  }
}

/* =========================================================================
   ADD new row (unchanged)
   ========================================================================= */
type AddForm = {
  bondCode: string
  bondType: string
  issuer: string
  index: string
  quantity: number
  purchasePrice: number
  nominalValue: number
  interestRate: number
  purchaseDate: Date | null
  maturityDate: Date | null
  alias: string
}
const addVisible = ref(false)
const addSaving  = ref(false)
const triedAdd   = ref(false)
const addErrors  = ref<Record<string,string>>({})

const addForm = ref<AddForm>({
  bondCode: '',
  bondType: '',
  issuer: '',
  index: '',
  quantity: 1,
  purchasePrice: 0,
  nominalValue: 0,
  interestRate: 0,
  purchaseDate: new Date(),
  maturityDate: null,
  alias: '',
})

function computeAddErrors(f = addForm.value) {
  const e: Record<string,string> = {}
  if (!(props.portfolioId && /^[0-9a-fA-F-]{36}$/.test(props.portfolioId))) e.portfolioId = 'Invalid portfolio.'
  if (!f.bondCode.trim()) e.bondCode = 'Bond code is required.'
  if (!f.bondType.trim()) e.bondType = 'Bond type is required.'
  if (!f.issuer.trim()) e.issuer = 'Issuer is required.'
  if (!f.index.trim()) e.index = 'Index is required.'
  if (!(f.purchaseDate instanceof Date) || isNaN(f.purchaseDate.getTime())) e.purchaseDate = 'Purchase date is required.'
  if (!(f.maturityDate instanceof Date) || isNaN(f.maturityDate.getTime())) e.maturityDate = 'Maturity date is required.'
  if (!(Number(f.quantity) > 0)) e.quantity = 'Quantity must be > 0.'
  return e
}
watch(addForm, () => { addErrors.value = computeAddErrors() }, { deep: true })

function openAdd() {
  triedAdd.value = false
  addErrors.value = {}
  addForm.value = {
    bondCode: '',
    bondType: '',
    issuer: '',
    index: '',
    quantity: 1,
    purchasePrice: 0,
    nominalValue: 0,
    interestRate: 0,
    purchaseDate: new Date(),
    maturityDate: null,
    alias: '',
  }
  addVisible.value = true
}

async function submitAdd() {
  triedAdd.value = true
  addErrors.value = computeAddErrors()
  if (Object.keys(addErrors.value).length) {
    toast.add({ severity: 'warn', summary: 'Please fix the highlighted fields', life: 2200 })
    return
  }
  try {
    addSaving.value = true
    await FixedIncomeService.add(props.portfolioId, {
      bondCode: addForm.value.bondCode.trim(),
      bondType: addForm.value.bondType.trim(),
      issuer: addForm.value.issuer.trim(),
      index: addForm.value.index.trim(),
      quantity: Number(addForm.value.quantity || 0),
      purchasePrice: Number(addForm.value.purchasePrice || 0),
      nominalValue: Number(addForm.value.nominalValue || 0),
      interestRate: Number(addForm.value.interestRate || 0),
      purchaseDate: addForm.value.purchaseDate!,
      maturityDate: addForm.value.maturityDate!,
      totalInvested: Number(addForm.value.quantity || 0) * Number(addForm.value.purchasePrice || 0),
      currentValue:  Number(addForm.value.quantity || 0) * Number(addForm.value.purchasePrice || 0),
      alias: addForm.value.alias.trim() || undefined,
    })
    toast.add({ severity: 'success', summary: 'Entry added', life: 1600 })
    // Fire-and-forget: sync to budget as Saving / Asset Building
    recordAssetPurchase({
      amountBrl: Number(addForm.value.quantity || 0) * Number(addForm.value.purchasePrice || 0),
      date: addForm.value.purchaseDate!,
      description: addForm.value.bondCode.trim(),
    })
    addVisible.value = false
    emit('refresh')
  } catch (e:any) {
    const detail = e?.response?.data?.detail || e?.message || 'Add failed'
    toast.add({ severity: 'error', summary: 'Add failed', detail, life: 3000 })
  } finally {
    addSaving.value = false
  }
}

/* =========================================================================
   MOVE asset to another portfolio
   ========================================================================= */
const moveDialogVisible = ref(false)
const moveAssetTicker = ref('')
const moveAssetName = ref('')

function openMoveDialog(r: DisplayRow) {
  // Use bondCode as the identifier for moving fixed income
  moveAssetTicker.value = r.bondCode
  moveAssetName.value = `${r.bondCode} - ${r.issuer}`
  moveDialogVisible.value = true
}

function onAssetMoved(result: { ticker: string; targetPortfolioName: string }) {
  toast.add({
    severity: 'success',
    summary: t('move-asset.success'),
    detail: `${result.ticker} → ${result.targetPortfolioName}`,
    life: 3000
  })
  emit('refresh')
}

function onMoveError(error: string) {
  toast.add({ severity: 'error', summary: 'Error', detail: error, life: 4000 })
}

/* =========================================================================
   MATURED ASSETS section - Edit and Delete handlers
   ========================================================================= */
const editingMatured = ref(false)

function onEditMaturedClick(r: Required<FixedIncomeRow>) {
  editingMatured.value = true
  editForm.value = {
    id: String(r.id || ''),
    bondCode: r.bondCode,
    bondType: r.bondType,
    issuer: r.issuer,
    index: r.index || 'CDI',
    quantity: Number(r.quantity ?? 0),
    totalInvested: Number(r.totalInvested ?? 0),
    currentValue: Number(r.currentValue ?? 0),
    purchasePrice: Number(r.purchasePrice ?? 0),
    nominalValue: Number(r.nominalValue ?? 0),
    interestRate: Number(r.interestRate ?? 0),
    purchaseDate: parseDateSafe(r.purchaseDate),
    maturityDate: parseDateSafe(r.maturityDate),
    alias: r.alias || '',
  }
  showEdit.value = true
}

async function saveMaturedEdit() {
  if (!editForm.value) return
  const f = editForm.value
  const id = (f.id || '').trim()
  const portfolioId = (props.portfolioId || '').trim()
  const GUID = /^[0-9a-fA-F-]{36}$/

  if (!GUID.test(id) || !GUID.test(portfolioId)) {
    const which = !GUID.test(id) ? 'id' : 'portfolioId'
    toast.add({ severity: 'error', summary: 'Save failed', detail: `Missing/invalid ${which} for update.`, life: 3500 })
    return
  }

  try {
    await FixedIncomeService.update(id, portfolioId, {
      bondType: f.bondType,
      bondCode: f.bondCode,
      issuer: f.issuer,
      purchasePrice: f.purchasePrice,
      nominalValue: f.nominalValue,
      quantity: f.quantity,
      totalInvested: f.totalInvested,
      currentValue: f.currentValue,
      interestRate: f.interestRate,
      purchaseDate: f.purchaseDate!,
      maturityDate: f.maturityDate,
      index: f.index,
      alias: f.alias || undefined,
    })

    toast.add({ severity: 'success', summary: 'Saved', detail: f.bondCode, life: 1500 })
    showEdit.value = false
    editForm.value = null
    editingMatured.value = false

    // Refresh both active and matured lists (in case maturity date changed to future)
    await loadMaturedAssets()
    emit('refresh')
  } catch (err: any) {
    const detail = err?.response?.data?.detail || err?.response?.data?.message || err?.message || 'Unknown error'
    toast.add({ severity: 'error', summary: 'Save failed', detail, life: 4000 })
  }
}

async function onDeleteMaturedClick(r: Required<FixedIncomeRow>) {
  const id = String(r?.id || '').trim()
  const GUID = /^[0-9a-fA-F-]{36}$/
  if (!GUID.test(id)) {
    toast.add({ severity: 'warn', summary: 'Delete unavailable', detail: 'Row is missing a valid Id.', life: 2200 })
    return
  }
  if (!window.confirm(t('fixed-income-table.matured-delete-confirm', { bondCode: r.bondCode }))) return

  try {
    await FixedIncomeService.remove(id)
    toast.add({ severity: 'success', summary: 'Deleted', detail: r.bondCode, life: 1500 })
    await loadMaturedAssets()
  } catch (e: any) {
    const detail = e?.response?.data?.message || e?.response?.data?.detail || e?.message || 'Delete failed'
    toast.add({ severity: 'error', summary: 'Delete failed', detail, life: 3500 })
  }
}

// Handle dialog close to reset matured editing state
watch(showEdit, (visible) => {
  if (!visible) {
    editingMatured.value = false
  }
})
</script>

<template>
  <div class="card">
    <!-- MOBILE: Stacked cards (below md) -->
    <div class="md:hidden">
      <!-- Mobile search + Add -->
      <div class="flex gap-2 mb-3">
        <InputText :placeholder="t('stock-table.search')" v-model="search" class="flex-1" />
        <ActionButton action="add-header" @click="openAdd" v-tooltip="t('stock-table.add-entry')" />
      </div>

      <div v-if="sortedRows.length === 0" class="text-center text-gray-400 py-4 text-sm">
        {{ t('stock-table.no-assets') }}
      </div>

      <div class="space-y-3">
        <div
          v-for="r in sortedRows"
          :key="'mob-' + r.id"
          class="p-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-white/70 dark:bg-gray-900/40"
        >
          <!-- Row 1: Alias/Bond + P/L -->
          <div class="flex justify-between items-center mb-1">
            <div class="font-semibold text-sm truncate mr-2">
              {{ r.alias || r.bondCode }}
              <span v-if="r._isGroup" class="text-xs text-gray-400 ml-1">●</span>
            </div>
            <span :class="getPLClass(r.totalInvested, r.currentValue)" class="text-sm font-semibold whitespace-nowrap">
              {{ formatPL(r.totalInvested, r.currentValue) }}
            </span>
          </div>

          <!-- Row 2: Bond type + Issuer -->
          <div class="flex items-center gap-2 mb-2 text-xs">
            <Tag v-if="r.bondType" :value="r.bondType" :severity="getBondTypeSeverity(r.bondType)" class="text-[10px]" />
            <Tag v-if="r.index" :value="r.index" :severity="getIndexSeverity(r.index)" class="text-[10px]" />
            <span class="text-gray-500 truncate">{{ r.issuer }}</span>
          </div>

          <!-- Row 3: Invested → Net Value -->
          <div class="flex justify-between items-center text-xs mb-1">
            <span class="text-gray-500">{{ t('fixed-income-table.col-invested') }}: R$ {{ formatMoney(r.totalInvested) }}</span>
            <span class="text-green-600 font-medium">
              {{ t('fixed-income-table.col-net-value') }}:
              R$ {{ formatMoney(r._isGroup && r._netValue != null ? r._netValue : (r.netValue ?? r.currentValue)) }}
            </span>
          </div>

          <!-- Row 4: Rate + Dates -->
          <div class="flex justify-between items-center text-xs mb-1">
            <span class="text-gray-500">
              {{ t('fixed-income-table.col-rate') }}:
              <template v-if="r._isGroup && r._weightedRate != null">
                <span v-if="r._weightedRate === 0 && (r.index === 'IPCA' || r.index === 'PREFIXADO')">N/A</span>
                <span v-else>{{ r._weightedRate.toFixed(2) }}%</span>
              </template>
              <template v-else>
                <span v-if="Number(r.interestRate || 0) === 0 && (r.index === 'IPCA' || r.index === 'PREFIXADO')">N/A</span>
                <span v-else>{{ formatNumber(r.interestRate) }}%</span>
              </template>
            </span>
            <span class="text-gray-500">
              {{ formatDate(r.purchaseDate) }} → {{ r.maturityDate ? formatDate(r.maturityDate) : t('common.not-set') }}
            </span>
          </div>

          <!-- Row 5: Actions -->
          <div class="flex justify-end gap-1 mt-1">
            <ActionButton action="move" v-tooltip.left="t('move-asset.tooltip')" @click.stop="openMoveDialog(r)" />
            <ActionButton action="edit" @click="onEditClick(r)" />
            <ActionButton v-if="!r._isGroup" action="delete" @click="onDeleteClick(r)" />
          </div>
        </div>
      </div>
    </div>

    <!-- DESKTOP: DataTable with sticky header and frozen first column (md and above) -->
    <div class="hidden md:block">
      <DataTable
        :value="tableRows"
        dataKey="id"
        scrollable
        :sortField="sortField"
        :sortOrder="sortOrder"
        @sort="onSort"
        class="sticky-header-table"
      >
        <!-- HEADER -->
        <template #header>
          <div class="flex flex-wrap justify-between items-center gap-3">
            <span class="p-input-icon-left">
              <InputText :placeholder="t('stock-table.search')" :aria-label="t('stock-table.search')" v-model="search" />
            </span>
            <div class="flex flex-wrap justify-end gap-2">
              <ActionButton action="add-header" :label="t('stock-table.add-entry')" @click="openAdd" />
            </div>
          </div>
        </template>

        <template #empty>{{ t('stock-table.no-assets') }}</template>

        <Column :header="t('fixed-income-table.col-alias')" field="alias" sortable frozen style="min-width: 180px; max-width: 280px;">
          <template #body="{ data: r }">
            <div class="flex flex-col">
              <span v-if="r.alias" class="text-base font-semibold">{{ r.alias }}</span>
              <span v-else class="text-gray-400">-</span>
              <small class="text-gray-500">
                <span v-if="r._isGroup" class="text-xs mr-1 text-gray-400">●</span>{{ r.bondCode }}
              </small>
            </div>
          </template>
        </Column>

        <Column :header="t('fixed-income-table.col-bond-type')" field="bondType" sortable style="min-width: 120px;">
          <template #body="{ data: r }">
            <Tag v-if="r.bondType" :value="r.bondType" :severity="getBondTypeSeverity(r.bondType)" />
            <span v-else class="text-gray-400">-</span>
          </template>
        </Column>

        <Column :header="t('fixed-income-table.col-index')" field="index" sortable style="min-width: 90px;">
          <template #body="{ data: r }">
            <Tag v-if="r.index" :value="r.index" :severity="getIndexSeverity(r.index)" />
            <span v-else>-</span>
          </template>
        </Column>

        <Column :header="t('fixed-income-table.col-qty')" field="quantity" sortable style="min-width: 80px;">
          <template #body="{ data: r }">{{ formatNumber(r.quantity) }}</template>
        </Column>

        <Column :header="t('fixed-income-table.col-invested')" field="totalInvested" sortable style="min-width: 120px;">
          <template #body="{ data: r }">R$ {{ formatMoney(r.totalInvested) }}</template>
        </Column>

        <Column field="currentValue" sortable style="min-width: 120px;">
          <template #header>
            <span v-tooltip.top="t('fixed-income-table.col-gross-value-tooltip')">
              {{ t('fixed-income-table.col-gross-value') }}
              <i class="pi pi-info-circle text-xs text-gray-400 ml-1"></i>
            </span>
          </template>
          <template #body="{ data: r }">R$ {{ formatMoney(r.currentValue) }}</template>
        </Column>

        <Column field="netValue" sortable style="min-width: 120px;">
          <template #header>
            <span v-tooltip.top="t('fixed-income-table.col-net-value-tooltip')">
              {{ t('fixed-income-table.col-net-value') }}
              <i class="pi pi-info-circle text-xs text-gray-400 ml-1"></i>
            </span>
          </template>
          <template #body="{ data: r }">
            <!-- For grouped rows use _netValue, for individual rows use netValue -->
            <span v-if="r._isGroup && r._netValue != null" class="text-green-600">R$ {{ formatMoney(r._netValue) }}</span>
            <span v-else-if="r.netValue != null" class="text-green-600">R$ {{ formatMoney(r.netValue) }}</span>
            <span v-else class="text-gray-400">-</span>
          </template>
        </Column>

        <Column :header="t('fixed-income-table.col-pl')" sortable field="_plPercent" style="min-width: 90px;">
          <template #body="{ data: r }">
            <span :class="getPLClass(r.totalInvested, r.currentValue)">{{ formatPL(r.totalInvested, r.currentValue) }}</span>
          </template>
        </Column>

        <Column :header="t('fixed-income-table.col-market-value')" field="marketValue" sortable style="min-width: 130px;">
          <template #body="{ data: r }">
            <!-- For grouped rows use _marketValue, for individual rows use marketValue -->
            <span v-if="r._isGroup && r._marketValue != null" class="text-blue-600">R$ {{ formatMoney(r._marketValue) }}</span>
            <span v-else-if="r.marketValue != null" class="text-blue-600">R$ {{ formatMoney(r.marketValue) }}</span>
            <span v-else class="text-gray-400">-</span>
          </template>
        </Column>

        <Column :header="t('fixed-income-table.col-rate')" field="interestRate" sortable style="min-width: 90px;">
          <template #body="{ data: r }">
            <!-- For grouped Tesouro rows, show weighted average rate with indicator -->
            <template v-if="r._isGroup && r._weightedRate != null">
              <!-- If weighted rate is 0 for IPCA/PREFIXADO, show N/A with explanation -->
              <span v-if="r._weightedRate === 0 && (r.index === 'IPCA' || r.index === 'PREFIXADO')"
                    v-tooltip.top="t('fixed-income-table.rate-na-tooltip')"
                    class="text-gray-400">
                N/A
                <i class="pi pi-info-circle text-xs ml-1"></i>
              </span>
              <span v-else v-tooltip.top="t('fixed-income-table.weighted-rate-tooltip')">
                {{ r._weightedRate.toFixed(2) }}%
                <i class="pi pi-calculator text-xs text-gray-400 ml-1"></i>
              </span>
            </template>
            <template v-else>
              <!-- For individual rows, also handle IPCA/PREFIXADO with rate 0 -->
              <span v-if="Number(r.interestRate || 0) === 0 && (r.index === 'IPCA' || r.index === 'PREFIXADO')"
                    v-tooltip.top="t('fixed-income-table.rate-na-tooltip')"
                    class="text-gray-400">
                N/A
                <i class="pi pi-info-circle text-xs ml-1"></i>
              </span>
              <span v-else>{{ formatNumber(r.interestRate) }}%</span>
            </template>
          </template>
        </Column>

        <Column :header="t('fixed-income-table.col-purchase-date')" field="purchaseDate" sortable style="min-width: 110px;">
          <template #body="{ data: r }">{{ formatDate(r.purchaseDate) }}</template>
        </Column>

        <Column :header="t('fixed-income-table.col-maturity-date')" field="maturityDate" sortable style="min-width: 110px;">
          <template #body="{ data: r }">
            <template v-if="r.maturityDate">{{ formatDate(r.maturityDate) }}</template>
            <span v-else class="text-orange-500" :title="t('fixed-income-table.maturity-unknown-tooltip')">
              <i class="pi pi-exclamation-triangle mr-1"></i>{{ t('common.not-set') }}
            </span>
          </template>
        </Column>

        <Column :header="t('fixed-income-table.col-actions')" style="width: 8rem;" bodyStyle="text-right">
          <template #body="{ data: r }">
            <div class="flex gap-1 justify-end">
              <ActionButton action="move" v-tooltip.top="t('move-asset.tooltip')" @click.stop="openMoveDialog(r)" />
              <ActionButton action="edit" v-tooltip.top="t('common.edit')" @click="onEditClick(r)" />
              <ActionButton v-if="!r._isGroup" action="delete" v-tooltip.top="t('common.delete')" @click="onDeleteClick(r)" />
            </div>
          </template>
        </Column>
      </DataTable>
    </div>

    <!-- Matured Assets Section -->
    <Panel
      class="mt-4"
      :header="t('fixed-income-table.matured-section-title')"
      toggleable
      collapsed
      @toggle="maturedExpanded = !maturedExpanded"
    >
      <template #header>
        <div class="flex items-center gap-2">
          <i class="pi pi-clock text-gray-500"></i>
          <span class="font-semibold">{{ t('fixed-income-table.matured-section-title') }}</span>
          <Tag v-if="maturedAssets.length > 0" :value="String(maturedAssets.length)" severity="secondary" />
        </div>
      </template>

      <p class="text-sm text-gray-500 mb-3">{{ t('fixed-income-table.matured-section-description') }}</p>
      <p class="text-xs text-blue-600 mb-4"><i class="pi pi-info-circle mr-1"></i>{{ t('fixed-income-table.matured-reactivate-hint') }}</p>

      <div v-if="maturedLoading" class="flex justify-center py-4">
        <ProgressSpinner style="width: 40px; height: 40px" strokeWidth="4" />
      </div>

      <div v-else-if="maturedAssets.length === 0" class="text-center py-4 text-gray-400">
        {{ t('fixed-income-table.matured-no-assets') }}
      </div>

      <DataTable
        v-else
        :value="maturedAssets"
        dataKey="id"
        tableStyle="min-width:50rem"
        responsiveLayout="scroll"
        sortField="maturityDate"
        :sortOrder="-1"
        class="p-datatable-sm"
      >
        <Column :header="t('fixed-income-table.col-alias')" field="alias" sortable>
          <template #body="{ data: r }">
            <span v-if="r.alias" class="text-base font-semibold">{{ r.alias }}</span>
            <span v-else class="text-gray-400">-</span>
          </template>
        </Column>

        <Column :header="t('fixed-income-table.col-bond')" field="bondCode" sortable>
          <template #body="{ data: r }">
            <div class="flex flex-col">
              <span class="font-medium">{{ r.bondCode }}</span>
              <small class="text-gray-500">{{ r.issuer }}</small>
            </div>
          </template>
        </Column>

        <Column :header="t('fixed-income-table.col-index')" field="index" sortable>
          <template #body="{ data: r }">
            <Tag v-if="r.index" :value="r.index" :severity="getIndexSeverity(r.index)" />
            <span v-else>-</span>
          </template>
        </Column>

        <Column :header="t('fixed-income-table.col-invested')" field="totalInvested" sortable>
          <template #body="{ data: r }">R$ {{ formatMoney(r.totalInvested) }}</template>
        </Column>

        <Column :header="t('fixed-income-table.col-current-value')" field="currentValue" sortable>
          <template #body="{ data: r }">R$ {{ formatMoney(r.currentValue) }}</template>
        </Column>

        <Column :header="t('fixed-income-table.col-pl')">
          <template #body="{ data: r }">
            <span :class="getPLClass(r.totalInvested, r.currentValue)">{{ formatPL(r.totalInvested, r.currentValue) }}</span>
          </template>
        </Column>

        <Column :header="t('fixed-income-table.col-maturity-date')" field="maturityDate" sortable>
          <template #body="{ data: r }">
            <span class="text-orange-600 font-medium">{{ formatDate(r.maturityDate) }}</span>
          </template>
        </Column>

        <Column :header="t('fixed-income-table.col-actions')" style="width:6rem" bodyStyle="text-right">
          <template #body="{ data: r }">
            <div class="flex gap-1 justify-end">
              <ActionButton action="edit" v-tooltip.top="t('common.edit')" @click="onEditMaturedClick(r)" />
              <ActionButton action="delete" v-tooltip.top="t('common.delete')" @click="onDeleteMaturedClick(r)" />
            </div>
          </template>
        </Column>
      </DataTable>
    </Panel>

    <Toast />

    <!-- Edit dialog -->
    <Dialog v-model:visible="showEdit" :header="editForm?.isGroupEdit ? t('fixed-income-table.edit-group-dialog-title') : t('fixed-income-table.edit-dialog-title')" modal :style="{ width: '30rem' }">
      <div v-if="editForm" class="space-y-3">
        <!-- Info message for grouped Tesouro edit -->
        <p v-if="editForm.isGroupEdit" class="text-sm text-blue-600 bg-blue-50 p-2 rounded">
          <i class="pi pi-info-circle mr-1"></i>{{ t('fixed-income-table.group-edit-hint') }}
        </p>
        <div>
          <label class="block mb-1 font-semibold">{{ t('fixed-income-table.col-alias') }}</label>
          <InputText v-model="editForm.alias" :placeholder="t('fixed-income-table.alias-placeholder')" class="w-full" />
        </div>
        <!-- Bond Type dropdown - shows tax status -->
        <div v-if="!editForm.isGroupEdit">
          <label class="block mb-1 font-semibold">{{ t('fixed-income-table.col-bond-type') }}</label>
          <Dropdown v-model="editForm.bondType" :options="bondTypeOptions" optionLabel="label" optionValue="value" class="w-full" editable />
          <small class="block mt-1" :class="isTaxExemptBondType(editForm.bondType) ? 'text-green-600' : 'text-orange-600'">
            <i :class="isTaxExemptBondType(editForm.bondType) ? 'pi pi-check-circle' : 'pi pi-percentage'" class="mr-1"></i>
            {{ isTaxExemptBondType(editForm.bondType) ? t('fixed-income-table.tax-exempt') : t('fixed-income-table.tax-rate-info') }}
          </small>
        </div>
        <!-- Index dropdown - available for all edits -->
        <div>
          <label class="block mb-1 font-semibold">{{ t('fixed-income-table.col-index') }}</label>
          <Dropdown v-model="editForm.index" :options="indexOptions" optionLabel="label" optionValue="value" class="w-full" />
        </div>
        <!-- Only show rate and purchase date for non-grouped edits -->
        <template v-if="!editForm.isGroupEdit">
          <div>
            <label class="block mb-1 font-semibold">{{ t('fixed-income-table.col-rate') }}</label>
            <InputNumber v-model="editForm.interestRate" :min="0" :step="0.01" :maxFractionDigits="2" />
          </div>
          <div>
            <label class="block mb-1 font-semibold">{{ t('fixed-income-table.col-purchase-date') }}</label>
            <Calendar v-model="editForm.purchaseDate" :dateFormat="calendarDateFormat" showIcon />
          </div>
        </template>
        <div>
          <label class="block mb-1 font-semibold">{{ t('fixed-income-table.col-maturity-date') }}</label>
          <Calendar v-model="editForm.maturityDate" :dateFormat="calendarDateFormat" showIcon showButtonBar />
          <small class="text-gray-500 block mt-1">{{ t('fixed-income-table.maturity-date-optional') }}</small>
        </div>
      </div>
      <template #footer>
        <Button :label="t('common.cancel')" text @click="showEdit=false" />
        <Button :label="t('common.save')" icon="pi pi-check" severity="success" @click="editingMatured ? saveMaturedEdit() : saveEdit()" />
      </template>
    </Dialog>

    <!-- Add-entry dialog -->
    <Dialog v-model:visible="addVisible" :header="t('fixed-income-table.add-dialog-title')" modal :style="{ width: '36rem' }">
      <div class="grid grid-cols-2 gap-3">
        <div class="col-span-2">
          <label class="block text-sm mb-1">{{ t('fixed-income-table.col-bond') }} <span class="text-red-500">*</span></label>
          <InputText v-model="addForm.bondCode" :invalid="triedAdd && !!addErrors.bondCode" class="w-full" />
          <small v-if="triedAdd && addErrors.bondCode" class="text-red-500 block mt-1">{{ addErrors.bondCode }}</small>
        </div>

        <div class="col-span-2">
          <label class="block text-sm mb-1">{{ t('fixed-income-table.col-alias') }}</label>
          <InputText v-model="addForm.alias" :placeholder="t('fixed-income-table.alias-placeholder')" class="w-full" />
        </div>

        <div>
          <label class="block text-sm mb-1">{{ t('fixed-income-table.bond-type') }} <span class="text-red-500">*</span></label>
          <InputText v-model="addForm.bondType" :invalid="triedAdd && !!addErrors.bondType" class="w-full" />
          <small v-if="triedAdd && addErrors.bondType" class="text-red-500 block mt-1">{{ addErrors.bondType }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">{{ t('fixed-income-table.issuer') }} <span class="text-red-500">*</span></label>
          <InputText v-model="addForm.issuer" :invalid="triedAdd && !!addErrors.issuer" class="w-full" />
          <small v-if="triedAdd && addErrors.issuer" class="text-red-500 block mt-1">{{ addErrors.issuer }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">{{ t('fixed-income-table.col-index') }} <span class="text-red-500">*</span></label>
          <InputText v-model="addForm.index" :invalid="triedAdd && !!addErrors.index" class="w-full" />
          <small v-if="triedAdd && addErrors.index" class="text-red-500 block mt-1">{{ addErrors.index }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">{{ t('fixed-income-table.col-qty') }} <span class="text-red-500">*</span></label>
          <InputNumber v-model="addForm.quantity" :min="0.01" :step="0.01" :useGrouping="false" :minFractionDigits="2" />
          <small v-if="triedAdd && addErrors.quantity" class="text-red-500 block mt-1">{{ addErrors.quantity }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">{{ t('fixed-income-table.purchase-price') }}</label>
          <InputNumber v-model="addForm.purchasePrice" :min="0" :step="0.01" :useGrouping="false" :minFractionDigits="2" />
        </div>

        <div>
          <label class="block text-sm mb-1">{{ t('fixed-income-table.nominal-value') }}</label>
          <InputNumber v-model="addForm.nominalValue" :min="0" :step="0.01" :useGrouping="false" :minFractionDigits="2" />
        </div>

        <div>
          <label class="block text-sm mb-1">{{ t('fixed-income-table.col-rate') }}</label>
          <InputNumber v-model="addForm.interestRate" :min="0" :step="0.01" :useGrouping="false" :maxFractionDigits="2" />
        </div>

        <div>
          <label class="block text-sm mb-1">{{ t('fixed-income-table.col-purchase-date') }} <span class="text-red-500">*</span></label>
          <Calendar v-model="addForm.purchaseDate" :dateFormat="calendarDateFormat" showIcon :pt="{ root:{ class:'w-full' }, input:{ class:'w-full' } }" />
          <small v-if="triedAdd && addErrors.purchaseDate" class="text-red-500 block mt-1">{{ addErrors.purchaseDate }}</small>
        </div>

        <div>
          <label class="block text-sm mb-1">{{ t('fixed-income-table.col-maturity-date') }} <span class="text-red-500">*</span></label>
          <Calendar v-model="addForm.maturityDate" :dateFormat="calendarDateFormat" showIcon :pt="{ root:{ class:'w-full' }, input:{ class:'w-full' } }" />
          <small v-if="triedAdd && addErrors.maturityDate" class="text-red-500 block mt-1">{{ addErrors.maturityDate }}</small>
        </div>
      </div>

      <template #footer>
        <div class="flex items-center justify-end w-full gap-2">
          <Button :label="t('common.cancel')" text @click="addVisible=false" />
          <Button :label="t('common.save')" icon="pi pi-check" :loading="addSaving" @click="submitAdd" />
        </div>
      </template>
    </Dialog>

    <!-- Move Asset Dialog -->
    <MoveAssetDialog
      v-model="moveDialogVisible"
      :assetTicker="moveAssetTicker"
      :assetName="moveAssetName"
      assetType="fixed-income"
      :sourcePortfolioId="props.portfolioId"
      @moved="onAssetMoved"
      @error="onMoveError"
    />
  </div>
</template>

<style scoped>
/* Let the page handle vertical scroll; keep horizontal for frozen columns */
:deep(.sticky-header-table .p-datatable-table-container) {
  overflow-y: visible !important;
  overflow-x: auto;
}

/* Sticky header relative to viewport */
:deep(.sticky-header-table) .p-datatable-thead > tr > th {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--p-surface-0);
}

.dark :deep(.sticky-header-table) .p-datatable-thead > tr > th {
  background: var(--p-surface-900);
}

/* Frozen column background fix */
:deep(.sticky-header-table) {
  .p-datatable-frozen-column {
    background: var(--p-surface-0);
  }
}

.dark :deep(.sticky-header-table) {
  .p-datatable-frozen-column {
    background: var(--p-surface-900);
  }
}
</style>
