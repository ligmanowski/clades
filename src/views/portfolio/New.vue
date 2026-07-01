<script setup lang="ts">
import { computed, ref } from 'vue'

import FinanceButton from '@/components/button/FinanceButton.vue'
import FinanceAnimalCard from '@/components/card/FinanceAnimalCard.vue'
import FinanceStepper from '@/components/stepper/FinanceStepper.vue'
import FinanceToast from '@/components/toast/FinanceToast.vue'
import Allocation from '../investing/Allocation.vue'
import AssetTargetRatios from '@/views/investing/AssetTargetRatios.vue'
import Objectives from '@/views/portfolio/Objectives.vue'
import { PortfolioService } from '@/services/PortfolioService'

const props = defineProps<{
    toastRef?: any
}>()

const emit = defineEmits<{
    (e: 'portfolio-created', portfolioId: string): void
}>()

const financeToastRef = ref<any>(null)
const showBadges = ref(false)
const selectedAnimal = ref<any | null>(null)
const currentStep = ref<number>(0)
const portfolioId = ref<string | null>(null)
const creatingPortfolio = ref(false)

function showToast(severity: string, summary: string, detail?: string) {
    const toastTarget = props.toastRef ?? financeToastRef.value
    toastTarget?.add({
        severity,
        summary,
        detail: detail ?? '',
        life: 4000
    })
}

// Start the wizard
function startNewPortfolio() {
    showBadges.value = true
    currentStep.value = 0
    portfolioId.value = null
    selectedAnimal.value = null
}

// Step transitions
async function selectAnimal(animal: any) {
    selectedAnimal.value = animal

    // Create the portfolio when animal is selected
    if (!portfolioId.value) {
        creatingPortfolio.value = true
        try {
            const result = await PortfolioService.createPortfolio({
                name: `${animal.name} Portfolio`,
                tags: animal.name.toLowerCase(),
                description: animal.description,
                favoriteCurrency: 'BRL'
            })

            // Extract the portfolio ID from the response
            // The response.Identifier format is "[{portfolioId}]-{ownerId} created with X assets"
            const identifier = result?.identifier ?? result?.Identifier ?? ''
            const match = identifier.match(/\[([a-f0-9-]+)\]/)
            if (match && match[1]) {
                portfolioId.value = match[1]
                emit('portfolio-created', match[1])
                showToast('success', 'Portfolio Created', `Your ${animal.name} portfolio has been created.`)
                currentStep.value = 1 // Go to Allocation step
            } else {
                throw new Error('Could not extract portfolio ID from response')
            }
        } catch (err: any) {
            console.error('Failed to create portfolio:', err)
            showToast('error', 'Creation Failed', err?.message ?? 'Could not create portfolio. Please try again.')
            selectedAnimal.value = null
        } finally {
            creatingPortfolio.value = false
        }
    } else {
        currentStep.value = 1
    }
}

function handleAllocationSaved() {
    currentStep.value = 2 // Move to Objectives step
}
function handleObjectivesSaved() {
    currentStep.value = 3 // Move to Asset Target Ratios step
}

// Steps with icons
const stepItems = [
    { label: 'Select Profile', icon: 'pi pi-user' },
    { label: 'Define Allocation', icon: 'pi pi-chart-bar' },
    { label: 'Set Objectives', icon: 'pi pi-check-circle' },
    { label: 'Asset Allocation', icon: 'pi pi-sliders-h' }
]

// Navigation
function nextStep() {
    if (currentStep.value < stepItems.length - 1) {
        currentStep.value++
    }
}
function previousStep() {
    if (currentStep.value > 0) {
        currentStep.value--
    }
}

// Optional heading that changes with the step
const currentStepTitle = computed(() => {
    return stepItems[currentStep.value].label
})

// Example animal profiles
const animalProfiles = [
    {
        id: 1,
        name: 'Sardine',
        icon: 'fas fa-fish',
        description:
            'Balanced approach combining Brazilian stock picking, international ETFs, fixed income, and cash reserves for emergencies.',
        FixedIncomeAllocation: 25,
        AlternativeAssetsAllocation: 5,
        CashAllocation: 10,
        FIIAllocation: 10,
        REITAllocation: 5,
        HomeStocksAllocation: 15,
        InternationalStocksAllocation: 10,
        PrivateEquityAllocation: 0,
        DirectRealEstateAllocation: 0,
        CryptoAllocation: 5,
        HomeETFAllocation: 5,
        InternationalETFAllocation: 10,
        IncludesInternationalExposure: true,
        FollowsESGPrinciples: false
    },
    {
        id: 2,
        name: 'Dog',
        icon: 'fas fa-dog',
        description:
            'Highly diversified portfolio with a broad selection of individual Brazilian stocks and no ETF exposure.',
        FixedIncomeAllocation: 20,
        AlternativeAssetsAllocation: 5,
        CashAllocation: 5,
        FIIAllocation: 5,
        REITAllocation: 5,
        HomeStocksAllocation: 50,
        InternationalStocksAllocation: 0,
        PrivateEquityAllocation: 0,
        DirectRealEstateAllocation: 5,
        CryptoAllocation: 5,
        HomeETFAllocation: 0,
        InternationalETFAllocation: 0,
        IncludesInternationalExposure: false,
        FollowsESGPrinciples: false
    },
    {
        id: 3,
        name: 'Cow',
        icon: 'fas fa-cow',
        description:
            'Conservative, long-term strategy centered around stable Brazilian companies in essential, "evergreen" industries.',
        FixedIncomeAllocation: 20,
        AlternativeAssetsAllocation: 0,
        CashAllocation: 10,
        FIIAllocation: 10,
        REITAllocation: 0,
        HomeStocksAllocation: 50,
        InternationalStocksAllocation: 0,
        PrivateEquityAllocation: 0,
        DirectRealEstateAllocation: 5,
        CryptoAllocation: 0,
        HomeETFAllocation: 0,
        InternationalETFAllocation: 0,
        IncludesInternationalExposure: false,
        FollowsESGPrinciples: false
    },
    {
        id: 4,
        name: 'Horse',
        icon: 'fas fa-horse',
        description:
            'Steady and passive investing style focused solely on global ETFs diversified across sectors and regions.',
        FixedIncomeAllocation: 20,
        AlternativeAssetsAllocation: 0,
        CashAllocation: 10,
        FIIAllocation: 0,
        REITAllocation: 0,
        HomeStocksAllocation: 0,
        InternationalStocksAllocation: 0,
        PrivateEquityAllocation: 0,
        DirectRealEstateAllocation: 0,
        CryptoAllocation: 0,
        HomeETFAllocation: 30,
        InternationalETFAllocation: 40,
        IncludesInternationalExposure: true,
        FollowsESGPrinciples: true
    }
]
</script>

<template>
    <!-- Use a container that relies on theme variables rather than fixed light classes -->
    <div class="mb-6" :style="{ backgroundColor: 'var(--surface-ground)', color: 'var(--text-color)' }">
        <!-- Toast Handler -->
        <FinanceToast ref="financeToastRef" />

        <!-- Add New Portfolio Button -->
        <FinanceButton v-if="!showBadges" label="Click here to add a new portfolio" @click="startNewPortfolio" />

        <!-- Step 0: Animal Selection -->
        <div v-if="showBadges && currentStep === 0" class="mt-6">
            <h2 class="text-2xl font-bold mb-4 text-center">Select Your Investment Profile</h2>
            <p class="text-center mb-6 text-muted-color">Choose a profile that matches your investment style. This will create a new portfolio.</p>

            <div v-if="creatingPortfolio" class="text-center py-8">
                <i class="pi pi-spin pi-spinner text-4xl"></i>
                <p class="mt-2">Creating your portfolio...</p>
            </div>

            <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <FinanceAnimalCard v-for="animal in animalProfiles" :key="animal.name" :name="animal.name"
                    :icon="animal.icon" :description="animal.description"
                    :class="{ 'ring-2 ring-primary ring-offset-2': selectedAnimal?.name === animal.name }"
                    @click="selectAnimal(animal)" />
            </div>
        </div>

        <!-- Steps 1+ -->
        <div v-if="showBadges && currentStep > 0" class="mt-10">
            <!-- Optional Step Title -->
            <h2 class="text-2xl font-bold mb-4 text-center">
                {{ currentStepTitle }}
            </h2>

            <!-- Always show selected profile info once chosen -->
            <div v-if="selectedAnimal" class="text-center mb-6">
                <h2 class="text-xl font-semibold mb-2">
                    Profile Selected: {{ selectedAnimal.name }}
                </h2>
                <p class="max-w-xl mx-auto" :style="{ color: 'var(--text-color-secondary)' }">
                    {{ selectedAnimal.description }}
                </p>
            </div>

            <!-- Timeline Stepper -->
            <FinanceStepper v-model="currentStep" :steps="stepItems" class="w-full mb-6" :clickable="true" />

            <!-- Navigation Buttons with arrow icons -->
            <div class="flex gap-2 mb-4 justify-center">
                <button class="px-4 py-2 rounded flex items-center gap-1" :disabled="currentStep === 0"
                    @click="previousStep">
                    <i class="pi pi-chevron-left"></i>
                </button>
                <button class="px-4 py-2 rounded flex items-center gap-1"
                    :disabled="currentStep === stepItems.length - 1" @click="nextStep">
                    <i class="pi pi-chevron-right"></i>
                </button>
            </div>

            <!-- Step Content -->
            <div v-if="currentStep === 1">
                <Allocation :profile="selectedAnimal" :portfolio-id="portfolioId" :showToast="showToast"
                    @allocation-saved="handleAllocationSaved" />
            </div>
            <div v-else-if="currentStep === 2">
                <Objectives :profile="selectedAnimal" :portfolio-id="portfolioId" :showToast="showToast"
                    @objectives-saved="handleObjectivesSaved" />
            </div>
            <div v-else-if="currentStep === 3">
                <AssetTargetRatios :showToast="showToast" />
            </div>
        </div>
    </div>
</template>
