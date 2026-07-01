<template>
    <!-- Spinner while budgets are loading -->
    <div v-if="budgets === null" class="flex justify-center items-center">
        <i class="pi pi-spin pi-spinner text-4xl text-primary"></i>
    </div>

    <div v-if="budgets?.length == 0">
        <h4 class="title">{{ t('home-budget.select.no-budget') }}</h4>
        <i>
            <h6 class="title">{{ t('home-budget.select.create-prompt') }}</h6>
        </i>
        <br>
        <br>
        <div class="flex justify-center">
            <router-link to="/budget/create" class="btn btn-primary">
                {{ t('home-budget.select.create-button') }}
            </router-link>
        </div>
    </div>

    <div v-if="budgets?.length > 0">
        <h4 class="title">{{ t('home-budget.select.title') }}</h4>
        <i>
            <h6 class="title">{{ t('home-budget.select.description') }}</h6>
        </i>

        <br>
        <br>

        <!-- Budget cards -->
        <div class="flex justify-center">
            <div class="grid grid-cols-12 gap-8 w-full">
                <Card v-for="budget in budgets" :key="budget.name" @click="budgetSelected(budget)"
                    class="col-span-6 shadow rounded-2xl text-center p-4 hover:shadow-lg transition-all cursor-pointer">
                    <template #header>
                        <div class="flex justify-center">
                            <i :class="budget.icon" class="text-4xl text-primary mb-2"></i>
                        </div>
                    </template>
                    <template #title>
                        <span class="font-semibold text-md">{{ budget.name }}</span>
                    </template>
                    <template #content>
                        <p class="text-xs text-gray-500 dark:text-gray-400 mt-2"></p>
                    </template>
                </Card>
            </div>
        </div>
    </div>

</template>

<script setup lang="ts">
import { Budget, BudgetService } from '@/services/BudgetService';
import { Card } from 'primevue';
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

const budgets = ref<Budget[] | null>(null); // Initialize as null
const selectedBudget = ref<Budget>(null);
const emit = defineEmits(['budgetSelected']);

// Fetch budgets on page initialization
onMounted(async () => {
    try {
        budgets.value = await BudgetService.listBudgets();
        console.log('Budgets loaded:', budgets.value);

        // Automatically select the first budget if only one is available
        if (budgets.value.length === 1) {
            budgetSelected(budgets.value[0]);
        }
    } catch (error) {
        console.error('Error loading budgets:', error);
    }
});

function budgetSelected(budget: Budget) {
    selectedBudget.value = budget;
    emit('budgetSelected', budget);
    console.log('Selected budget:', selectedBudget.value);
}
</script>

<style scoped lang="scss">
.title {
    text-align: center;
}
</style>