<template>
  <div class="card max-w-3xl mx-auto p-6 space-y-6">
    <FinanceToast ref="financeToastRef" />

    <!-- Defensive error panel -->
    <div v-if="lastError" class="rounded-xl border border-red-200 bg-red-50 text-red-800 p-3 text-sm">
      <div class="font-semibold mb-1">{{ t('import.error-title') }}</div>
      <div class="whitespace-pre-wrap text-xs">{{ lastErrorMessage }}</div>
    </div>

    <div v-if="serviceWarning" class="rounded-xl border border-yellow-200 bg-yellow-50 text-yellow-800 p-3 text-sm">
      {{ t('import.service-warning') }}
    </div>

    <!-- Portfolio selector -->
    <FinancePortfolioSelector class="mb-2" @change="onPortfolioChanged" />

    <div v-if="!selectedId" class="rounded-xl border border-blue-200 bg-blue-50 text-blue-800 p-3 text-sm">
      {{ t('import.no-portfolio') }}
    </div>

    <!-- Read-only warning for shared portfolios -->
    <div v-if="selectedId && isShared && !canEdit" class="rounded-xl border border-yellow-200 bg-yellow-50 text-yellow-800 p-3 text-sm">
      {{ t('portfolio.read-only-warning') }}
    </div>

    <!-- 1) File Import (always visible) -->
    <div>
      <h4 class="text-2xl font-semibold mb-4">{{ t('import.title') }}</h4>
      <AssetImport
        ref="assetImportRef"
        :disabled="isUploading || !canEdit"
        @file-selected="onFileSelected"
      />
      <p v-if="isUploading" class="text-sm text-muted mt-2">{{ t('import.uploading') }}</p>
      <p v-if="!canEdit && selectedId" class="text-sm text-yellow-600 mt-2">{{ t('import.import-disabled') }}</p>
    </div>

    <!-- 2) Results Table -->
    <div v-if="importType === 'transactions'">
      <h4 class="text-lg font-medium mb-2">{{ t('import.imported-trades') }}</h4>
      <AssetSuggestionsTable :assets="importedAssets" />
    </div>
    <div v-else>
      <h4 class="text-lg font-medium mb-2">{{ t('import.imported-movements') }}</h4>

      <!-- Equity events preview (non-bonus) -->
      <EventsAndEarningsTable :events="importedEvents" />

      <!-- Fixed-income preview -->
      <div v-if="fixedIncomePreview.length" class="mt-4 p-3 rounded-xl border bg-gray-50">
        <div class="font-medium mb-2">{{ t('import.fixed-income-detected') }}</div>
        <div class="text-xs text-gray-600 mb-2">
          {{ t('import.rows-found', { count: fixedIncomePreview.length }) }}
        </div>
        <div class="grid grid-cols-6 gap-2 text-sm">
          <div class="font-semibold col-span-2">{{ t('import.col-product') }}</div>
          <div class="font-semibold">{{ t('import.col-type') }}</div>
          <div class="font-semibold text-right">{{ t('import.col-qty') }}</div>
          <div class="font-semibold text-right">{{ t('import.col-unit') }}</div>
          <div class="font-semibold">{{ t('import.col-broker') }}</div>

          <template v-for="(r, i) in fixedIncomePreview" :key="i">
            <div class="col-span-2 truncate" :title="r.produto">{{ r.produto }}</div>
            <div class="truncate">{{ r.tipo }}</div>
            <div class="text-right">{{ r.quantidade }}</div>
            <div class="text-right">R$ {{ r.precoUnitario.toFixed(2) }}</div>
            <div class="truncate">{{ r.instituicao }}</div>
          </template>
        </div>
      </div>

      <!-- Summary -->
      <div v-if="lastImportSummary" class="text-sm text-muted mt-3 space-y-1">
        <div><strong>{{ t('import.summary-bonus') }}:</strong> {{ lastImportSummary.bonusCount }}</div>
        <div><strong>{{ t('import.summary-other') }}:</strong> {{ lastImportSummary.otherCount }}</div>
        <div><strong>{{ t('import.summary-fixed-income') }}:</strong> {{ lastImportSummary.fixedIncomeCount }}</div>
        <div><strong>{{ t('import.summary-fixed-income-maturity') }}:</strong> {{ lastImportSummary.fixedIncomeMaturityCount }}</div>
        <div><strong>{{ t('import.summary-ok') }}:</strong> {{ lastImportSummary.ok }}</div>
        <div><strong>{{ t('import.summary-failed') }}:</strong> {{ lastImportSummary.fail }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onErrorCaptured, computed } from 'vue'
import axios from 'axios'

import AssetImport from '@/components/asset/AssetImport.vue'
import AssetSuggestionsTable from '@/components/asset/AssetSuggestionsTable.vue'
import EventsAndEarningsTable from '@/components/asset/EventsAndEarningsTable.vue'
import FinanceToast from '@/components/toast/FinanceToast.vue'
import FinancePortfolioSelector from '@/components/dropdown/FinancePortfolioSelector.vue'

import { PortfolioService } from '@/services/PortfolioService'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { useBudgetIntegration } from '@/composables/useBudgetIntegration'
import { useI18n } from 'vue-i18n'

/* Transactions parser (unchanged) */
import { parseB3TradesToBrazilianStockRequests } from '@/utils/B3ImportParser'

/* NEW: Events + FI parser & mapper */
import { parseB3EventsSheet, toFixedIncomeRequest, toMatureFixedIncomeRequest } from '@/utils/B3EventsParser'

/* Axios base for FI calls routed via service */
import AxiosInstance from '@/services/AxiosInstance'
import { apiUrls } from '@/config/apiBase'
const FIXED_INCOME_URL = `${apiUrls('portfolio').serviceRoot}/asset/fixed-income`
const FIXED_INCOME_MATURE_URL = `${apiUrls('portfolio').serviceRoot}/asset/fixed-income/mature`

interface ImportedAsset {
  name: string
  quantity: number
  eventType: string
  country: { code: string; name: string }
}
interface ImportedEvent {
  product: string
  transactionType: string
}
type EventsSummary = { bonusCount: number; otherCount: number; fixedIncomeCount: number; fixedIncomeMaturityCount: number; ok: number; fail: number }

const importType = ref<'transactions' | 'events'>('transactions')
const importedAssets = ref<ImportedAsset[]>([])
const importedEvents = ref<ImportedEvent[]>([])
const fixedIncomePreview = ref<Array<{ produto: string; tipo: string; instituicao: string; quantidade: number; precoUnitario: number }>>([])

const assetImportRef = ref<InstanceType<typeof AssetImport> | null>(null)
const financeToastRef = ref<any>(null)
const { selectedId, canEdit, isShared } = UsePortfolioSelection()
const { recordBulk } = useBudgetIntegration()
const { t } = useI18n()

const isUploading = ref(false)
const serviceWarning = ref(false)
const lastImportSummary = ref<EventsSummary | null>(null)

// defensive panel
const lastError = ref<unknown | null>(null)
const lastErrorMessage = computed(() => {
  if (!lastError.value) return ''
  try {
    if (lastError.value instanceof Error) return `${lastError.value.name}: ${lastError.value.message}`
    return JSON.stringify(lastError.value)
  } catch { return 'Unknown error' }
})
onErrorCaptured((err) => { lastError.value = err; console.error('[Import] error captured:', err); return false })

onMounted(() => { /* noop */ })

function toast(severity: 'success' | 'info' | 'warn' | 'error', summary: string, detail: string, life = 4000) {
  financeToastRef.value?.add?.({ severity, summary, detail, life })
}
function toUserMessage(error: unknown): { summary: string; detail: string } {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status
    const backendDetail =
      (error.response?.data as any)?.detail ||
      (error.response?.data as any)?.message ||
      (error.response?.data as any)?.Message || ''
    if (status === 400 || status === 422) return { summary: 'Invalid file or data', detail: String(backendDetail || 'Please check your file and try again.') }
    if (status === 401) return { summary: 'Sign-in required', detail: 'You need to sign in again to import files.' }
    if (status === 403) return { summary: 'Permission denied', detail: 'Your account cannot import to this portfolio.' }
    if (status === 413) return { summary: 'File too large', detail: 'Your file exceeds the allowed size.' }
    if (status === 415) return { summary: 'Unsupported file type', detail: 'Please upload a supported file format.' }
    if (status === 503) { serviceWarning.value = true; return { summary: 'Service unavailable', detail: 'The server is temporarily unavailable. Please try again shortly.' } }
    return { summary: `Unexpected error${status ? ` (HTTP ${status})` : ''}`, detail: String(backendDetail || 'Please try again.') }
  }
  return { summary: 'Unexpected error', detail: 'Please try again.' }
}

const onPortfolioChanged = () => {
  importedAssets.value = []
  importedEvents.value = []
  fixedIncomePreview.value = []
  lastImportSummary.value = null
}

async function postFixedIncomeBulk(fiBodies: any[], concurrency = 4) {
  let index = 0, ok = 0, fail = 0
  async function worker() {
    while (index < fiBodies.length) {
      const i = index++
      try {
        await AxiosInstance.post(FIXED_INCOME_URL, fiBodies[i], { headers: { 'Content-Type': 'application/json', Accept: 'application/json' } })
        ok++
      } catch (err) {
        console.error('[Import] fixed-income post failed:', err)
        fail++
      }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker))
  return { ok, fail }
}

async function postFixedIncomeMaturityBulk(bodies: any[], concurrency = 4) {
  let index = 0, ok = 0, fail = 0
  async function worker() {
    while (index < bodies.length) {
      const i = index++
      try {
        await AxiosInstance.post(FIXED_INCOME_MATURE_URL, bodies[i], { headers: { 'Content-Type': 'application/json', Accept: 'application/json' } })
        ok++
      } catch (err) {
        console.error('[Import] fixed-income maturity post failed:', err)
        fail++
      }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker))
  return { ok, fail }
}

/** Emitted by AssetImport: (files, type: 'transactions' | 'events') */
const onFileSelected = async (files: File[], type: 'transactions' | 'events') => {
  if (!files.length) return
  importType.value = type

  const pid = selectedId.value
  const guidRegex = /^[0-9a-fA-F-]{36}$/
  if (!pid || !guidRegex.test(pid)) {
    toast('warn', 'Portfolio required', 'Please select a portfolio before importing.')
    return
  }

  isUploading.value = true
  serviceWarning.value = false
  lastImportSummary.value = null
  fixedIncomePreview.value = []

  try {
    if (type === 'transactions') {
      const parsed = await parseB3TradesToBrazilianStockRequests(files[0])
      const rows = parsed.map(({ portfolioId: _omit, ...r }) => r)
      if (!rows.length) { toast('warn', 'No rows found', 'We could not extract any transactions from the spreadsheet.'); return }

      toast('info', 'Uploading…', `Sending ${rows.length} transactions…`, 3000)
      const result = await PortfolioService.addBrazilianStocksBulk(pid, rows, 4)

      importedAssets.value = (result.ok ?? []).map(x => ({
        name: x.name, quantity: x.quantity, eventType: x.eventType, country: { code: 'br', name: 'Brazil' }
      }))

      const okCount = result.ok?.length ?? 0
      const failCount = result.fail?.length ?? 0
      if (okCount) toast('success', 'Imported', `Successfully imported ${okCount} ${okCount === 1 ? 'row' : 'rows'}.`, 3000)
      if (failCount) toast('warn', 'Some rows failed', `${failCount} ${failCount === 1 ? 'row' : 'rows'} could not be imported.`, 5000)

      // Fire-and-forget: sync BUY transactions to budget as Saving / Asset Building
      const buyRows = parsed.filter(r => r.eventType === 'BUY')
      if (buyRows.length) {
        recordBulk(buyRows.map(r => ({
          type: 'purchase' as const,
          amountBrl: r.quantity * r.purchasePrice,
          date: r.eventDate,
          description: r.ticker,
        })))
      }

      assetImportRef.value?.clearFile?.()
    } else {
      const parsed = await parseB3EventsSheet(files[0])

      // Preview equity "otherRows"
      importedEvents.value = (parsed.otherRows ?? []).map(r => ({
        product: r.rawTicker || r.produto || '', transactionType: r.movimentacao || ''
      }))

      // Preview FI
      fixedIncomePreview.value = (parsed.fixedIncomeRows ?? []).map(r => ({
        produto: r.produto, tipo: r.tipo, instituicao: r.instituicao, quantidade: r.quantidade, precoUnitario: r.precoUnitario
      }))

      const totalRows = (parsed.bonusRows?.length || 0) + (parsed.otherRows?.length || 0) + (parsed.fixedIncomeRows?.length || 0) + (parsed.fixedIncomeMaturityRows?.length || 0)
      if (!totalRows) { toast('warn', 'No rows found', 'We could not extract any events from the spreadsheet.'); return }

      // 1) Post fixed-income purchases first
      let fiOk = 0, fiFail = 0
      if (parsed.fixedIncomeRows?.length) {
        const fiBodies = parsed.fixedIncomeRows.map(r => toFixedIncomeRequest(pid, r))
        toast('info', 'Uploading fixed-income…', `Sending ${fiBodies.length} item${fiBodies.length === 1 ? '' : 's'}…`, 2500)
        const res = await postFixedIncomeBulk(fiBodies, 4)
        fiOk = res.ok; fiFail = res.fail
      }

      // 2) Post fixed-income maturity events (mark existing assets as ended)
      let fiMaturityOk = 0, fiMaturityFail = 0
      if (parsed.fixedIncomeMaturityRows?.length) {
        const maturityBodies = parsed.fixedIncomeMaturityRows.map(r => toMatureFixedIncomeRequest(pid, r))
        toast('info', 'Processing maturities…', `Processing ${maturityBodies.length} maturity event${maturityBodies.length === 1 ? '' : 's'}…`, 2500)
        const res = await postFixedIncomeMaturityBulk(maturityBodies, 4)
        fiMaturityOk = res.ok; fiMaturityFail = res.fail
      }

      // 3) Post bonus + other events via the service (bonus → /asset/brazilian-stock with broker=BVMF; others → events)
      toast('info', 'Uploading equity events…', `Sending ${(parsed.bonusRows?.length || 0) + (parsed.otherRows?.length || 0)} row(s)…`, 2500)
      const ev = await PortfolioService.importParsedB3Events(pid, parsed, { concurrency: 4 })

      lastImportSummary.value = {
        bonusCount: ev.bonusCount,
        otherCount: ev.otherCount,
        fixedIncomeCount: parsed.fixedIncomeRows?.length || 0,
        fixedIncomeMaturityCount: parsed.fixedIncomeMaturityRows?.length || 0,
        ok: ev.ok + fiOk + fiMaturityOk,
        fail: ev.fail + fiFail + fiMaturityFail
      }

      const totalOk = ev.ok + fiOk + fiMaturityOk
      const totalFail = ev.fail + fiFail + fiMaturityFail
      const okMsg = totalOk ? `Imported ${totalOk} row${totalOk === 1 ? '' : 's'} successfully.` : 'No rows imported.'
      const failMsg = totalFail ? ` ${totalFail} row${totalFail === 1 ? '' : 's'} failed.` : ''
      toast(totalFail ? 'warn' : 'success', 'Import finished', okMsg + failMsg, 6000)

      // Fire-and-forget: sync to budget
      const budgetItems: Array<{ type: 'purchase' | 'dividend'; amountBrl: number; date: string; description: string }> = []

      // FI purchases → Saving / Asset Building
      for (const r of parsed.fixedIncomeRows ?? []) {
        const amt = r.valorOperacao > 0 ? r.valorOperacao : r.quantidade * r.precoUnitario
        if (amt > 0) budgetItems.push({ type: 'purchase', amountBrl: amt, date: r.data, description: r.produto })
      }

      // Dividend/income events → Income / Investment Income
      const dividendKeywords = /dividendo|jcp|jscp|rendimento|juros s.*capital/i
      for (const r of parsed.otherRows ?? []) {
        if (dividendKeywords.test(r.movimentacao) && r.valorOperacao > 0) {
          budgetItems.push({ type: 'dividend', amountBrl: r.valorOperacao, date: r.data, description: r.rawTicker || r.produto })
        }
      }

      if (budgetItems.length) recordBulk(budgetItems)

      assetImportRef.value?.clearFile?.()
    }
  } catch (error) {
    console.error('[Import] import failed:', error)
    const { summary, detail } = toUserMessage(error)
    toast('error', summary, detail, 6000)
  } finally {
    isUploading.value = false
  }
}
</script>
