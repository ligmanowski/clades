<script setup lang="ts">
import { BudgetService, Category, CreateBudgetRequest, CreateEntryRequest } from '@/services/BudgetService';
import { InputNumber } from 'primevue';
import DataTable from "primevue/datatable";
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();


//Control variables
const currentStep = ref<number>(0);
const selectedProfile = ref<any>(null);
const financeToastRef = ref<any>(null);
const budgetName = ref<string>(null);
const disableSave = ref<boolean>(false);
const budgetCreated = ref<boolean>(false);

const router = useRouter()

function showToast(severity: string, summary: string, detail?: string, callback?: () => void) {
    financeToastRef.value?.add({
        severity,
        summary,
        detail: detail ?? '',
        life: 4000
    })
}

// Steps with icons
const stepItems = computed(() => [
    { label: t('home-budget.create.steps.select-profile'), icon: 'pi pi-user' },
    { label: t('home-budget.create.steps.define-targets'), icon: 'pi pi-chart-bar' },
    { label: t('home-budget.create.steps.add-entries'), icon: 'pi pi-list' },
    { label: t('home-budget.create.steps.complete'), icon: 'pi pi-check' },
])

// Computed property to calculate the sum of target allocations
const totalAllocationSum = computed(() => {
    if (!selectedProfile || !selectedProfile.value.categories) return 0;
    return selectedProfile.value.categories.reduce((sum, category) => sum + category.targetAllocation, 0);
});

// Function to determine the color based on the allocation sum
const allocationSumColor = computed(() => (totalAllocationSum.value === 100 ? 'text-green-500' : 'text-red-500'));

const selectedProfileName = computed(() => {
    return selectedProfile.value ? selectedProfile.value.name : 'Select a profile';
});

const profiles: any[] = [
    {
        name: 'Single',
        icon: 'fas fa-user',
        description: 'Focus on building your career and increasing your income. Consider investing in skills and experiences that will pay off in the long run.',
        categories: [
            {
                name: "Fixed Expenses",
                targetAllocation: 50,
                group: "Need",
                icon: "fas fa-money-bill-wave",
                description: "Essential costs like rent, utilities, and groceries."
            },
            {
                name: "Education",
                targetAllocation: 10,
                group: "Need",
                icon: "fas fa-graduation-cap",
                description: "Investments in learning, courses, and skill development."
            },
            {
                name: "Lifestyle & Leisure",
                targetAllocation: 15,
                group: "Want",
                icon: "fas fa-plane",
                description: "Non-essential activities like travel, entertainment, and hobbies."
            },
            {
                name: "Future",
                targetAllocation: 25,
                group: "Saving",
                icon: "fas fa-piggy-bank",
                description: "Savings for long-term goals like retirement or emergencies."
            }
        ]
    },
    {
        name: 'Married',
        icon: 'fas fa-hand-holding-hand',
        description: 'Prioritize saving and paying off any debts. Work together to set financial goals and build a strong foundation for your future.',
        categories: [
            {
                name: "Fixed Expenses",
                targetAllocation: 45,
                group: "Need",
                icon: "fas fa-money-bill-wave",
                description: "Essential costs like rent, utilities, and groceries."
            },
            {
                name: "Lifestyle & Leisure",
                targetAllocation: 10,
                group: "Want",
                icon: "fas fa-plane",
                description: "Non-essential activities like travel, entertainment, and hobbies."
            },
            {
                name: "Asset Building",
                targetAllocation: 30,
                group: "Saving",
                icon: "fas fa-home",
                description: "Allocations for building assets like a house, car, or other valuable investments."
            },
            {
                name: "Future",
                targetAllocation: 15,
                group: "Saving",
                icon: "fas fa-piggy-bank",
                description: "Savings for long-term goals like retirement or emergencies."
            }

        ]
    },
    {
        name: 'Family with Children',
        icon: 'fas fa-hands-holding-child',
        description: 'Focus on saving for your children’s education and future needs. Create a budget that balances current expenses with long-term savings.',
        categories: [
            {
                name: "Fixed Expenses",
                targetAllocation: 50,
                group: "Need",
                icon: "fas fa-money-bill-wave",
                description: "Essential costs like rent, utilities, and groceries."
            },
            {
                name: "Kids",
                targetAllocation: 20,
                group: "Need",
                icon: "fas fa-graduation-cap",
                description: "Expenses related to children's education, activities, and well-being."
            },
            {
                name: "Lifestyle & Leisure",
                targetAllocation: 10,
                group: "Want",
                icon: "fas fa-plane",
                description: "Non-essential activities like travel, entertainment, and hobbies."
            },
            {
                name: "Future",
                targetAllocation: 20,
                group: "Saving",
                icon: "fas fa-piggy-bank",
                description: "Savings for long-term goals like retirement or emergencies."
            }
        ]
    },
    {
        name: 'Retired',
        icon: 'fas fa-umbrella-beach',
        description: 'Enjoy the fruits of your labor. Focus on preserving your capital while ensuring you have enough to enjoy your retirement comfortably.',
        categories: [
            {
                name: "Fixed Expenses",
                targetAllocation: 50,
                group: "Need",
                icon: "fas fa-money-bill-wave",
                description: "Essential costs like rent, utilities, and groceries."
            },
            {
                name: "Health & Wellness",
                targetAllocation: 20,
                group: "Want",
                icon: "fas fa-heartbeat",
                description: "Expenses related to maintaining health, fitness, and overall well-being during retirement."
            },
            {
                name: "Lifestyle & Leisure",
                targetAllocation: 20,
                group: "Want",
                icon: "fas fa-plane",
                description: "Non-essential activities like travel, entertainment, and hobbies."
            },
            {
                name: "Capital Preservation",
                targetAllocation: 10,
                group: "Saving",
                icon: "fas fa-piggy-bank",
                description: "Allocations to preserve wealth and ensure financial stability during retirement."
            }
        ]
    }
];

// Navigation
function nextStep() {

    if (!selectedProfile.value)
        return showToast('error', t('home-budget.create.toasts.no-profile'), t('home-budget.create.toasts.no-profile-detail'));

    if (currentStep.value < stepItems.value.length - 1) {
        currentStep.value++
    }
}
function previousStep() {
    if (currentStep.value > 0) {
        currentStep.value--
    }
}

function profileSelected(profile) {
    selectedProfile.value = profile;
    nextStep();
}

function onChangeTargetAllocation(category, value) {
    category.targetAllocation = value;
    console.warn("Target allocation changed", category, value);
}

// Entries for the profile
const entries = ref<CreateEntryRequest[]>([]);

// New entry form data
const newEntry = ref<CreateEntryRequest>({
    name: '',
    ammount: 0,
    ledgerId: '',
    categoryId: '',
    category: null,
    monthBase12: null,
    year: null
});

// Dialog visibility state
const showAddEntryDialog = ref(false);

// Add a new entry
function addEntry() {
    if (!selectedProfile.value) return;

    const category = selectedProfile.value.categories.find(c => c.name === newEntry.value.categoryId);
    if (!category) return;

    entries.value.push({
        ...newEntry.value,
        category: category
    });

    // Show a success toast
    showToast('success', t('home-budget.create.toasts.entry-added'), t('home-budget.create.toasts.entry-added-detail', { name: newEntry.value.name }));


    // Reset the form
    newEntry.value = {
        name: '',
        ammount: 0,
        ledgerId: '',
        categoryId: '',
        category: null,
        monthBase12: null,
        year: null,
    };

}

// Remove an entry
function removeEntry(entry: CreateEntryRequest) {
    entries.value = entries.value.filter(e => e != entry);
}

function formatPrice(value) {
    let val = (value / 1).toFixed(2).replace('.', ',')
    return val.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")
}

function saveBudget() {

    //Check if the budget name is empty
    if (!budgetName.value) {
        showToast('error', t('home-budget.create.toasts.name-required'), t('home-budget.create.toasts.name-required-detail'));
        return;
    }

    let budget: CreateBudgetRequest = {
        name: budgetName.value ?? selectedProfile.value.name,
        icon: selectedProfile.value.icon,
    };

    showToast('info', t('home-budget.create.toasts.saving'), t('home-budget.create.toasts.saving-detail'));

    //Disable Save button to prevent multiple clicks
    disableSave.value = true;

    //Create the budget on the server
    BudgetService.createBudget(budget).then(async (createBudgetResponse) => {

        //Create the categories
        const categoryPromises: Promise<Category>[] = selectedProfile.value.categories.map((category) => {
            return BudgetService.createCategory({
                name: category.name,
                targetAllocation: category.targetAllocation,
                categoryGroup: category.group,
                ledgerId: createBudgetResponse.id
            });
        });

        // Execute all category creation promises in parallel
        let resultCategories = await Promise.all(categoryPromises);

        // Fill the categoryId property of each entry based on the categoryPromises returned value
        entries.value.forEach((entry) => {
            // Find the category in the categoryPromises based on the entry category name
            const category = resultCategories.find(c => c.name === entry.category.name);
            if (category) {
                entry.categoryId = category.id;
            }
            entry.ledgerId = createBudgetResponse.id;
        });

        // Create the entries
        const entryPromises = entries.value.map((entry) => {
            return BudgetService.createEntry(entry);
        });
        await Promise.all(entryPromises);

        showToast('success', t('home-budget.create.toasts.budget-created'), t('home-budget.create.toasts.budget-created-detail', { name: budget.name }));
        budgetCreated.value = true;

    }).catch((error) => {
        console.error(error);
        showToast('error', t('home-budget.create.toasts.error-creating'), t('home-budget.create.toasts.error-creating-detail'));
        disableSave.value = false;
    });


}

function goToDashboard() {
    router.push("/budget/dashboard");
}

</script>

<template>
    <FinanceToast ref="financeToastRef" />

    <div v-if="!budgetCreated">
        <!-- Navigation Buttons with Timeline Stepper -->
        <div class="flex items-center gap-4 mb-6">
            <!-- Previous Button -->
            <button class="px-4 py-2 rounded flex items-center gap-1" :disabled="currentStep === 0"
                @click="previousStep">
                <i class="pi pi-chevron-left"></i>
            </button>

            <!-- Timeline Stepper -->
            <FinanceStepper v-model="currentStep" :steps="stepItems" class="flex-1" :clickable="true" />

            <!-- Next Button -->
            <button class="px-4 py-2 rounded flex items-center gap-1" :disabled="currentStep === stepItems.length - 1"
                @click="nextStep">
                <i class="pi pi-chevron-right"></i>
            </button>
        </div>

        <!-- TODO: Move the steps content to separate files -->
        <div v-if="currentStep == 0">
            <h4 class="title">{{ t('home-budget.create.select-title') }}</h4>
            <i>
                <h6 class="title">{{ t('home-budget.create.select-subtitle') }}</h6>
            </i>
            <br>
            <br>
            <div class="grid grid-cols-12 gap-8">
                <Card v-for="profile in profiles" :key="profile.name" @click="profileSelected(profile)"
                    class="col-span-6 lg:col-span-3 xl:col-span-3 shadow rounded-2xl text-center p-4 hover:shadow-lg transition-all cursor-pointer">
                    <template #header>
                        <div class="flex justify-center">
                            <i :class="profile.icon" class="text-4xl text-primary mb-2"></i>
                        </div>
                    </template>
                    <template #title>
                        <span class="font-semibold text-md">{{ profile.name }}</span>
                    </template>
                    <template #content>
                        <p class="text-xs text-gray-500 dark:text-gray-400 mt-2">{{ profile.description }}</p>
                    </template>
                </Card>
            </div>
        </div>

        <div v-if="currentStep == 1">
            <div class="flex items-center justify-center">
                <i :class="selectedProfile.icon" class="text-4xl text-primary mr-2"></i>
                <h4 class="title">{{ selectedProfileName }}</h4>
            </div>

            <h5 class="title">{{ t('home-budget.create.suggestions-title') }}</h5>
            <h6 class="title" :class="allocationSumColor">{{ t('home-budget.create.total') }}: {{ totalAllocationSum }}%</h6>
            <br>
            <br>
            <div class="grid grid-cols-12 gap-8">
                <Card v-for="category in selectedProfile.categories" :key="category.name"
                    class="col-span-6 lg:col-span-3 xl:col-span-3 shadow rounded-2xl text-center p-4 hover:shadow-lg transition-all flex flex-col justify-between">
                    <template #header>
                        <div class="flex justify-center">
                            <i :class="category.icon" class="text-4xl text-primary mb-2"></i>
                        </div>
                    </template>
                    <template #title>
                        <span class="font-semibold text-md">{{ category.name }}</span>
                    </template>
                    <template #content>
                        <p class="text-xs text-gray-500 dark:text-gray-400 mt-2">{{ category.description }}</p>
                    </template>
                    <template #footer>
                        <div class="mt-auto">
                            <FinanceAllocationSlider :key="category.name" :modelValue="category.targetAllocation"
                                @update:modelValue="v => (onChangeTargetAllocation(category, v))" />
                        </div>
                    </template>
                </Card>
            </div>
        </div>

        <div v-if="currentStep == 2">

            <div class="flex items-center justify-center">
                <i :class="selectedProfile.icon" class="text-4xl text-primary mr-2"></i>
                <h4 class="title">{{ selectedProfileName }}</h4>
            </div>

            <h5 class="title">{{ t('home-budget.create.entries-title') }}</h5>
            <div class="flex items-center justify-center">
                <Button :label="t('home-budget.create.add-entry')" @click="showAddEntryDialog = true" />
            </div>

            <br>
            <br>
            <div class="grid grid-cols-12 gap-8">
                <Card v-for="category in selectedProfile.categories" :key="category.name"
                    class="col-span-6 lg:col-span-3 xl:col-span-3 shadow rounded-2xl text-center p-4 hover:shadow-lg transition-all flex flex-col justify-between">
                    <template #title>
                        <div class="flex justify-center">
                            <i :class="category.icon" class="text-4xl text-primary mb-2"></i>
                        </div>
                        <span class="font-semibold text-md">{{ category.name }}</span>
                    </template>
                    <template #footer>
                        <DataTable removableSort stripedRows :size="'small'"
                            :value="entries.filter(e => e.category == category)" class="w-full"
                            responsiveLayout="scroll">
                            <template #empty>{{ t('home-budget.create.no-entries') }}</template>
                            <template #header>
                                <div class="flex flex-wrap items-center justify-center">
                                    <!-- <Button icon="pi pi-plus" rounded raised /> -->
                                </div>
                            </template>
                            <Column field="name" :header="t('home-budget.create.name')">
                                <template #body="en">
                                    <Button icon="pi pi-trash" severity="danger" variant="text" rounded
                                        aria-label="Trash" v-on:click="removeEntry(en.data)" />

                                    {{ en.data.name }}
                                </template>
                            </Column>
                            <Column field="ammount" :header="t('home-budget.create.amount')">
                                <template #body="slotProps">
                                    {{ formatPrice(slotProps.data.ammount) }}
                                </template>
                            </Column>
                        </DataTable>
                    </template>
                </Card>
            </div>
        </div>

        <div v-if="currentStep == 3">
            <div class="flex items-center justify-center">
                <i :class="selectedProfile.icon" class="text-4xl text-primary mr-2"></i>
                <h4 class="title">{{ selectedProfileName }}</h4>
            </div>

            <h5 class="title">{{ t('home-budget.create.complete-title') }}</h5>

            <div class="flex flex-col items-center">
                <p class="text-center">{{ t('home-budget.create.complete-description') }}</p>
                <InputText id="budget-name" v-model="budgetName" :placeholder="t('home-budget.create.enter-name')" required
                    class="w-1/3 p-inputtext p-component" maxlength="30" />
            </div>
            <br>


            <div class="flex items-center justify-center">
                <Button :label="t('home-budget.create.save-budget')" :disabled="disableSave" class="p-button-success" @click="saveBudget" />
            </div>
        </div>
    </div>

    <div v-if="budgetCreated">
        <div class="flex items-center justify-center">
            <i :class="selectedProfile.icon" class="text-4xl text-primary mr-2"></i>
            <h4 class="title">{{ selectedProfileName }}</h4>
        </div>
        <h6 class="title">{{ t('home-budget.create.budget-created', { name: budgetName }) }}</h6>
        <div class="flex items-center justify-center">
            <Button :label="t('home-budget.create.go-to-dashboard')" class="p-button-success" @click="goToDashboard" />
        </div>
    </div>

    <Dialog v-model:visible="showAddEntryDialog" :header="t('home-budget.create.add-new-entry')" :modal="true" :closable="true"
        :style="{ width: '500px' }">
        <form @submit.prevent="addEntry">
            <div class="grid grid-cols-1 gap-4">
                <div>
                    <label for="entry-name" class="block text-sm font-medium text-gray-700">{{ t('home-budget.create.name') }}</label>
                    <input id="entry-name" v-model="newEntry.name" type="text" :placeholder="t('home-budget.create.name')"
                        class="border p-2 rounded w-full" required />
                </div>
                <div>
                    <label for="entry-amount" class="block text-sm font-medium text-gray-700">{{ t('home-budget.create.amount') }}</label>
                    <InputNumber id="entry-amount" v-model="newEntry.ammount" :min="0" :minFractionDigits="2"
                        :maxFractionDigits="2" class="w-full" :placeholder="t('home-budget.create.amount')" required />
                </div>
                <div>
                    <label for="entry-category" class="block text-sm font-medium text-gray-700">{{ t('home-budget.create.category') }}</label>
                    <select id="entry-category" v-model="newEntry.categoryId" class="border p-2 rounded w-full"
                        required>
                        <option v-for="category in selectedProfile.categories" :key="category.name"
                            :value="category.name">
                            {{ category.name }}
                        </option>
                    </select>
                </div>
            </div>
            <br />
            <div class="flex justify-end gap-2">
                <Button :label="t('home-budget.create.close')" class="p-button-text" @click="showAddEntryDialog = false" />
                <Button type="submit" :label="t('home-budget.create.add-entry')" class="p-button-primary" />
            </div>
        </form>
    </Dialog>

</template>

<style scoped>
.title {
    text-align: center;
}
</style>