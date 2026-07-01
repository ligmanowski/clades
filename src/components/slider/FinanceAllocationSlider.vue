<template>
  <div class="w-full">
    <label class="block mb-1 text-sm font-medium text-gray-700 dark:text-white">{{ label }}</label>

    <div class="flex items-center gap-4">
      <Slider
        v-model="internalValue"
        :min="0"
        :max="100"
        :step="1"
        class="flex-1"
      />
      <span class="w-10 text-right text-sm font-semibold text-gray-800 dark:text-white">
        {{ displayValue }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import Slider from 'primevue/slider'
import { ref, watch, computed } from 'vue'

const props = defineProps<{
  modelValue: number
  label: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', v: number): void
}>()

/** clamp + round to int in [0,100] */
function asInt(v: unknown) {
  const n = Math.round(Number(v) || 0)
  return Math.min(100, Math.max(0, n))
}

const internalValue = ref(asInt(props.modelValue))

// keep local state synced with parent (rounded)
watch(
  () => props.modelValue,
  (v) => {
    const n = asInt(v)
    if (n !== internalValue.value) internalValue.value = n
  }
)

// whenever the slider moves, emit a rounded value immediately
watch(
  internalValue,
  (v) => {
    const n = asInt(v)
    if (n !== asInt(props.modelValue)) emit('update:modelValue', n)
  }
)

const displayValue = computed(() => asInt(internalValue.value))
</script>

<style scoped>
.p-slider {
  @apply w-full;
}
</style>
