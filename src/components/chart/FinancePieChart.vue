<script setup lang="ts">
import Chart from 'primevue/chart'
import { computed, defineProps, onMounted, onUnmounted, ref } from 'vue'

interface PieChartData {
    labels: string[]
    values: number[]
    backgroundColors: string[]
}

const props = defineProps<{
    data: PieChartData
    doughnut?: boolean
}>()

// Determine chart type
const chartType = props.doughnut ? 'doughnut' : 'pie'

// Track whether the screen is narrow (<768px)
const isNarrow = ref(false)

function updateScreenSize() {
    isNarrow.value = window.innerWidth < 768
}

// Update isNarrow on mount and whenever the window resizes
onMounted(() => {
    updateScreenSize()
    window.addEventListener('resize', updateScreenSize)
})
onUnmounted(() => {
    window.removeEventListener('resize', updateScreenSize)
})

// Build legend items from props data
const legendItems = computed(() => {
    return props.data.labels.map((label, i) => {
        const value = props.data.values[i]
        if (!value) return null
        return {
            label,
            color: props.data.backgroundColors[i],
            pct: Number(value).toFixed(1),
        }
    }).filter(Boolean) as { label: string; color: string; pct: string }[]
})

// Chart options with built-in legend disabled
const chartOptions = computed(() => {
    return {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                display: false, // We render our own HTML legend
            },
            tooltip: {
                callbacks: {
                    label: (context: any) => {
                        return `${context.label}: ${Number(context.parsed).toFixed(2)}%`
                    },
                },
            },
        },
    }
})
</script>

<template>
    <div class="flex flex-col sm:flex-row items-center sm:items-start gap-2 w-full h-full">
        <!-- Chart -->
        <div class="flex-shrink-0" :class="isNarrow ? 'w-full h-[140px]' : 'w-[140px] h-[140px]'">
            <Chart :type="chartType" :data="{
                labels: props.data.labels,
                datasets: [
                    {
                        data: props.data.values,
                        backgroundColor: props.data.backgroundColors,
                    },
                ],
            }" :options="chartOptions" class="w-full h-full" />
        </div>
        <!-- Custom legend: one item per line, left-aligned -->
        <ul class="flex flex-col gap-1 list-none p-0 m-0">
            <li v-for="item in legendItems" :key="item.label" class="flex items-center gap-2 text-xs sm:text-sm leading-tight">
                <span class="inline-block w-3 h-3 rounded-sm flex-shrink-0" :style="{ backgroundColor: item.color }"></span>
                <span class="text-color">{{ item.label }}</span>
                <span class="text-muted-color">{{ item.pct }}%</span>
            </li>
        </ul>
    </div>
</template>

<style scoped>
/* No fixed widths here; let the parent container control sizing. */
</style>
