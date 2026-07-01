<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { PortfolioService, type AssetEvent } from '@/services/PortfolioService'
import { useToast } from 'primevue/usetoast'
import { useDateFormat } from '@/composables/useDateFormat'
import Dialog from 'primevue/dialog'
import InputNumber from 'primevue/inputnumber'
import Button from 'primevue/button'

const { t } = useI18n()
const { formatDate } = useDateFormat()
const toast = useToast()

const props = defineProps<{
  portfolioId: string
  assetTicker: string
  /** Current market price for this asset; used to compute P/L % per event */
  currentPrice: number
}>()

const loading = ref(false)
const error = ref<string | null>(null)
const rows = ref<AssetEvent[]>([])

// Edit dialog state
const editDialogVisible = ref(false)
const editingEvent = ref<AssetEvent | null>(null)
const editPrice = ref<number>(0)
const saving = ref(false)

const GUID_RE = /^[0-9a-fA-F-]{36}$/

async function fetchEvents() {
  error.value = null
  rows.value = []
  if (!props.portfolioId || !GUID_RE.test(props.portfolioId)) { error.value = 'Invalid portfolio id'; return }
  if (!props.assetTicker) { error.value = 'Invalid ticker'; return }

  loading.value = true
  try {
    const data = await PortfolioService.getBrazilianStockEvents(props.portfolioId, props.assetTicker)
    rows.value = (data ?? []).filter(e => (e.assetTicker || '').toUpperCase() === props.assetTicker.toUpperCase())
  } catch (e: any) {
    console.error('[BrazilianStocksEvents] fetch failed:', e)
    error.value = e?.message ?? 'Failed to load events'
  } finally {
    loading.value = false
  }
}

onMounted(fetchEvents)
watch(() => [props.portfolioId, props.assetTicker], fetchEvents)

const tradeRows = computed(() =>
  rows.value
    .filter(r => r && (r.eventType === 'BUY' || r.eventType === 'SELL' || r.eventType === 'BONUS' || r.eventType === 'SUBSCRIPTION'))
    .slice()
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
)

/* Edit BONUS price */
function openEditDialog(event: AssetEvent) {
  editingEvent.value = event
  editPrice.value = tradePriceOf(event)
  editDialogVisible.value = true
}

async function savePrice() {
  if (!editingEvent.value?.id || !props.portfolioId) return

  saving.value = true
  try {
    await PortfolioService.updateBrazilianStockLedger(
      editingEvent.value.id,
      props.portfolioId,
      editPrice.value
    )
    toast.add({
      severity: 'success',
      summary: 'Success',
      detail: 'Price updated successfully',
      life: 3000
    })
    editDialogVisible.value = false
    // Refresh the data
    await fetchEvents()
  } catch (e: any) {
    console.error('[BrazilianStocksEvents] update failed:', e)
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: e?.message ?? 'Failed to update price',
      life: 3000
    })
  } finally {
    saving.value = false
  }
}

/* Helpers */
function money(n: unknown) {
  const x = Number(n ?? 0)
  return `R$ ${Number.isFinite(x) ? x.toFixed(2) : '0.00'}`
}
function tradePriceOf(t: AssetEvent): number {
  const p = Number((t as any).price ?? (t as any).currentPrice ?? 0)
  return Number.isFinite(p) ? p : 0
}
function plPercent(tradePrice: unknown): number {
  const cost = Number(tradePrice)
  const cur = Number(props.currentPrice)
  return cost > 0 && Number.isFinite(cur) ? ((cur - cost) / cost) * 100 : 0
}
function fmtPercent(v: unknown) {
  const n = Number(v)
  return Number.isFinite(n) ? `${n.toFixed(2)}%` : '0.00%'
}
function eventTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    'BUY': 'Buy',
    'SELL': 'Sell',
    'BONUS': 'Bonus',
    'SUBSCRIPTION': 'Subscription'
  }
  return labels[type] || type
}
function eventTypeClass(type: string): string {
  const classes: Record<string, string> = {
    'BUY': 'text-green-600',
    'SELL': 'text-red-600',
    'BONUS': 'text-blue-600',
    'SUBSCRIPTION': 'text-purple-600'
  }
  return classes[type] || ''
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
    <div v-else-if="!tradeRows.length" class="text-xs md:text-sm text-muted-color">{{ t('events.no-trades') }}</div>

    <template v-else>
      <!-- MOBILE: Cards (below md) -->
      <div class="md:hidden flex flex-col gap-2">
        <div
          v-for="(ev, i) in tradeRows"
          :key="`mob-${ev.assetTicker}-${ev.eventType}-${ev.date}-${i}`"
          class="p-2.5 rounded-lg border border-gray-100 dark:border-gray-800 bg-white/50 dark:bg-gray-900/30 max-w-xl w-full"
        >
          <!-- Row 1: Date + Event type + P/L -->
          <div class="flex items-center justify-between mb-1">
            <div class="flex items-center gap-2 text-xs">
              <span class="text-muted-color">{{ formatDate(ev.date) }}</span>
              <span class="font-semibold" :class="eventTypeClass(ev.eventType)">{{ eventTypeLabel(ev.eventType) }}</span>
            </div>
            <span
              class="inline-flex items-center gap-0.5 text-xs font-semibold"
              :class="plPercent(tradePriceOf(ev)) >= 0 ? 'text-green-600' : 'text-red-600'"
              :title="`Compared to current price: ${money(currentPrice)}`"
            >
              {{ fmtPercent(plPercent(tradePriceOf(ev))) }}
              <i :class="['pi text-[10px]', plPercent(tradePriceOf(ev)) >= 0 ? 'pi-chevron-up' : 'pi-chevron-down']" />
            </span>
          </div>
          <!-- Row 2: Qty × Cost + Edit -->
          <div class="flex items-center justify-between text-xs">
            <span class="text-muted-color">
              {{ t('events.col-qty') }}: {{ ev.quantity }} &times; {{ money(tradePriceOf(ev)) }}
            </span>
            <button
              v-if="ev.eventType === 'BONUS'"
              @click="openEditDialog(ev)"
              class="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
              :title="t('events.edit-bonus-price')"
            >
              <i class="pi pi-pencil text-blue-500 text-xs" />
            </button>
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
              <th class="py-2 pr-4 text-center w-12"></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(ev, i) in tradeRows"
              :key="`desk-${ev.assetTicker}-${ev.eventType}-${ev.date}-${i}`"
              class="border-b border-gray-100 dark:border-gray-800"
            >
              <td class="py-2 pr-4 whitespace-nowrap">{{ formatDate(ev.date) }}</td>
              <td class="py-2 pr-4" :class="eventTypeClass(ev.eventType)">{{ eventTypeLabel(ev.eventType) }}</td>
              <td class="py-2 pr-4 text-right">{{ ev.quantity }}</td>
              <td class="py-2 pr-4 text-right">{{ money(tradePriceOf(ev)) }}</td>
              <td class="py-2 pr-4 text-right">
                <span
                  class="inline-flex items-center gap-1"
                  :class="plPercent(tradePriceOf(ev)) >= 0 ? 'text-green-600' : 'text-red-600'"
                  :title="`Compared to current price: ${money(currentPrice)}`"
                >
                  {{ fmtPercent(plPercent(tradePriceOf(ev))) }}
                  <i :class="['pi text-xs', plPercent(tradePriceOf(ev)) >= 0 ? 'pi-chevron-up' : 'pi-chevron-down']" />
                </span>
              </td>
              <td class="py-2 pr-4 text-center">
                <button
                  v-if="ev.eventType === 'BONUS'"
                  @click="openEditDialog(ev)"
                  class="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
                  :title="t('events.edit-bonus-price')"
                >
                  <i class="pi pi-pencil text-blue-500 text-sm" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- Edit BONUS Price Dialog -->
    <Dialog
      v-model:visible="editDialogVisible"
      modal
      :header="t('events.edit-bonus-price')"
      :style="{ width: '25rem' }"
    >
      <div class="space-y-4">
        <p class="text-sm text-gray-600 dark:text-gray-400">
          {{ t('events.edit-bonus-description') }}
        </p>
        <div class="flex flex-col gap-2">
          <label for="editPrice" class="font-medium text-sm">{{ t('events.unit-price') }} (R$)</label>
          <InputNumber
            id="editPrice"
            v-model="editPrice"
            mode="currency"
            currency="BRL"
            locale="pt-BR"
            :minFractionDigits="2"
            :maxFractionDigits="2"
            class="w-full"
          />
        </div>
      </div>
      <template #footer>
        <Button
          :label="t('common.cancel')"
          severity="secondary"
          text
          @click="editDialogVisible = false"
          :disabled="saving"
        />
        <Button
          :label="t('common.save')"
          @click="savePrice"
          :loading="saving"
        />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.text-muted-color { @apply text-gray-500 dark:text-gray-400; }
</style>
