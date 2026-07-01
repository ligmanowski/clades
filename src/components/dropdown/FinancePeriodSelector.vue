<template>
  <div class="space-y-1">
    <label class="text-base font-semibold text-color">{{ t('period-selector.label') }}</label>

    <div>
      <Select
        v-model="internalValue"
        :options="options"
        optionLabel="label"
        optionValue="value"
        class="w-full period-select"
        :disabled="disabled"
        @change="onChange"
      >
        <!-- Selected value -->
        <template #value="{ value, placeholder: ph }">
          <div v-if="value" class="flex flex-col gap-0.5 py-0.5">
            <div class="flex items-center gap-1.5">
              <span class="text-base font-semibold text-color">{{ findLabel(value) }}</span>
              <Tag
                :value="rangeTag(value)"
                :severity="rangeSeverity(value)"
                class="!text-xs !px-2 !py-0.5"
              />
            </div>
            <span class="text-xs text-muted-color">{{ dateRange(value) }}</span>
          </div>
          <span v-else class="text-base text-muted-color">{{ ph }}</span>
        </template>

        <!-- Options -->
        <template #option="{ option }">
          <div class="flex flex-col py-2 px-3 -mx-3 rounded-md hover:bg-surface-100">
            <div class="flex items-center gap-2">
              <span class="text-base font-semibold text-color">{{ option.label }}</span>
              <Tag
                :value="rangeTag(option.value)"
                :severity="rangeSeverity(option.value)"
                class="!text-xs !px-2 !py-0.5"
              />
            </div>
            <span class="mt-1 text-xs text-muted-color">{{ dateRange(option.value) }}</span>
          </div>
        </template>
      </Select>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Select from 'primevue/select'
import Tag from 'primevue/tag'

const { t } = useI18n()

const props = defineProps<{
  modelValue?: string
  options: { label: string; value: string }[]
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', v: string): void
  (e: 'change', v: string): void
}>()

const disabled = props.disabled === true
const internalValue = ref(props.modelValue ?? props.options[0]?.value ?? '')

const findLabel = (val: string) => {
  return props.options.find(o => o.value === val)?.label ?? val
}

/** Parse months from period value like '12m' */
const parseMonths = (val: string) => parseInt(val.replace('m', ''), 10) || 12

/** Range category tag */
const rangeTag = (val: string) => {
  const m = parseMonths(val)
  if (m <= 3) return t('period-selector.range-short')
  if (m <= 12) return t('period-selector.range-medium')
  return t('period-selector.range-long')
}

const rangeSeverity = (val: string): 'info' | 'warn' | 'success' => {
  const m = parseMonths(val)
  if (m <= 3) return 'info'
  if (m <= 12) return 'success'
  return 'warn'
}

/** Compute human-readable date range from period value */
const dateRange = (val: string) => {
  const m = parseMonths(val)
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth() - m + 1, 1)
  const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
  return `${fmt(start)} – ${fmt(now)}`
}

function onChange() {
  emit('update:modelValue', internalValue.value)
  emit('change', internalValue.value)
}

watch(() => props.modelValue, v => {
  if (v !== undefined && v !== internalValue.value) {
    internalValue.value = v
  }
})
</script>

<style scoped>
:deep(.period-select .p-select-label) {
  padding: 0.625rem 0.875rem;
  font-size: 1rem;
  min-height: 3.25rem;
  display: flex;
  align-items: center;
}

:deep(.period-select .p-select-dropdown) {
  width: 2.5rem;
}
</style>
