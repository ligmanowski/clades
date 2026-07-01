<template>
    <div>
        <label class="block mb-1 text-sm font-semibold text-gray-700 dark:text-white">Total Allocation</label>
        <ProgressBar :value="value" :showValue="true" :style="`height: 1.5rem;`" :class="[
            value === 100 ? 'p-progress-success' :
                value < 100 ? 'p-progress-warning' :
                    'p-progress-danger'
        ]">
            <span class="text-sm font-bold" :class="{
                'text-green-700': value === 100,
                'text-yellow-800': value < 100,
                'text-red-700': value > 100
            }">
                {{ value }}%
            </span>
        </ProgressBar>
    </div>
</template>

<script setup lang="ts">
import ProgressBar from 'primevue/progressbar';

const props = defineProps<{
    value: number
}>()
</script>

<style scoped>
.p-progress-success .p-progressbar-value {
    @apply bg-green-500;
}

.p-progress-warning .p-progressbar-value {
    @apply bg-yellow-400;
}

.p-progress-danger .p-progressbar-value {
    @apply bg-red-500;
}
</style>
