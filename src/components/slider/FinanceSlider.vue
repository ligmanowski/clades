<script setup lang="ts">
import Slider from 'primevue/slider'

const modelValue = defineModel<number>()
const props = defineProps<{
  min?: number
  max?: number
  step?: number
  disabled?: boolean
}>()
</script>

<template>
  <Slider
    v-model="modelValue"
    :min="props.min ?? 0"
    :max="props.max ?? 100"
    :step="props.step ?? 1"
    :disabled="props.disabled"
    class="w-full"
  />
</template>
