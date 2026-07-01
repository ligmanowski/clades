<template>
  <div class="flex items-center gap-1">
    <button
      v-for="star in 5"
      :key="star"
      type="button"
      class="p-0 rounded transition-all duration-150 hover:scale-110 focus:outline-none"
      @click="setValue(star)"
      :aria-label="`Set rating to ${star}`"
    >
      <i
        class="text-xl"
        :class="star <= modelValue ? 'pi pi-circle-fill text-primary' : 'pi pi-circle text-gray-300'"
      ></i>
    </button>
    <button
      v-if="modelValue > 0"
      type="button"
      class="ml-1 p-1 rounded text-gray-400 hover:text-red-500 transition-colors"
      @click="setValue(0)"
      v-tooltip.top="'Clear rating'"
      aria-label="Clear rating"
    >
      <i class="pi pi-times text-sm"></i>
    </button>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  modelValue: number
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: number): void
}>()

const setValue = (value: number) => {
  // If clicking the same value, clear it (toggle behavior)
  if (value === props.modelValue) {
    emit('update:modelValue', 0)
  } else {
    emit('update:modelValue', value)
  }
}
</script>
