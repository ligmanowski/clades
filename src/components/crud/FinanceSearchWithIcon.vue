<template>
    <InputText
      v-model="inputValue"
      :placeholder="placeholder"
      class="w-full"
      :disabled="disabled"
    />
  </template>

  <script setup lang="ts">
  import { computed } from 'vue';

  const props = defineProps<{
    modelValue: string;
    placeholder?: string;
    disabled?: boolean;
  }>();
  const emit = defineEmits(['update:modelValue']);

  const inputValue = computed({
    get:  () => props.modelValue,
    set:  (val: string) => emit('update:modelValue', val)
  });
  </script>
