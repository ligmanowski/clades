<template>
    <!-- Replaced bg-gray-50 with theme variables for background & text -->
    <div class="p-6 rounded-xl mt-8" :style="{ backgroundColor: 'var(--surface-card)', color: 'var(--text-color)' }">
        <h3 class="text-xl font-semibold mb-6">Portfolio Objectives</h3>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <FinanceToggle v-model="form.FavorsValueInvesting" label="Value Investing"
                tooltip="Favors Graham's value investing approach: buying undervalued companies." />
            <FinanceToggle v-model="form.FavorsDividendInvesting" label="Dividend Investing"
                tooltip="Favors Bazin's strategy of investing in companies with consistent dividends." />
            <FinanceToggle v-model="form.FavorsBuyAndHold" label="Buy and Hold"
                tooltip="Favors Siegel's long-term investment approach of holding assets over time." />
            <FinanceToggle v-model="form.FavorsIndexInvesting" label="Index Investing"
                tooltip="Favors Malkiel's passive investing via index funds or ETFs." />
            <FinanceToggle v-model="form.FavorsGrowthInvesting" label="Growth Investing"
                tooltip="Favors Lynch's approach of investing in companies with high growth potential." />
            <FinanceToggle v-model="form.PrefersSectorFocus" label="Sector Focus"
                tooltip="Prefers concentration in specific market sectors like tech or healthcare." />
            <FinanceToggle v-model="form.PrefersInternationalDiversification" label="International Diversification"
                tooltip="Prefers investing in international markets to diversify geographically." />
            <FinanceToggle v-model="form.PrefersESGInvestments" label="ESG Preferences"
                tooltip="Prefers investments that follow Environmental, Social, and Governance criteria." />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
            <div>
                <label class="font-medium">Risk Tolerance</label>
                <!-- Use FinanceSelectButton instead of a fixed select dropdown -->
                <FinanceSelectButton v-model="form.RiskTolerance" :options="riskToleranceOptions" class="mt-1 w-full"
                    :style="{
                        borderColor: 'var(--surface-border)',
                        backgroundColor: 'var(--surface-ground)',
                        color: 'var(--text-color)'
                    }" />
            </div>

            <div class="grid grid-cols-1 gap-4">
                <FinanceAllocationSlider :modelValue="form.InvestmentHorizonYears" label="Investment Horizon (Years)"
                    @update:modelValue="v => (form.InvestmentHorizonYears = v)" />
            </div>
        </div>

        <div class="mt-6">
            <FinanceInputText v-model="form.Notes" label="Notes (optional)" />
        </div>

        <div class="mt-6 flex flex-wrap gap-2">
            <button class="px-4 py-2 rounded font-medium"
                :style="{ backgroundColor: 'var(--primary-color)', color: 'var(--primary-color-text)' }"
                @click="submitObjectives">
                Save
            </button>
            <FinanceResetButton @click="resetForm" />
            <FinanceCancelButton @click="resetForm" />
        </div>
    </div>
</template>

<script setup lang="ts">
import FinanceCancelButton from '@/components/button/FinanceCancelButton.vue'
import FinanceResetButton from '@/components/button/FinanceResetButton.vue'
import FinanceSelectButton from '@/components/button/FinanceSelectButton.vue'
import FinanceInputText from '@/components/input/FinanceInputText.vue'
import FinanceAllocationSlider from '@/components/slider/FinanceAllocationSlider.vue'
import FinanceToggle from '@/components/toggle/FinanceToggle.vue'
import { reactive } from 'vue'

const props = defineProps<{
    profile: any
    showToast: (severity: string, summary: string, detail?: string) => void
    portfolioId: string
}>()

const emit = defineEmits(['objectives-saved'])

// Set RiskTolerance default to "Low" here.
const form = reactive({
    PortfolioId: props.portfolioId,
    FavorsValueInvesting: false,
    FavorsDividendInvesting: false,
    FavorsBuyAndHold: false,
    FavorsIndexInvesting: false,
    FavorsGrowthInvesting: false,
    RiskTolerance: 'Low',  // Default set to "Low"
    InvestmentHorizonYears: 10,
    PrefersSectorFocus: false,
    PrefersInternationalDiversification: false,
    PrefersESGInvestments: false,
    Notes: ''
})

// Define an array of options for Risk Tolerance.
const riskToleranceOptions = [
    { label: 'Low', value: 'Low' },
    { label: 'Medium', value: 'Medium' },
    { label: 'High', value: 'High' }
]

function resetForm() {
    form.FavorsValueInvesting = false
    form.FavorsDividendInvesting = false
    form.FavorsBuyAndHold = false
    form.FavorsIndexInvesting = false
    form.FavorsGrowthInvesting = false
    form.RiskTolerance = 'Low' // Reset to default "Low" when resetting form.
    form.InvestmentHorizonYears = 10
    form.PrefersSectorFocus = false
    form.PrefersInternationalDiversification = false
    form.PrefersESGInvestments = false
    form.Notes = ''
}

async function submitObjectives() {
    try {
        const response = await fetch('/api/v1/portfolio/preferences', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(form)
        })

        if (!response.ok) throw new Error('Submission failed')

        props.showToast('success', 'Objectives saved.', 'Your investment preferences have been recorded.')
        emit('objectives-saved')
    } catch (err) {
        console.error(err)
        props.showToast('error', 'Submission error', 'Could not save preferences. Please try again.')
    }
}
</script>

<style scoped>
/* No hard-coded light mode classes: let PrimeVue theme variables drive the styling */
</style>
