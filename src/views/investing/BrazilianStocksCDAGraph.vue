<script setup lang="ts">
import type { AssetEvent } from '@/services/PortfolioService';
import Chart from 'chart.js/auto';
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps<{
    events: AssetEvent[];
}>();

const canvas = ref<HTMLCanvasElement | null>(null);
let chart: Chart | null = null;

watch(() => props.events, renderChart, { immediate: true });

onMounted(() => {
    renderChart();
    window.addEventListener('resize', handleResize);
});

onBeforeUnmount(() => {
    window.removeEventListener('resize', handleResize);
});

function responsiveFontSize(base: number) {
    return window.innerWidth < 768 ? base - 2 : base;
}

function renderChart() {
    if (!canvas.value) return;
    const ctx = canvas.value.getContext('2d');
    if (!ctx) return;

    chart?.destroy();

    const { labels, barPrices, barColors, avgCosts } = buildData(props.events);

    chart = new Chart(ctx, {
        data: {
            labels,
            datasets: [
                {
                    type: 'bar',
                    label: 'Event Price',
                    data: barPrices,
                    backgroundColor: barColors,
                    categoryPercentage: 0.4,
                    barPercentage: 0.4,
                },
                {
                    type: 'line',
                    label: 'CDA (Avg Cost)',
                    data: avgCosts,
                    borderColor: '#FBBF24',
                    borderWidth: 3,
                    fill: false,
                    tension: 0.2,
                    pointRadius: 4,
                    pointBackgroundColor: '#FBBF24',
                },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: {
                padding: {
                    top: 10,
                    bottom: 10,
                    left: 5,
                    right: 5
                }
            },
            plugins: {
                title: {
                    display: true,
                    text: 'Cost Dollar Average',
                    font: {
                        size: responsiveFontSize(14),
                        weight: '600',
                    },
                },
                legend: {
                    position: 'top',
                    labels: {
                        font: {
                            size: responsiveFontSize(12),
                        },
                    },
                },
                tooltip: {
                    bodyFont: {
                        size: responsiveFontSize(12),
                    },
                    titleFont: {
                        size: responsiveFontSize(13),
                    },
                    callbacks: {
                        label: ctx => {
                            const idx = ctx.dataIndex;
                            const e = props.events[idx];
                            return `${e?.eventType ?? ''} – R$ ${ctx.parsed.y.toFixed(2)}`;
                        },
                    },
                },
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: {
                        font: {
                            size: responsiveFontSize(11),
                        }
                    }
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        font: {
                            size: responsiveFontSize(11),
                        }
                    }
                },
            },
        },
    });
}

function buildData(events: AssetEvent[]) {
    let totalCost = 0;
    let totalQty = 0;
    const labels: string[] = [];
    const barPrices: number[] = [];
    const barColors: string[] = [];
    const avgCosts: number[] = [];
    const sorted = [...events].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
    for (const evt of sorted) {
        const avg = totalQty > 0 ? totalCost / totalQty : evt.currentPrice;
        labels.push(formatDate(evt.date));
        avgCosts.push(avg);
        barPrices.push(evt.currentPrice);
        let color = '#93C5FD';
        if (evt.eventType === 'SELL') color = '#BFA5FC';
        else if (evt.eventType === 'BONUS') color = '#FDE68A';
        else if (evt.eventType === 'SUBSCRIPTION') color = '#A5F3FC';
        barColors.push(color);
        if (evt.eventType === 'BUY') {
            totalCost += evt.currentPrice * evt.quantity;
            totalQty += evt.quantity;
        }
    }
    return { labels, barPrices, barColors, avgCosts };
}

function formatDate(iso: string) {
    const d = new Date(iso);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function handleResize() {
    nextTick(() => {
        chart?.resize();
    });
}

function resizeChart() {
    chart?.resize();
}
defineExpose({ resizeChart });
</script>

<template>
    <div class="relative w-full" style="height: 200px;">
        <canvas ref="canvas" class="w-full h-full"></canvas>
    </div>
</template>

<style scoped>
.relative {
    position: relative;
}
</style>
