<script setup lang="ts">
import Chart from 'primevue/chart';
import { computed, defineProps } from 'vue';

interface BarChartData {
    labels: string[];
    datasets: Array<{
        label: string;
        data: number[];
        backgroundColor?: string;
    }>;
}

const props = defineProps<{
    data: BarChartData;
    stacked?: boolean;
}>();

// Filter the data to only include labels that have at least one value > 0
const filteredData = computed(() => {
    const newLabels: string[] = [];
    const newDatasets = props.data.datasets.map(dataset => ({
        ...dataset,
        data: []
    }));

    props.data.labels.forEach((label, index) => {
        // Check if any dataset has a positive value at this index
        const hasPositive = props.data.datasets.some(dataset => dataset.data[index] > 0);
        if (hasPositive) {
            newLabels.push(label);
            props.data.datasets.forEach((dataset, dsIndex) => {
                newDatasets[dsIndex].data.push(dataset.data[index]);
            });
        }
    });

    return {
        labels: newLabels,
        datasets: newDatasets
    };
});

const chartOptions = computed(() => ({
    responsive: true,
    plugins: {
        legend: {
            position: 'top',
            // Only display the legend if there are valid labels
            display: filteredData.value.labels.length > 0,
            labels: {
                color: '#6c757d',
            },
        },
        tooltip: {
            callbacks: {
                label: function (context: any) {
                    return `${context.dataset.label}: ${context.parsed.y}`;
                },
            },
        },
    },
    scales: {
        x: {
            stacked: props.stacked,
            ticks: {
                color: '#6c757d',
            },
            grid: {
                color: '#ebedef',
            },
        },
        y: {
            stacked: props.stacked,
            ticks: {
                color: '#6c757d',
            },
            grid: {
                color: '#ebedef',
            },
            title: {
                display: true,
                text: 'Value',
                color: '#6c757d',
            },
        },
    },
}));
</script>

<template>
    <Chart type="bar" :data="filteredData" :options="chartOptions" class="w-full" />
</template>
