<script setup lang="ts">
import ToggleSwitch from 'primevue/toggleswitch';
import { defineModel, defineProps } from 'vue';

const modelValue = defineModel<boolean>()
const props = defineProps<{
    label?: string
    tooltip?: string
    disabled?: boolean
}>()
</script>

<template>
    <div class="flex items-center gap-2">
        <span v-if="label" class="text-sm text-gray-700" v-tooltip="tooltip">
            {{ label }}
        </span>

        <ToggleSwitch :modelValue="modelValue" :disabled="props.disabled"
            @update:modelValue="$emit('update:modelValue', $event)" class="h-5 w-10" />
    </div>
</template>
