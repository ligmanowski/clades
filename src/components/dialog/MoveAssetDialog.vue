<template>
  <Dialog
    v-model:visible="visible"
    :header="t('move-asset.title')"
    modal
    :style="{ width: '28rem' }"
    :closable="!loading"
    :closeOnEscape="!loading"
  >
    <div class="space-y-4">
      <!-- Asset info -->
      <div class="p-3 bg-surface-100 dark:bg-surface-800 rounded-lg">
        <div class="text-sm text-muted-color">{{ t('move-asset.asset') }}</div>
        <div class="font-semibold text-lg">{{ assetTicker }}</div>
        <div v-if="assetName && assetName !== assetTicker" class="text-sm text-muted-color">{{ assetName }}</div>
      </div>

      <!-- Target portfolio selector -->
      <div>
        <label class="block text-sm font-medium mb-2">{{ t('move-asset.target-portfolio') }}</label>
        <Select
          v-model="targetPortfolioId"
          :options="availablePortfolios"
          optionLabel="name"
          optionValue="id"
          filter
          :placeholder="t('move-asset.select-portfolio')"
          class="w-full"
          :disabled="loading || portfoliosLoading"
          :loading="portfoliosLoading"
        >
          <template #option="{ option }">
            <div class="flex items-center gap-2">
              <span class="font-semibold">{{ option.name }}</span>
              <span v-if="option.id === sourcePortfolioId" class="text-xs text-muted-color">({{ t('move-asset.current') }})</span>
            </div>
          </template>
        </Select>
      </div>

      <!-- Warning -->
      <div class="p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
        <div class="flex items-start gap-2">
          <i class="pi pi-exclamation-triangle text-yellow-600 dark:text-yellow-400 mt-0.5"></i>
          <div class="text-sm text-yellow-800 dark:text-yellow-200">
            {{ t('move-asset.warning') }}
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <Button
          :label="t('move-asset.cancel')"
          text
          :disabled="loading"
          @click="onCancel"
        />
        <Button
          :label="t('move-asset.confirm')"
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
import { PortfolioService, type PortfolioInformation, type MoveAssetRequest } from '@/services/PortfolioService'

const { t } = useI18n()

const props = defineProps<{
  modelValue: boolean
  assetTicker: string
  assetName?: string
  assetType: 'brazilian-stock' | 'american-stock' | 'fixed-income' | 'fii' | 'reit'
  sourcePortfolioId: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'moved', result: { ticker: string; targetPortfolioId: string; targetPortfolioName: string }): void
  (e: 'error', error: string): void
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v)
})

const loading = ref(false)
const portfoliosLoading = ref(false)
const portfolios = ref<PortfolioInformation[]>([])
const targetPortfolioId = ref<string | null>(null)

// Filter out current portfolio from options
const availablePortfolios = computed(() =>
  portfolios.value.filter(p => p.id !== props.sourcePortfolioId)
)

const canConfirm = computed(() =>
  targetPortfolioId.value &&
  targetPortfolioId.value !== props.sourcePortfolioId &&
  !loading.value
)

async function loadPortfolios() {
  portfoliosLoading.value = true
  try {
    portfolios.value = await PortfolioService.getPortfolioInformation()
  } catch (e) {
    console.error('[MoveAssetDialog] Failed to load portfolios:', e)
    portfolios.value = []
  } finally {
    portfoliosLoading.value = false
  }
}

function onCancel() {
  visible.value = false
  targetPortfolioId.value = null
}

async function onConfirm() {
  if (!targetPortfolioId.value || !props.sourcePortfolioId) return

  loading.value = true
  try {
    const request: MoveAssetRequest = {
      assetIdentifier: props.assetTicker,
      assetType: props.assetType,
      sourcePortfolioId: props.sourcePortfolioId,
      targetPortfolioId: targetPortfolioId.value
    }

    const result = await PortfolioService.moveAsset(request)

    if (result.success) {
      const targetPortfolio = portfolios.value.find(p => p.id === targetPortfolioId.value)
      emit('moved', {
        ticker: props.assetTicker,
        targetPortfolioId: targetPortfolioId.value,
        targetPortfolioName: targetPortfolio?.name || ''
      })
      visible.value = false
      targetPortfolioId.value = null
    } else {
      emit('error', result.message || t('move-asset.error-generic'))
    }
  } catch (e: any) {
    console.error('[MoveAssetDialog] Move failed:', e)
    emit('error', e?.message || t('move-asset.error-generic'))
  } finally {
    loading.value = false
  }
}

// Reset when dialog opens
watch(() => props.modelValue, (newVal) => {
  if (newVal) {
    targetPortfolioId.value = null
    loadPortfolios()
  }
})

onMounted(() => {
  if (props.modelValue) {
    loadPortfolios()
  }
})
</script>
