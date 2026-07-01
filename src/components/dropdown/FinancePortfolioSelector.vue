<template>
  <div class="space-y-1">
    <!-- Label -->
    <label class="text-base font-semibold text-color">{{ t('portfolio-selector.label') }}</label>

    <!-- Loading: spinner + message -->
    <div v-if="loading" class="flex items-center gap-3 h-12">
      <ProgressSpinner
        style="width: 1.5rem; height: 1.5rem"
        strokeWidth="8"
        fill="transparent"
        animationDuration=".6s"
      />
      <span class="text-base text-muted-color">{{ t('portfolio-selector.loading') }}</span>
    </div>

    <!-- Error with retry -->
    <div
      v-else-if="errorMessage"
      class="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-base text-red-800"
    >
      <span class="pr-3">{{ errorMessage }}</span>
      <button
        type="button"
        class="inline-flex items-center gap-2 rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm text-red-700 hover:bg-red-100 disabled:opacity-60 disabled:cursor-not-allowed"
        @click="loadPortfolios"
        :disabled="loading"
      >
        <span>{{ t('portfolio-selector.retry') }}</span>
      </button>
    </div>

    <!-- Selector -->
    <div v-else>
      <Select
        v-model="internalSelectedId"
        :options="options"
        optionLabel="name"
        optionValue="id"
        filter
        :placeholder="placeholderText"
        class="w-full portfolio-select"
        :disabled="disabled"
        @change="onChange"
      >
        <!-- Selected value -->
        <template #value="{ value, placeholder: ph }">
          <div v-if="value" class="flex flex-col gap-0.5 py-0.5">
            <div class="flex items-center gap-1.5">
              <span class="text-base font-semibold" :class="findIsShared(value) ? 'text-blue-700' : 'text-color'">{{ findName(value) }}</span>
              <Tag
                v-if="findIsShared(value)"
                :value="t('portfolio-selector.shared-badge')"
                severity="info"
                class="!text-xs !px-1.5 !py-0.5"
              />
            </div>
            <div class="flex flex-wrap gap-1.5">
              <Tag
                v-for="tag in findTokens(value)"
                :key="tag"
                :value="tag"
                severity="success"
                class="!text-xs !px-2 !py-0.5"
              />
              <span v-if="!findTokens(value).length" class="text-xs text-muted-color">&nbsp;</span>
            </div>
          </div>
          <span v-else class="text-base text-muted-color">{{ ph }}</span>
        </template>

        <!-- Options -->
        <template #option="{ option }">
          <div
            class="flex flex-col py-2 px-3 -mx-3 rounded-md"
            :class="option.isShared ? 'bg-blue-50' : 'hover:bg-surface-100'"
          >
            <div class="flex items-center gap-2">
              <span class="text-base font-semibold" :class="option.isShared ? 'text-blue-700' : 'text-color'">{{ option.name }}</span>
              <Tag
                v-if="option.isShared"
                :value="t('portfolio-selector.shared-badge')"
                severity="info"
                class="!text-xs !px-1.5 !py-0.5"
              />
            </div>
            <div v-if="option._tokens.length" class="mt-1.5 flex flex-wrap gap-1.5">
              <Tag
                v-for="tag in option._tokens"
                :key="tag"
                :value="tag"
                severity="success"
                class="!text-xs !px-2 !py-0.5"
              />
            </div>
          </div>
        </template>
      </Select>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import ProgressSpinner from 'primevue/progressspinner'
import { PortfolioService, type PortfolioInformation } from '@/services/PortfolioService'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'

const { t } = useI18n()

/** Props */
const props = defineProps<{
  modelValue?: string | null
  placeholder?: string
  disabled?: boolean
  /** If true and exactly one portfolio is found, auto-select it (default: true). */
  autoSelectFirst?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', v: string | null): void
  (e: 'change', v: string | null): void
  (e: 'loaded', count: number): void
}>()

const placeholderText = computed(() => props.placeholder ?? t('portfolio-selector.select'))
const disabled = props.disabled === true
const autoSelectFirst = props.autoSelectFirst !== false

/** State */
const loading = ref(false)
const errorMessage = ref<string | null>(null)
type Opt = PortfolioInformation & { _tokens: string[] }
const options = ref<Opt[]>([])

/** Global selection sync */
const { selectedId } = UsePortfolioSelection()
const internalSelectedId = ref<string | null>(props.modelValue ?? selectedId.value ?? null)

/** Tokenizer: split by commas and/or whitespace */
const tokenize = (raw?: string | null) =>
  (raw ?? '')
    .split(/[,\s]+/g)
    .map(s => s.trim())
    .filter(Boolean)

/** Load portfolios */
const loadPortfolios = async () => {
  loading.value = true
  errorMessage.value = null
  try {
    const list = await PortfolioService.getPortfolioInformation()
    const safe = Array.isArray(list) ? list : []
    options.value = safe.map(p => ({
      ...p,
      _tokens: tokenize(p.tags),
    }))

    // Auto-pick if just one and nothing selected
    if (!internalSelectedId.value && autoSelectFirst && options.value.length === 1) {
      internalSelectedId.value = options.value[0].id
      selectedId.value = options.value[0].id
      emit('update:modelValue', internalSelectedId.value)
      emit('change', internalSelectedId.value)
    }

    emit('loaded', options.value.length)
  } catch (e: any) {
    console.error('[FinancePortfolioSelector] load error:', e)
    const status = e?.response?.status
    if (status === 503) errorMessage.value = t('portfolio-selector.error-unavailable')
    else if (status === 401) errorMessage.value = t('portfolio-selector.error-signin')
    else errorMessage.value = t('portfolio-selector.error-load')
  } finally {
    loading.value = false
  }
}

/** Helpers for slots */
const findName = (id: string | null) => {
  if (!id) return ''
  const p = options.value.find(x => x.id === id)
  return p ? p.name : ''
}
const findTokens = (id: string | null) => {
  if (!id) return []
  const p = options.value.find(x => x.id === id)
  return p ? p._tokens : []
}
const findIsShared = (id: string | null) => {
  if (!id) return false
  const p = options.value.find(x => x.id === id)
  return p?.isShared === true
}

/** Change handler */
const onChange = () => {
  selectedId.value = internalSelectedId.value ?? null
  emit('update:modelValue', internalSelectedId.value ?? null)
  emit('change', internalSelectedId.value ?? null)
}

/** Sync with external v-model and global composable */
watch(() => props.modelValue, v => {
  if (v !== undefined && v !== internalSelectedId.value) {
    internalSelectedId.value = v
    selectedId.value = v
  }
})
watch(() => selectedId.value, v => {
  if (v !== internalSelectedId.value) {
    internalSelectedId.value = v
    emit('update:modelValue', v)
    emit('change', v)
  }
})

onMounted(loadPortfolios)
</script>

<style scoped>
/* Increase select height and padding for better touch targets */
:deep(.portfolio-select .p-select-label) {
  padding: 0.625rem 0.875rem;
  font-size: 1rem;
}

:deep(.portfolio-select .p-select-dropdown) {
  width: 2.5rem;
}
</style>
