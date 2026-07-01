<template>
    <div class="finance-stepper w-full max-w-3xl mx-auto my-4 relative">
        <!-- Horizontal line behind the circles -->
        <div class="absolute top-1/2 w-full border-t -z-0" :style="{ borderColor: 'var(--surface-border)' }"></div>

        <!-- Step circles spaced evenly -->
        <div class="flex justify-between relative z-10">
            <div v-for="(step, index) in steps" :key="index" class="flex flex-col items-center cursor-pointer"
                @click="onStepClick(index)">
                <!-- Circle with icon or number -->
                <div class="flex items-center justify-center w-12 h-12 bg-white border-2 rounded-full transition-colors duration-300"
                    :class="{
                        'step-active': index <= modelValue,
                        'step-inactive': index > modelValue
                    }" :style="{ backgroundColor: 'var(--surface-card)' }">
                    <!-- If step.icon is defined, show that icon; otherwise show a number -->
                    <i v-if="step.icon" :class="step.icon"></i>
                    <span v-else>{{ index + 1 }}</span>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { defineEmits, defineProps } from 'vue';

interface StepItem {
    label: string
    icon?: string
}

const props = defineProps<{
    modelValue: number
    steps: StepItem[]
}>()

const emit = defineEmits(['update:modelValue'])

function onStepClick(index: number) {
    // If you want clickable steps:
    emit('update:modelValue', index)
}
</script>

<style scoped>
.finance-stepper {
    padding: 1rem 0;
}

/* Active step uses primevue's primary color */
.step-active {
    border-color: var(--primary-color) !important;
    color: var(--primary-color) !important;
}

/* Inactive step uses primevue's text color secondary */
.step-inactive {
    border-color: var(--text-color-secondary) !important;
    color: var(--text-color-secondary) !important;
}
</style>
