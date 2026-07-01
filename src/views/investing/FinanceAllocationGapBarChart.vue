<template>
    <div class="chart-wrapper">
        <FinanceBarChart :data="chartData" :stacked="true" />
    </div>
</template>

<script setup lang="ts">
import FinanceBarChart from '@/components/chart/FinanceBarChart.vue';
import { computed, defineProps } from 'vue';

interface Props {
    // ideal allocations as fractions (e.g. 0.20 for 20%)
    macroAllocation: Record<string, number>;
    // allocation gaps as fractions (e.g. -0.15 means actual is 15% below ideal)
    // (the gap key names should be the same as the allocation keys but with "Allocation" replaced by "AllocationGap")
    macroAllocationGaps: Record<string, number>;
    // total portfolio value (to later compute money amounts in tooltips)
    totalPortfolioValue: number;
}

const props = defineProps<Props>();

const allocationKeys = [
    'fixedIncomeAllocation',
    'fiiAllocation',
    'reitAllocation',
    'homeStocksAllocation',
    'internationalStocksAllocation',
    'alternativeAssetsAllocation',
    'cashAllocation',
    'privateEquityAllocation',
    'directRealEstateAllocation',
    'cryptoAllocation',
    'homeETFAllocation',
    'internationalETFAllocation'
];

const labels = [
    'Fixed Income',
    'FIIs',
    'REITs',
    'Home Stocks',
    'International Stocks',
    'Alternative Assets',
    'Cash',
    'Private Equity',
    'Direct Real Estate',
    'Crypto',
    'Home ETF',
    'International ETF'
];

const chartData = computed(() => {
    const baseData: number[] = [];
    const neededData: number[] = [];
    const excessData: number[] = [];

    allocationKeys.forEach(key => {
        // ideal percentage (e.g. 20 for 20%)
        const idealPerc = (props.macroAllocation[key] ?? 0) * 100;
        // get the corresponding gap value from props;
        // gap keys are assumed to be named e.g. 'fixedIncomeAllocationGap'
        const gapKey = key.replace('Allocation', 'AllocationGap');
        // gap percentage (e.g. -14.96 for 15% below ideal)
        const gapPerc = (props.macroAllocationGaps[gapKey] ?? 0) * 100;
        // actual percentage is ideal plus gap
        const actualPerc = idealPerc + gapPerc;
        if (actualPerc < idealPerc) {
            // if below ideal: base is the actual allocation
            baseData.push(parseFloat(actualPerc.toFixed(2)));
            // needed is how much more is required to reach the ideal percentage
            neededData.push(parseFloat((idealPerc - actualPerc).toFixed(2)));
            excessData.push(0);
        } else {
            // if actual is above (or equal) to ideal: base is capped at the ideal,
            // and the extra portion is shown in excess
            baseData.push(parseFloat(idealPerc.toFixed(2)));
            neededData.push(0);
            excessData.push(parseFloat((actualPerc - idealPerc).toFixed(2)));
        }
    });

    return {
        labels,
        datasets: [
            {
                label: 'Actual Allocation (%)',
                backgroundColor: '#42A5F5', // Blue for the base (actual) portion
                data: baseData
            },
            {
                label: 'Money Needed (%)',
                backgroundColor: '#FFA726', // Orange for money needed (when below ideal)
                data: neededData
            },
            {
                label: 'Excess Allocation (%)',
                backgroundColor: '#EF5350', // Red for excess allocation (when above ideal)
                data: excessData
            }
        ]
    };
});
</script>

<style scoped>
.chart-wrapper {
    width: 100%;
    min-width: 800px;
    max-width: 1200px;
    margin: 2rem auto;
}
</style>
