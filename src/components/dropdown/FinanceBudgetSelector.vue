<template>
  <div class="space-y-1">
    <label class="text-base font-semibold text-color">{{ t('budget-selector.label') }}</label>

    <div v-if="loading" class="flex items-center gap-3 h-12">
      <ProgressSpinner
        style="width: 1.5rem; height: 1.5rem"
        strokeWidth="8"
        fill="transparent"
        animationDuration=".6s"
      />
      <span class="text-base text-muted-color">{{ t('budget-selector.loading') }}</span>
    </div>

    <div v-else-if="errorMessage" class="text-base text-red-600">{{ errorMessage }}</div>

    <div v-else>
      <Select
        v-model="internalSelectedId"
        :options="options"
        optionLabel="name"
        optionValue="id"
        :placeholder="t('budget-selector.select')"
        class="w-full budget-select"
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
                :value="t('budget-selector.shared-badge')"
                severity="info"
                class="!text-xs !px-1.5 !py-0.5"
              />
            </div>
            <div class="flex flex-wrap gap-1.5">
              <Tag
                v-if="findIsShared(value) && findAccessLevel(value)"
                :value="findAccessLevel(value) === 'Write' ? t('budget-selector.access-write') : t('budget-selector.access-read')"
                :severity="findAccessLevel(value) === 'Write' ? 'success' : 'warn'"
                class="!text-xs !px-2 !py-0.5"
              />
              <Tag
                v-if="!findIsShared(value)"
                :value="t('budget-selector.personal')"
                severity="secondary"
                class="!text-xs !px-2 !py-0.5"
              />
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
                :value="t('budget-selector.shared-badge')"
                severity="info"
                class="!text-xs !px-1.5 !py-0.5"
              />
            </div>
            <div v-if="option.isShared" class="mt-1.5 flex flex-wrap gap-1.5">
              <Tag
                v-if="option.accessLevel"
                :value="option.accessLevel === 'Write' ? t('budget-selector.access-write') : t('budget-selector.access-read')"
                :severity="option.accessLevel === 'Write' ? 'success' : 'warn'"
                class="!text-xs !px-2 !py-0.5"
              />
              <span v-if="option.ownerEmail" class="text-xs text-muted-color">
                {{ t('budget-selector.owner-prefix') }} {{ option.ownerEmail }}
              </span>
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
import type { Budget } from '@/services/BudgetService'
import { UseBudgetSelection } from '@/composables/UseBudgetSelection'

const { t } = useI18n()

const props = defineProps<{
  modelValue?: string | null
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', v: string | null): void
  (e: 'change', v: string | null): void
  (e: 'loaded', budgets: Budget[]): void
}>()

const bs = UseBudgetSelection()
const loading = computed(() => bs.loading.value)
const errorMessage = ref<string | null>(null)
const options = computed(() => bs.budgets.value)
const internalSelectedId = ref<string | null>(props.modelValue ?? null)
const disabled = props.disabled === true

async function loadBudgets() {
  errorMessage.value = null
  try {
    await bs.whenReady()

    // Sync global selection → local if nothing selected locally
    if (!internalSelectedId.value && bs.selectedId.value) {
      internalSelectedId.value = bs.selectedId.value
      emit('update:modelValue', internalSelectedId.value)
      emit('change', internalSelectedId.value)
    }
    // Auto-select first if nothing selected anywhere
    if (!internalSelectedId.value && options.value.length > 0) {
      internalSelectedId.value = options.value[0].id
      bs.selectedId.value = internalSelectedId.value
      emit('update:modelValue', internalSelectedId.value)
      emit('change', internalSelectedId.value)
    }

    emit('loaded', options.value as Budget[])
  } catch (e: any) {
    console.error('[FinanceBudgetSelector] load error:', e)
    errorMessage.value = t('budget-selector.error-load')
  }
}

/** Helpers for slots */
const findName = (id: string | null) => {
  if (!id) return ''
  return options.value.find(x => x.id === id)?.name ?? ''
}
const findIsShared = (id: string | null) => {
  if (!id) return false
  return options.value.find(x => x.id === id)?.isShared === true
}
const findAccessLevel = (id: string | null) => {
  if (!id) return null
  return options.value.find(x => x.id === id)?.accessLevel ?? null
}

function onChange() {
  // Sync local selection → global composable
  bs.selectedId.value = internalSelectedId.value
  emit('update:modelValue', internalSelectedId.value ?? null)
  emit('change', internalSelectedId.value ?? null)
}

watch(() => props.modelValue, v => {
  if (v !== undefined && v !== internalSelectedId.value) {
    internalSelectedId.value = v
    bs.selectedId.value = v
  }
})

onMounted(loadBudgets)
</script>

<style scoped>
:deep(.budget-select .p-select-label) {
  padding: 0.625rem 0.875rem;
  font-size: 1rem;
  min-height: 3.25rem;
  display: flex;
  align-items: center;
}

:deep(.budget-select .p-select-dropdown) {
  width: 2.5rem;
}
</style>
