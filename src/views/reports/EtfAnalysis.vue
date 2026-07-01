<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import Dialog from 'primevue/dialog'
import { EtfService, type EtfComposition, type SyncEtfResponse, type EtfSectorWeight } from '@/services/EtfService'

const { t } = useI18n()

/* ---------- State ---------- */
const searchTicker = ref('')
const loading = ref(false)
const syncing = ref(false)
const error = ref<string | null>(null)
const syncMessage = ref<{ type: 'success' | 'warn' | 'error'; text: string } | null>(null)
const composition = ref<EtfComposition | null>(null)

// Sector editing
const editingSectors = ref(false)
const editedSectors = ref<EtfSectorWeight[]>([])
const savingSectors = ref(false)

/* ---------- Computed ---------- */
const hasData = computed(() => composition.value !== null)
const hasSectors = computed(() => (composition.value?.sectors?.length ?? 0) > 0)
const hasCountries = computed(() => (composition.value?.countries?.length ?? 0) > 0)
const hasHoldings = computed(() => (composition.value?.holdings?.length ?? 0) > 0)
const hasCompositionData = computed(() => hasSectors.value || hasCountries.value || hasHoldings.value)

const syncStatusClass = computed(() => {
  if (!composition.value?.syncStatus) return ''
  switch (composition.value.syncStatus) {
    case 'Success': return 'text-green-600'
    case 'Failed': return 'text-red-600'
    case 'Pending': return 'text-yellow-600'
    default: return ''
  }
})

const totalSectorWeight = computed(() => {
  return editedSectors.value.reduce((sum, s) => sum + (s.weight || 0), 0)
})

/* ---------- Methods ---------- */
async function searchEtf() {
  if (!searchTicker.value.trim()) return

  loading.value = true
  error.value = null
  syncMessage.value = null
  composition.value = null

  try {
    const ticker = searchTicker.value.trim().toUpperCase()
    let result = await EtfService.getComposition(ticker)

    // If no composition data exists, auto-sync
    const needsSync = !result.sectors?.length && !result.holdings?.length

    if (needsSync) {
      syncMessage.value = {
        type: 'warn',
        text: t('etf-analysis.auto-syncing')
      }

      // Auto-sync
      const syncResult = await EtfService.syncComposition(ticker)

      if (syncResult.success) {
        // Refresh composition data after successful sync
        result = await EtfService.getComposition(ticker)
        syncMessage.value = {
          type: 'success',
          text: t('etf-analysis.sync-success', { sectors: syncResult.sectorsCount, holdings: syncResult.holdingsCount })
        }
      } else {
        // Check if it's a rate limit error
        if (syncResult.rateLimit && !syncResult.rateLimit.canMakeRequest) {
          syncMessage.value = {
            type: 'warn',
            text: t('etf-analysis.rate-limit-exceeded', {
              today: syncResult.rateLimit.requestsToday,
              dailyLimit: syncResult.rateLimit.dailyLimit
            })
          }
        } else {
          // Translate known backend error messages
          const errorText = translateErrorMessage(syncResult.errorMessage) || t('etf-analysis.sync-failed')
          syncMessage.value = {
            type: 'error',
            text: errorText
          }
        }
      }
    }

    composition.value = result
  } catch (e: any) {
    console.error('[EtfAnalysis] Search error:', e)
    // Translate error message if it's a known pattern
    const translatedError = translateErrorMessage(e.message)
    error.value = translatedError || e.message || t('etf-analysis.error-loading')
  } finally {
    loading.value = false
  }
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(2)}%`
}

/**
 * Translates known backend error messages to current locale.
 */
function translateErrorMessage(errorMessage: string | null): string | null {
  if (!errorMessage) return null

  // Check for generic backend error (production hides details)
  if (errorMessage.includes('Something went wrong trying to complete request')) {
    return t('etf-analysis.server-error')
  }

  // Check for entity save errors
  if (errorMessage.includes('error occurred while saving the entity changes')) {
    return t('etf-analysis.server-error')
  }

  // Check for "no IndexCode" error pattern
  const noIndexCodeMatch = errorMessage.match(/Brazilian ETF (\w+) does not have an IndexCode set/)
  if (noIndexCodeMatch) {
    return t('etf-analysis.no-index-code', { ticker: noIndexCodeMatch[1] })
  }

  // Check for "Index composition not found" error
  const indexNotFoundMatch = errorMessage.match(/Index composition not found for (\w+)/)
  if (indexNotFoundMatch) {
    return t('etf-analysis.index-not-found', { indexCode: indexNotFoundMatch[1] })
  }

  // Return null to use default error message
  return null
}

/**
 * Translates sector name from English (database format) to current locale.
 * Uses sector-allocation.sectors translations.
 */
function translateSector(sectorName: string): string {
  if (!sectorName) return '-'

  // Convert sector name to translation key format (lowercase, hyphenated)
  // e.g., "Health Care" -> "health-care", "Consumer Discretionary" -> "consumer-discretionary"
  const key = sectorName.toLowerCase().replace(/\s+/g, '-')
  const translationKey = `sector-allocation.sectors.${key}`

  // Check if translation exists, otherwise return original
  const translated = t(translationKey)

  // vue-i18n returns the key if translation not found
  if (translated === translationKey || translated.startsWith('sector-allocation.sectors.')) {
    return sectorName
  }

  return translated
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '-'
  const date = new Date(dateStr)
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    searchEtf()
  }
}

async function forceSync() {
  const ticker = composition.value?.ticker || searchTicker.value.trim().toUpperCase()
  if (!ticker) return

  syncing.value = true
  syncMessage.value = null

  try {
    const result: SyncEtfResponse = await EtfService.syncComposition(ticker)

    if (result.success) {
      syncMessage.value = {
        type: 'success',
        text: t('etf-analysis.sync-success', { sectors: result.sectorsCount, holdings: result.holdingsCount })
      }
      // Refresh composition data after successful sync
      const refreshedResult = await EtfService.getComposition(ticker)
      composition.value = refreshedResult
    } else {
      // Check if it's a rate limit error
      if (result.rateLimit && !result.rateLimit.canMakeRequest) {
        syncMessage.value = {
          type: 'warn',
          text: t('etf-analysis.rate-limit-exceeded', {
            today: result.rateLimit.requestsToday,
            dailyLimit: result.rateLimit.dailyLimit
          })
        }
      } else {
        syncMessage.value = {
          type: 'error',
          text: result.errorMessage || t('etf-analysis.sync-failed')
        }
      }
    }
  } catch (e: any) {
    console.error('[EtfAnalysis] Sync error:', e)
    syncMessage.value = {
      type: 'error',
      text: e.message || t('etf-analysis.sync-failed')
    }
  } finally {
    syncing.value = false
  }
}

function openSectorEditor() {
  if (!composition.value) return
  editedSectors.value = JSON.parse(JSON.stringify(composition.value.sectors || []))
  editingSectors.value = true
}

function addSector() {
  editedSectors.value.push({ sector: '', weight: 0 })
}

function removeSector(index: number) {
  editedSectors.value.splice(index, 1)
}

async function saveSectors() {
  if (!composition.value?.assetId) return

  // Validate
  const invalidSectors = editedSectors.value.filter(s => !s.sector.trim())
  if (invalidSectors.length > 0) {
    syncMessage.value = {
      type: 'error',
      text: t('etf-analysis.sector-name-required')
    }
    return
  }

  savingSectors.value = true

  try {
    await EtfService.updateComposition(composition.value.assetId, {
      sectors: editedSectors.value
    })

    syncMessage.value = {
      type: 'success',
      text: t('etf-analysis.sectors-saved')
    }

    editingSectors.value = false

    // Refresh data
    const ticker = composition.value.ticker
    const refreshedResult = await EtfService.getComposition(ticker)
    composition.value = refreshedResult
  } catch (e: any) {
    console.error('[EtfAnalysis] Save sectors error:', e)
    syncMessage.value = {
      type: 'error',
      text: e.message || t('etf-analysis.save-failed')
    }
  } finally {
    savingSectors.value = false
  }
}
</script>

<template>
  <div class="p-4 space-y-4">
    <!-- Title -->
    <h1 class="text-2xl font-semibold">{{ t('etf-analysis.title') }}</h1>
    <p class="text-color-secondary">{{ t('etf-analysis.description') }}</p>

    <!-- Search -->
    <div class="flex gap-2 items-center flex-wrap">
      <InputText
        v-model="searchTicker"
        :placeholder="t('etf-analysis.search-placeholder')"
        class="w-64"
        @keydown="handleKeydown"
      />
      <Button
        :label="t('etf-analysis.search')"
        icon="pi pi-search"
        :loading="loading"
        @click="searchEtf"
      />
      <Button
        v-if="hasData"
        :label="t('etf-analysis.force-sync')"
        icon="pi pi-refresh"
        severity="secondary"
        :loading="syncing"
        @click="forceSync"
        v-tooltip.bottom="t('etf-analysis.force-sync-tooltip')"
      />
    </div>

    <!-- Sync Message -->
    <Message v-if="syncMessage" :severity="syncMessage.type" :closable="true" @close="syncMessage = null">
      {{ syncMessage.text }}
    </Message>

    <!-- Loading -->
    <div v-if="loading" class="flex justify-center py-8">
      <ProgressSpinner />
    </div>

    <!-- Error -->
    <Message v-if="error" severity="error" :closable="false">
      {{ error }}
    </Message>

    <!-- No data message -->
    <div v-if="!loading && !error && !hasData && searchTicker" class="text-center py-8">
      <i class="pi pi-search text-4xl text-color-secondary"></i>
      <p class="mt-2 text-color-secondary">{{ t('etf-analysis.no-results') }}</p>
    </div>

    <!-- Results -->
    <div v-if="hasData && composition" class="space-y-6">
      <!-- ETF Info Card -->
      <Card>
        <template #title>
          <span class="text-xl font-bold">{{ composition.ticker }}</span>
        </template>
        <template #subtitle>
          {{ composition.assetName || '-' }}
        </template>
        <template #content>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <span class="text-color-secondary text-sm">{{ t('etf-analysis.last-sync') }}</span>
              <p class="font-semibold">{{ formatDate(composition.lastSyncAt) }}</p>
            </div>
            <div>
              <span class="text-color-secondary text-sm">{{ t('etf-analysis.sync-status') }}</span>
              <p class="font-semibold" :class="syncStatusClass">
                {{ composition.syncStatus || t('etf-analysis.never-synced') }}
              </p>
            </div>
          </div>
        </template>
      </Card>

      <!-- No composition data -->
      <Message v-if="!hasCompositionData" severity="info" :closable="false">
        {{ t('etf-analysis.no-composition-data') }}
      </Message>

      <!-- Sector Weights -->
      <Card v-if="hasSectors || hasData">
        <template #title>
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i class="pi pi-chart-pie text-primary"></i>
              {{ t('etf-analysis.sector-weights') }}
            </div>
            <Button
              :label="t('etf-analysis.edit-sectors')"
              icon="pi pi-pencil"
              size="small"
              severity="secondary"
              text
              @click="openSectorEditor"
            />
          </div>
        </template>
        <template #content>
          <div v-if="!hasSectors" class="text-center py-4 text-color-secondary">
            <i class="pi pi-info-circle mr-2"></i>
            {{ t('etf-analysis.no-sectors') }}
          </div>
          <DataTable
            v-else
            :value="composition.sectors"
            stripedRows
            responsiveLayout="scroll"
            class="p-datatable-sm"
          >
            <Column field="sector" :header="t('etf-analysis.sector')" sortable>
              <template #body="{ data }">
                <span class="font-semibold">{{ translateSector(data.sector) }}</span>
              </template>
            </Column>
            <Column field="weight" :header="t('etf-analysis.weight')" sortable style="width: 150px">
              <template #body="{ data }">
                <div class="flex items-center gap-2">
                  <div class="flex-1 bg-surface-200 dark:bg-surface-700 rounded h-2">
                    <div
                      class="bg-primary rounded h-2"
                      :style="{ width: `${data.weight * 100}%` }"
                    ></div>
                  </div>
                  <span class="text-sm font-mono w-16 text-right">{{ formatPercent(data.weight) }}</span>
                </div>
              </template>
            </Column>
          </DataTable>
        </template>
      </Card>

      <!-- Country Weights -->
      <Card v-if="hasCountries">
        <template #title>
          <div class="flex items-center gap-2">
            <i class="pi pi-globe text-primary"></i>
            {{ t('etf-analysis.country-weights') }}
          </div>
        </template>
        <template #content>
          <DataTable
            :value="composition.countries"
            stripedRows
            responsiveLayout="scroll"
            class="p-datatable-sm"
          >
            <Column field="country" :header="t('etf-analysis.country')" sortable>
              <template #body="{ data }">
                <span class="font-semibold">{{ data.country }}</span>
              </template>
            </Column>
            <Column field="weight" :header="t('etf-analysis.weight')" sortable style="width: 150px">
              <template #body="{ data }">
                <div class="flex items-center gap-2">
                  <div class="flex-1 bg-surface-200 dark:bg-surface-700 rounded h-2">
                    <div
                      class="bg-blue-500 rounded h-2"
                      :style="{ width: `${data.weight * 100}%` }"
                    ></div>
                  </div>
                  <span class="text-sm font-mono w-16 text-right">{{ formatPercent(data.weight) }}</span>
                </div>
              </template>
            </Column>
          </DataTable>
        </template>
      </Card>

      <!-- Holdings -->
      <Card v-if="hasHoldings">
        <template #title>
          <div class="flex items-center gap-2">
            <i class="pi pi-list text-primary"></i>
            {{ t('etf-analysis.holdings') }}
            <span class="text-sm text-color-secondary">({{ composition.holdings.length }})</span>
          </div>
        </template>
        <template #content>
          <DataTable
            :value="composition.holdings"
            stripedRows
            paginator
            :rows="20"
            :rowsPerPageOptions="[10, 20, 50]"
            responsiveLayout="scroll"
            class="p-datatable-sm"
            sortField="weight"
            :sortOrder="-1"
          >
            <Column field="ticker" :header="t('etf-analysis.ticker')" sortable style="width: 120px">
              <template #body="{ data }">
                <span class="font-mono font-semibold">{{ data.ticker }}</span>
              </template>
            </Column>
            <Column field="name" :header="t('etf-analysis.name')" sortable>
              <template #body="{ data }">
                {{ data.name || '-' }}
              </template>
            </Column>
            <Column field="weight" :header="t('etf-analysis.weight')" sortable style="width: 150px">
              <template #body="{ data }">
                <div class="flex items-center gap-2">
                  <div class="flex-1 bg-surface-200 dark:bg-surface-700 rounded h-2">
                    <div
                      class="bg-green-500 rounded h-2"
                      :style="{ width: `${Math.min(data.weight * 100, 100)}%` }"
                    ></div>
                  </div>
                  <span class="text-sm font-mono w-16 text-right">{{ formatPercent(data.weight) }}</span>
                </div>
              </template>
            </Column>
          </DataTable>
        </template>
      </Card>
    </div>

    <!-- Sector Editor Dialog -->
    <Dialog
      v-model:visible="editingSectors"
      :header="t('etf-analysis.edit-sectors-title')"
      :style="{ width: '600px' }"
      :modal="true"
    >
      <div class="space-y-4">
        <div v-for="(sector, index) in editedSectors" :key="index" class="flex gap-2 items-center">
          <InputText
            v-model="sector.sector"
            :placeholder="t('etf-analysis.sector-name')"
            class="flex-1"
          />
          <InputNumber
            v-model="sector.weight"
            :min="0"
            :max="1"
            :minFractionDigits="4"
            :maxFractionDigits="4"
            :step="0.01"
            class="w-32"
            :placeholder="t('etf-analysis.weight')"
          />
          <span class="text-sm text-color-secondary w-16">{{ formatPercent(sector.weight || 0) }}</span>
          <Button
            icon="pi pi-trash"
            severity="danger"
            text
            rounded
            @click="removeSector(index)"
          />
        </div>

        <Button
          :label="t('etf-analysis.add-sector')"
          icon="pi pi-plus"
          severity="secondary"
          text
          @click="addSector"
        />

        <div class="flex justify-between items-center pt-4 border-t">
          <span :class="{ 'text-red-500': Math.abs(totalSectorWeight - 1) > 0.01 }">
            {{ t('etf-analysis.total') }}: {{ formatPercent(totalSectorWeight) }}
          </span>
          <div class="flex gap-2">
            <Button
              :label="t('common.cancel')"
              severity="secondary"
              @click="editingSectors = false"
            />
            <Button
              :label="t('common.save')"
              :loading="savingSectors"
              @click="saveSectors"
            />
          </div>
        </div>
      </div>
    </Dialog>
  </div>
</template>
