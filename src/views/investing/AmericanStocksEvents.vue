<!-- AmericanStocksEvents.vue (drop-in with Edit + Delete wired) -->
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import Dialog from 'primevue/dialog'
import Select from 'primevue/select'
import DatePicker from 'primevue/datepicker'
import InputNumber from 'primevue/inputnumber'
import Toast from 'primevue/toast'
import { useToast } from 'primevue/usetoast'
import { useDateFormat } from '@/composables/useDateFormat'

import type { AmericanStockEventRow, UpdateAmericanStockEventRequest } from '@/services/AmericanStockService'
import { AmericanStockService } from '@/services/AmericanStockService'

const { t } = useI18n()
const { formatDate, calendarDateFormat } = useDateFormat()

const props = defineProps<{
  portfolioId: string
  assetTicker: string
  currentPrice: number
}>()

const toast = useToast()
const loading = ref(false)
const error = ref<string | null>(null)
const rows = ref<AmericanStockEventRow[]>([])

async function load() {
  error.value = null
  rows.value = []
  if (!props.portfolioId) { error.value = 'Missing portfolioId'; return }
  if (!props.assetTicker) { error.value = 'Missing ticker'; return }
  loading.value = true
  try {
    const data = await AmericanStockService.events(props.portfolioId, props.assetTicker)
    const ticker = props.assetTicker.toUpperCase()
    rows.value = (data ?? []).filter(e => (e.assetTicker || '').toUpperCase() === ticker)
  } catch (e: any) {
    error.value = e?.message ?? 'Failed to load events'
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(() => [props.portfolioId, props.assetTicker], load)

/* helpers */
function tradePriceOf(row: AmericanStockEventRow): number {
  const p = Number(row.currentPrice ?? 0) // event cost (a.k.a PurchasePrice)
  return Number.isFinite(p) ? p : 0
}
function moneyUSD(n: unknown) {
  const x = Number(n ?? 0)
  return x.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
}
function plPercent(cost: unknown): number {
  const c = Number(cost)
  const cur = Number(props.currentPrice)
  return c > 0 && Number.isFinite(cur) ? ((cur - c) / c) * 100 : 0
}
function eventTypeSeverity(type: string): 'success' | 'danger' | 'info' {
  if (type === 'BUY') return 'success'
  if (type === 'SELL') return 'danger'
  return 'info'
}

const tableRows = computed(() =>
  rows.value.map(r => ({
    ...r,
    _date: new Date(r.date),
    _cost: tradePriceOf(r),
    _pl: plPercent(tradePriceOf(r)),
  }))
)

/* ====================== Edit dialog ====================== */
type EditForm = {
  id: string
  eventType: 'BUY' | 'SELL' | 'DIVIDEND' | 'SPLIT' | 'MERGE' | 'OTHER'
  eventDate: Date
  quantity: number
  purchasePrice: number
}
const showEdit = ref(false)
const saving = ref(false)
const editForm = ref<EditForm | null>(null)

function openEdit(row: AmericanStockEventRow) {
  if (!row.id) {
    toast.add({ severity: 'warn', summary: 'Edit unavailable', detail: 'Row is missing a valid Id.', life: 2200 })
    return
  }
  editForm.value = {
    id: row.id,
    eventType: (row.eventType?.toUpperCase() as EditForm['eventType']) || 'BUY',
    eventDate: new Date(row.date),
    quantity: Number(row.quantity || 0),
    purchasePrice: tradePriceOf(row),
  }
  showEdit.value = true
}

async function saveEdit() {
  if (!editForm.value) return
  try {
    saving.value = true
    const f = editForm.value
    const payload: UpdateAmericanStockEventRequest = {
      portfolioId: props.portfolioId,
      ticker: props.assetTicker,
      eventType: f.eventType,
      eventDate: f.eventDate,          // service will ISO-ify
      quantity: Number(f.quantity || 0),
      purchasePrice: Number(f.purchasePrice || 0),
      // keep required FX fields sane (backend expects them)
      fromCurrency: 'BRL',
      toCurrency: 'USD',
      exchangeRate: 1,
    }
    await AmericanStockService.update(f.id, payload)
    toast.add({ severity: 'success', summary: 'Updated', life: 1200 })
    showEdit.value = false
    editForm.value = null
    await load()
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'Update failed', detail: e?.message ?? 'Network error', life: 3000 })
  } finally {
    saving.value = false
  }
}

/* ====================== Delete ====================== */
async function deleteRow(row: AmericanStockEventRow) {
  if (!row.id) {
    toast.add({ severity: 'warn', summary: 'Delete unavailable', detail: 'Row is missing Id.', life: 2200 })
    return
  }
  const ok = window.confirm(`Delete event ${row.eventType} on ${formatDate(row.date)}?`)
  if (!ok) return
  try {
    await AmericanStockService.remove(row.id)
    toast.add({ severity: 'success', summary: 'Deleted', life: 1000 })
    await load()
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'Delete failed', detail: e?.message ?? 'Network error', life: 3000 })
  }
}
</script>

<template>
  <div class="space-y-2 md:space-y-3">
    <div class="text-xs md:text-sm text-muted-color">
      {{ t('events.trade-history-for') }} <strong>{{ assetTicker }}</strong>
    </div>
    <div class="text-xs text-muted-color hidden md:block">
      {{ t('events.pl-formula') }}
    </div>

    <div v-if="loading" class="text-xs md:text-sm text-muted-color">{{ t('common.loading') }}...</div>
    <div v-else-if="error" class="text-xs md:text-sm text-red-500">{{ error }}</div>
    <div v-else-if="!tableRows.length" class="text-xs md:text-sm text-muted-color">{{ t('events.no-trades') }}</div>

    <template v-else>
      <!-- MOBILE: Cards (below md) -->
      <div class="md:hidden flex flex-col gap-2">
        <div
          v-for="(ev, i) in tableRows"
          :key="`mob-${ev.assetTicker}-${ev.eventType}-${ev.date}-${i}`"
          class="p-2.5 rounded-lg border border-gray-100 dark:border-gray-800 bg-white/50 dark:bg-gray-900/30 max-w-xl w-full"
        >
          <!-- Row 1: Date + Event type tag + P/L -->
          <div class="flex items-center justify-between mb-1">
            <div class="flex items-center gap-2 text-xs">
              <span class="text-muted-color">{{ formatDate(ev.date) }}</span>
              <Tag :value="ev.eventType"
                   :severity="eventTypeSeverity(ev.eventType)"
                   class="text-[10px]" />
            </div>
            <span
              class="inline-flex items-center gap-0.5 text-xs font-semibold"
              :class="ev._pl >= 0 ? 'text-green-600' : 'text-red-600'"
              :title="`Compared to current price: ${moneyUSD(currentPrice)}`"
            >
              {{ ev._pl.toFixed(2) }}%
              <i :class="['pi text-[10px]', ev._pl >= 0 ? 'pi-chevron-up' : 'pi-chevron-down']" />
            </span>
          </div>
          <!-- Row 2: Qty × Cost + Actions -->
          <div class="flex items-center justify-between text-xs">
            <span class="text-muted-color">
              {{ t('events.col-qty') }}: {{ Number(ev.quantity ?? 0) }} &times; {{ moneyUSD(ev._cost) }}
            </span>
            <div class="flex items-center gap-1">
              <Button icon="pi pi-pencil" text rounded size="small" :aria-label="t('common.edit')" @click="openEdit(ev)" />
              <Button icon="pi pi-trash" text rounded size="small" severity="danger" :aria-label="t('common.delete')" @click="deleteRow(ev)" />
            </div>
          </div>
        </div>
      </div>

      <!-- DESKTOP: Table (md and above) -->
      <div class="hidden md:block overflow-x-auto">
        <table class="min-w-full text-sm">
          <thead>
            <tr class="text-left border-b border-gray-200 dark:border-gray-700">
              <th class="py-2 pr-4">{{ t('events.col-date') }}</th>
              <th class="py-2 pr-4">{{ t('events.col-type') }}</th>
              <th class="py-2 pr-4 text-right">{{ t('events.col-qty') }}</th>
              <th class="py-2 pr-4 text-right">{{ t('events.col-cost') }}</th>
              <th class="py-2 pr-4 text-right">
                <span :title="t('events.pl-formula')">{{ t('events.col-pl') }}</span>
              </th>
              <th class="py-2 pr-4 text-right">{{ t('events.col-actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(ev, i) in tableRows"
              :key="`desk-${ev.assetTicker}-${ev.eventType}-${ev.date}-${i}`"
              class="border-b border-gray-100 dark:border-gray-800"
            >
              <td class="py-2 pr-4 whitespace-nowrap">{{ formatDate(ev.date) }}</td>
              <td class="py-2 pr-4">
                <Tag :value="ev.eventType"
                     :severity="eventTypeSeverity(ev.eventType)" />
              </td>
              <td class="py-2 pr-4 text-right">{{ Number(ev.quantity ?? 0) }}</td>
              <td class="py-2 pr-4 text-right">{{ moneyUSD(ev._cost) }}</td>
              <td class="py-2 pr-4 text-right">
                <span
                  class="inline-flex items-center gap-1"
                  :class="ev._pl >= 0 ? 'text-green-600' : 'text-red-600'"
                  :title="`Compared to current price: ${moneyUSD(currentPrice)}`"
                >
                  {{ ev._pl.toFixed(2) }}%
                  <i :class="['pi text-xs', ev._pl >= 0 ? 'pi-chevron-up' : 'pi-chevron-down']" />
                </span>
              </td>
              <td class="py-2 pr-4 text-right">
                <div class="flex items-center justify-end gap-1">
                  <Button icon="pi pi-pencil" text rounded size="small" :aria-label="t('common.edit')" @click="openEdit(ev)" />
                  <Button icon="pi pi-trash" text rounded size="small" severity="danger" :aria-label="t('common.delete')" @click="deleteRow(ev)" />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <Toast />

    <!-- Edit dialog -->
    <Dialog v-model:visible="showEdit" :header="t('events.edit-event')" modal :style="{ width: '28rem' }">
      <div v-if="editForm" class="grid grid-cols-2 gap-3">
        <div class="col-span-2">
          <label class="block text-sm mb-1">{{ t('events.col-type') }}</label>
          <Select v-model="editForm.eventType" :options="[
              {label:'BUY', value:'BUY'}, {label:'SELL', value:'SELL'},
              {label:'DIVIDEND', value:'DIVIDEND'}, {label:'SPLIT', value:'SPLIT'},
              {label:'MERGE', value:'MERGE'}, {label:'OTHER', value:'OTHER'}
          ]" optionLabel="label" optionValue="value" class="w-full" />
        </div>

        <div class="col-span-2">
          <label class="block text-sm mb-1">{{ t('events.col-date') }}</label>
          <DatePicker v-model="editForm.eventDate" :dateFormat="calendarDateFormat" showIcon
                    :pt="{ root:{ class:'w-full' }, input:{ class:'w-full' } }" />
        </div>

        <div>
          <label class="block text-sm mb-1">{{ t('events.col-qty') }}</label>
          <InputNumber v-model="editForm.quantity" :min="0" :step="0.01" :useGrouping="false"
                       :minFractionDigits="0" :maxFractionDigits="4" />
        </div>

        <div>
          <label class="block text-sm mb-1">{{ t('events.col-cost') }} (USD)</label>
          <InputNumber v-model="editForm.purchasePrice" :min="0" :step="0.01" :useGrouping="false"
                       :minFractionDigits="2" :maxFractionDigits="2" />
        </div>
      </div>
      <template #footer>
        <Button :label="t('common.cancel')" text @click="showEdit=false" />
        <Button :label="t('common.save')" icon="pi pi-check" :loading="saving" @click="saveEdit" />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.text-muted-color { @apply text-gray-500 dark:text-gray-400; }
</style>
