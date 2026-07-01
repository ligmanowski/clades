<template>
  <div class="space-y-2">
    <!-- Label -->
    <label class="text-sm md:text-base font-semibold text-gray-800">Farm Area Type</label>

    <!-- Loading: spinner + message -->
    <div v-if="loading" class="flex items-center gap-3 h-10">
      <ProgressSpinner
        style="width: 1.5rem; height: 1.5rem"
        strokeWidth="8"
        fill="transparent"
        animationDuration=".6s"
      />
      <span class="text-sm text-gray-600">Loading farm area types…</span>
    </div>

    <!-- Error with retry -->
    <div
      v-else-if="errorMessage"
      class="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
    >
      <span class="pr-3">{{ errorMessage }}</span>
      <button
        type="button"
        class="inline-flex items-center gap-2 rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs text-red-700 hover:bg-red-100 disabled:opacity-60 disabled:cursor-not-allowed"
        @click="loadFarmAreaTypes"
        :disabled="loading"
      >
        <span>Retry</span>
      </button>
    </div>

    <!-- Selector -->
    <Select
      v-else
      v-model="internalSelectedId"
      :options="options"
      optionLabel="name"
      optionValue="id"
      filter
      :placeholder="placeholder"
      class="w-full md:w-96"
      :disabled="disabled"
      @change="onChange"
    >
      <!-- Selected value -->
      <template #value="{ value, placeholder: ph }">
        <div v-if="value" class="flex items-center">
          <span class="font-semibold text-gray-900">{{ findName(value) }}</span>
        </div>
        <span v-else>{{ ph }}</span>
      </template>

      <!-- Options -->
      <template #option="{ option }">
        <div class="flex flex-col">
          <div class="font-semibold text-gray-900">{{ option.name }}</div>
          <div v-if="option.description" class="text-sm text-gray-600">{{ option.description }}</div>
        </div>
      </template>
    </Select>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import Select from 'primevue/select'
import ProgressSpinner from 'primevue/progressspinner'
import { FarmAreaTypeService, type FarmAreaType } from '@/services/FarmAreaTypeService'

/** Props */
const props = defineProps<{
  modelValue?: string | null
  placeholder?: string
  disabled?: boolean
  autoSelectFirst?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', v: string | null): void
  (e: 'change', v: string | null): void
  (e: 'loaded', count: number): void
}>()

const placeholder = props.placeholder ?? 'Select a farm area type'
const disabled = props.disabled === true
const autoSelectFirst = props.autoSelectFirst !== false

/** State */
const loading = ref(false)
const errorMessage = ref<string | null>(null)
const options = ref<FarmAreaType[]>([])
const internalSelectedId = ref<string | null>(props.modelValue ?? null)

/** Load farm area types */
const loadFarmAreaTypes = async () => {
  loading.value = true
  errorMessage.value = null
  try {
    const list = await FarmAreaTypeService.queryFarmAreaTypes()
    const safe = Array.isArray(list) ? list : []
    options.value = safe

    // Auto-pick if just one and nothing selected
    if (!internalSelectedId.value && autoSelectFirst && options.value.length === 1) {
      internalSelectedId.value = options.value[0].id
      emit('update:modelValue', internalSelectedId.value)
      emit('change', internalSelectedId.value)
    }

    emit('loaded', options.value.length)
  } catch (e: any) {
    console.error('[FarmAreaTypeSelector] load error:', e)
    const status = e?.response?.status
    if (status === 503) errorMessage.value = 'Service unavailable. Please try again shortly.'
    else if (status === 401) errorMessage.value = 'Sign-in required. Please sign in again.'
    else errorMessage.value = 'Unable to load farm area types.'
  } finally {
    loading.value = false
  }
}

/** Helpers for slots */
const findName = (id: string | null) => {
  if (!id) return ''
  const item = options.value.find(x => x.id === id)
  return item ? item.name : ''
}

/** Change handler */
const onChange = () => {
  emit('update:modelValue', internalSelectedId.value ?? null)
  emit('change', internalSelectedId.value ?? null)
}

/** Sync with external v-model */
watch(() => props.modelValue, v => {
  if (v !== undefined && v !== internalSelectedId.value) {
    internalSelectedId.value = v
  }
})

onMounted(loadFarmAreaTypes)
</script>
