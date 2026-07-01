<script lang="ts" setup>
import EntryTable from '@/components/budget/EntryTable.vue';
import ManageCategoriesModal from '@/components/budget/ManageCategoriesModal.vue';
import { Budget, BudgetService, Category, CreateEntryRequest, Entry, UpdateEntryRequest } from '@/services/BudgetService';
import ConfirmDialog from 'primevue/confirmdialog';
import Dialog from 'primevue/dialog';
import Toast from 'primevue/toast';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import { computed, nextTick, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import SelectYourBudget from './SelectYourBudget.vue';
import EntryRecurrenceModal from '@/components/budget/EntryRecurrenceModal.vue';
import { EntryHelper } from '@/utils/EntriesHelper';

const { t } = useI18n();

const selectedBudget = ref<Budget>(null);
const budgetCategories = ref<Category[]>([]);
const entries = ref<Entry[]>([]);
const selectedYear = ref<Date>(new Date());

const entryTableRef = ref()

// Selected month index
const selectedMonth = ref<number>(new Date().getMonth());

// Array of month names
const months = computed(() => [
    t('home-budget.months.january'), t('home-budget.months.february'), t('home-budget.months.march'),
    t('home-budget.months.april'), t('home-budget.months.may'), t('home-budget.months.june'),
    t('home-budget.months.july'), t('home-budget.months.august'), t('home-budget.months.september'),
    t('home-budget.months.october'), t('home-budget.months.november'), t('home-budget.months.december')
]);

const incomeCount = computed(() =>
    entries.value.filter(e => e.categoryGroupName === 'Income').length
)

const expenseCount = computed(() =>
    entries.value.filter(e => e.categoryGroupName !== 'Income').length
)



// Add editingRows for DataTable row editing
const editingEntryRows = ref([]);

// Sorted entries view: Income group first, then by day of month
const sortedEntries = computed(() => {
    return entries.value.filter(e => !e.parentEntryId).slice().sort((a, b) => {
        if (a.categoryGroupName === 'Income' && b.categoryGroupName !== 'Income') return -1;
        if (a.categoryGroupName !== 'Income' && b.categoryGroupName === 'Income') return 1;
        return a.dayOfMonth - b.dayOfMonth;
    });
});

async function budgetSelected(budget: Budget) {
    selectedBudget.value = budget;

    // Fetch categories first so dropdown options are available, then fetch entries
    await fetchCategories();
    await fetchEntries();

}

function fetchEntries() {
    entries.value = [];

    // Reset child view when fetching entries
    if (entryTableRef.value) {
        entryTableRef.value.resetChildView();
    }

    // Load entries from the server
    BudgetService.getEntries(selectedBudget.value.id, selectedMonth.value, selectedYear.value.getFullYear()).then((response) => {

        // Normalize entries: ensure categoryId, categoryName, categoryGroupName and tags are present
        const normalizedEntries = (response || []).map((e: any) => ({
            ...e,
            categoryId: String(e.categoryId ?? e.category?.id ?? ''),
            categoryName: e.categoryName ?? e.category?.name ?? '',
            categoryGroupName: e.categoryGroupName ?? e.category?.groupName ?? '',
            tags: e.tags || [],
            childEntries: [] // Initialize empty array for children
        }));

        // Build parent-child relationships
        const entriesMap = new Map(normalizedEntries.map(e => [e.id, e]));

        normalizedEntries.forEach(entry => {
            if (entry.parentEntryId) {
                console.info('Linking child entry', entry.id, 'to parent', entry.parentEntryId);
                const parent = entriesMap.get(entry.parentEntryId);
                if (parent) {
                    console.info(' - Parent found, adding child entry');
                    parent.childEntries.push(entry);
                }
            }
        });

        entries.value = normalizedEntries;

        console.log('Selected Budget Entries:', entries.value);

    }).catch((error) => {
        console.error('Error fetching entries:', error);
    });
}

async function fetchCategories() {
    // Load categories from the server
    try {
        const response = await BudgetService.getCategories(selectedBudget.value.id);
        budgetCategories.value = response;
        console.log('Selected Budget Categories:', budgetCategories.value);
    } catch (error) {
        console.error('Error fetching categories:', error);
    }
};

// Group categories for dropdowns: Income first, then Expenses
const groupedCategories = computed(() => {
    const income = (budgetCategories.value || []).filter(c => c.groupName === 'Income').map(c => ({ ...c }));
    const expenses = (budgetCategories.value || []).filter(c => c.groupName !== 'Income').map(c => ({ ...c }));
    const res: any[] = [];
    if (income.length) res.push({ label: t('home-budget.manage.income'), items: income });
    if (expenses.length) res.push({ label: t('home-budget.manage.expenses'), items: expenses });
    return res;
});

// Create a normalized copy of entries for calculations
const normalizedEntries = computed(() => {
    // Make a deep copy to avoid mutating the original entries
    const entriesCopy = JSON.parse(JSON.stringify(entries.value))
    EntryHelper.applyParentChildAmountAdjustments(entriesCopy)
    return entriesCopy
})

const periodResultPct = computed(() => {
    if (totalIncome.value === 0) return 0;
    return (totalExpenses.value / totalIncome.value) * 100;
});

// Totals for header: income, expenses and difference
const totalIncome = computed(() => {
    return normalizedEntries.value.reduce((sum, e) => {
        return sum + ((String(e.categoryGroupName) === 'Income') ? (Number(e.amount) || 0) : 0);
    }, 0);
});

const totalExpenses = computed(() => {
    return normalizedEntries.value.reduce((sum, e) => {
        return sum + ((String(e.categoryGroupName) === 'Income') ? 0 : (Number(e.amount) || 0));
    }, 0);
});

const totalDifference = computed(() => {
    return totalIncome.value - totalExpenses.value;
});

const confirm = useConfirm();
const toast = useToast();

function onYearChange(newYear: Date) {
    selectedYear.value = newYear;
}

// Add a stub for periodSelected to fix the error
function periodSelected() {
    // Implement logic as needed
    console.log('Period selected:', selectedMonth.value, selectedYear.value);
    fetchEntries(); // Refresh entries when period changes
}

// Add a stub for onCategorySave to fix the error

// New method to handle category deletion

const showDeleteDialog = ref(false);
const entryToDelete = ref<Entry | null>(null);
const deletePending = ref(false);

const deleteEntry = (entry: Entry) => {
    entryToDelete.value = entry;
    showDeleteDialog.value = true;
};

async function doDeleteSingle() {
    if (!entryToDelete.value || deletePending.value) return;
    deletePending.value = true;
    try {
        await BudgetService.deleteEntry(entryToDelete.value.id);
        showDeleteDialog.value = false;
        toast.add({ severity: 'success', summary: t('home-budget.manage.toasts.deleted'), detail: t('home-budget.manage.toasts.entry-removed'), life: 3000 });
        await fetchEntries();
    } catch (err: any) {
        toast.add({ severity: 'error', summary: 'Error', detail: err?.response?.data?.message || 'Could not delete entry', life: 4000 });
    } finally {
        deletePending.value = false;
    }
}

async function doDeleteSeries() {
    if (!entryToDelete.value || deletePending.value) return;
    deletePending.value = true;
    const fromMonth = selectedMonth.value + 1;
    const fromYear = selectedYear.value.getFullYear();
    try {
        const result = await BudgetService.deleteEntrySeries(entryToDelete.value.id, fromMonth, fromYear);
        showDeleteDialog.value = false;
        toast.add({ severity: 'success', summary: t('home-budget.manage.toasts.deleted'), detail: t('home-budget.manage.confirm.series-deleted', { count: result.deletedCount }), life: 3000 });
        await fetchEntries();
    } catch (err: any) {
        toast.add({ severity: 'error', summary: 'Error', detail: err?.response?.data?.message || 'Could not delete series', life: 4000 });
    } finally {
        deletePending.value = false;
    }
}

function onCategoryChange(row: any, categoryId: string) {
    const cat = budgetCategories.value.find(c => c.id === categoryId);
    if (cat) {
        row.categoryId = cat.id;
        row.categoryName = cat.name;
        row.categoryGroupName = cat.groupName;
    }
}

// Ensure DataTable editor has correct initial values for category and tags
async function onRowEditInit(event: any) {
    const row = event.data;

    // Ensure categories are loaded
    if (!budgetCategories.value.length) {
        await fetchCategories();
    }

    // Ensure tags is an array early
    if (!Array.isArray(row.tags)) {
        row.tags = row.tags ? [row.tags] : [];
    }

    let matchedCat: Category | undefined;

    // 1) Try matching by id (if present)
    if (row.categoryId != null && String(row.categoryId) !== '') {
        matchedCat = budgetCategories.value.find(c => String(c.id) === String(row.categoryId));
    }

    // 2) Try matching by name (case-insensitive exact)
    if (!matchedCat && row.categoryName) {
        const target = String(row.categoryName).toLowerCase().trim();
        matchedCat = budgetCategories.value.find(c => String(c.name).toLowerCase().trim() === target);
    }

    // 3) Try partial name match as a fallback
    if (!matchedCat && row.categoryName) {
        const target = String(row.categoryName).toLowerCase().trim();
        matchedCat = budgetCategories.value.find(c => String(c.name).toLowerCase().trim().includes(target));
    }

    if (matchedCat) {
        row.categoryId = matchedCat.id;
        row.categoryName = matchedCat.name;
        row.categoryGroupName = matchedCat.groupName;
        // Wait one tick so the editor sees the updated value
        await nextTick();
    } else {
        // For debugging, keep the original categoryName but do not override the user's data
        console.debug('onRowEditInit: no matching category found for', row.categoryName);
    }
}
const onEntrySave = async (event: any) => {
    console.log('Entry saved:', event);

    // Handle data from modal (direct entry object) or inline edit (newData/index wrapper)
    const entryData = event.newData || event;

    // Basic validation
    if (!entryData.name || entryData.name.trim() === '') {
        toast.add({ severity: 'warn', summary: t('home-budget.manage.toasts.validation-error'), detail: t('home-budget.manage.toasts.description-required'), life: 3000 });
        return;
    }
    if (isNaN(Number(entryData.amount))) {
        toast.add({ severity: 'warn', summary: t('home-budget.manage.toasts.validation-error'), detail: t('home-budget.manage.toasts.amount-invalid'), life: 3000 });
        return;
    }
    if (!entryData.categoryId) {
        toast.add({ severity: 'warn', summary: t('home-budget.manage.toasts.validation-error'), detail: t('home-budget.manage.toasts.category-required'), life: 3000 });
        return;
    }

    try {
        let op: 'create' | 'update' | null = null;

        // If it's a new entry (no id) call createEntry
        if (!entryData.id) {
            op = 'create';
            const createReq: CreateEntryRequest = {
                name: entryData.name,
                amount: Number(entryData.amount),
                ledgerId: selectedBudget.value.id,
                categoryId: entryData.categoryId,
                monthBase12: selectedMonth.value + 1,
                year: selectedYear.value.getFullYear(),
                category: entryData.category || null,
                dayOfMonth: entryData.dayOfMonth,
                tags: entryData.tags || [],
                parentEntryId: entryData.parentEntryId || null
            };
            await BudgetService.createEntry(createReq);
        } else {
            op = 'update';
            // Update existing entry
            const updateReq: UpdateEntryRequest = {
                id: entryData.id,
                name: entryData.name,
                amount: Number(entryData.amount),
                categoryId: entryData.categoryId,
                dayOfMonth: entryData.dayOfMonth,
                tags: entryData.tags || []
            };
            await BudgetService.updateEntry(updateReq);
        }

        // Refresh entries
        await fetchEntries();

        // Show success toast
        if (op === 'create') {
            toast.add({
                severity: 'success',
                summary: t('home-budget.manage.toasts.created'),
                detail: t('home-budget.manage.toasts.entry-created'),
                life: 3000
            });
        } else if (op === 'update') {
            toast.add({
                severity: 'success',
                summary: t('home-budget.manage.toasts.updated'),
                detail: t('home-budget.manage.toasts.entry-updated'),
                life: 3000
            });
        }
    } catch (err: any) {
        console.error('Error saving entry', err);
        toast.add({
            severity: 'error',
            summary: t('home-budget.manage.toasts.error'),
            detail: err?.response?.data?.message || t('home-budget.manage.toasts.save-error'),
            life: 4000
        });
    } finally {
        editingEntryRows.value = [];
    }
};

// Deduplicated entry names from current month — used for description autocomplete
const nameSuggestions = computed(() => {
    const seen = new Set<string>();
    const names: string[] = [];
    for (const e of entries.value) {
        if (e.name && !seen.has(e.name)) { seen.add(e.name); names.push(e.name); }
    }
    return names.sort();
});

// Handle split-bill: create all entries in a single batch
async function onBulkSaveEntries(
    items: { name: string; amount: number; categoryId: string; dayOfMonth: number; parentEntryId: string }[]
) {
    if (!selectedBudget.value || !items.length) return;
    try {
        await Promise.all(
            items.map(item =>
                BudgetService.createEntry({
                    name: item.name,
                    amount: item.amount,
                    ledgerId: selectedBudget.value.id,
                    categoryId: item.categoryId,
                    monthBase12: selectedMonth.value + 1,
                    year: selectedYear.value.getFullYear(),
                    category: null,
                    dayOfMonth: item.dayOfMonth,
                    tags: [],
                    parentEntryId: item.parentEntryId,
                })
            )
        );
        await fetchEntries();
        toast.add({
            severity: 'success',
            summary: t('home-budget.manage.toasts.created'),
            detail: t('home-budget.split.created-count', { count: items.length }),
            life: 3000,
        });
    } catch (err: any) {
        toast.add({
            severity: 'error',
            summary: t('home-budget.manage.toasts.error'),
            detail: err?.response?.data?.message || t('home-budget.manage.toasts.save-error'),
            life: 4000,
        });
    }
}

const showManageCategoriesModal = ref(false);

function exportCsv() {
    const header = ['Day', 'Name', 'Amount', 'Group', 'Category', 'Tags']
    const esc = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`
    const lines = entries.value.map(e => [
        e.dayOfMonth,
        esc(e.name),
        e.amount,
        esc(e.categoryGroupName),
        esc(e.categoryName),
        esc((e.tags || []).join(','))
    ].join(','))
    const csv = [header.join(','), ...lines].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const yearVal = selectedYear.value.getFullYear()
    const monthVal = months.value[selectedMonth.value]
    a.href = url
    a.download = `budget-${selectedBudget.value?.name || 'export'}-${monthVal}-${yearVal}.csv`
    a.click()
    URL.revokeObjectURL(url)
}

// Add recurrence dialog state
const showRecurrenceDialog = ref(false);
const recurrenceEntry = ref(null as any);

function openRecurrenceDialog(entry: any) {
    recurrenceEntry.value = entry;
    showRecurrenceDialog.value = true;
}

function onRecurrenceScheduled(payload: any) {
    // stub handler - for now just log, backend integration later
    console.log('Recurrence scheduled (from modal):', payload);
}



</script>

<template>
    <SelectYourBudget v-if="selectedBudget == null" @budgetSelected="budgetSelected" />

    <div v-if="selectedBudget" class="grid grid-cols-12 gap-6">
        <div class="col-span-6 lg:col-span-6 xl:col-span-4">
            <Card
                class="col-span-6 lg:col-span-3 xl:col-span-3 shadow rounded-2xl text-center p-4 hover:shadow-lg transition-all">
                <template #header>
                    <div class="flex justify-center">
                        <i :class="selectedBudget.icon" class="text-4xl text-primary mb-2"></i>
                    </div>
                </template>
                <template #title>
                    <div class="flex items-center justify-center gap-2">
                        <span class="font-semibold text-md">{{ selectedBudget.name }}</span>
                        <Tag v-if="selectedBudget.isShared" :value="t('budget.shared')" severity="info" class="text-xs" />
                    </div>
                    <div v-if="selectedBudget.isShared && selectedBudget.ownerEmail" class="text-xs text-muted-color mt-1">
                        {{ selectedBudget.ownerEmail }}
                    </div>
                </template>
                <template #content>
                    <Button label="" variant="text">
                        <router-link to="/budget/dashboard" class="btn btn-primary">
                            {{ t('home-budget.manage.dashboard') }}
                        </router-link>
                    </Button>
                    <Button label="" variant="text" v-on:click="selectedBudget = null">{{ t('home-budget.manage.switch') }}</Button>
                    <Button label="" variant="text" v-on:click="showManageCategoriesModal = true">{{ t('home-budget.manage.categories') }}</Button>

                </template>
            </Card>

        </div>
        <div class="col-span-6 lg:col-span-6 xl:col-span-2">
            <div
                class="year-div card mb-0 shadow rounded-2xl text-center p-4 hover:shadow-lg transition-all flex items-center justify-center">
                <DatePicker v-model="selectedYear" size="large" view="year" dateFormat="yy" showIcon iconDisplay="input"
                    class="date-picker-no-border" @update:modelValue="onYearChange" />
            </div>
        </div>

        <div class="col-span-12 xl:col-span-6">
            <div class="grid grid-cols-6 gap-2">
                <div v-for="(month, index) in months" :key="index" 
                    v-on:click="selectedMonth = index; periodSelected()">
                    <div 
                        class="cursor-pointer card mb-0 shadow text-center p-4 hover:shadow-lg transition-all flex flex-col justify-between">
                        <div class="flex flex-col items-center justify-center" >
                            <span class="font-medium"
                                :class="{ 'text-xl font-bold text-primary': index === selectedMonth }">
                                {{ month.substring(0, 3) }}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="col-span-12 lg:col-span-12">
        <Card class="card cards">
  <template #header>
    <div class="flex flex-col gap-4 mb-4">

    <!-- ROW: Month + metrics -->
    <div class="flex flex-col md:flex-row md:items-center gap-4">

        <!-- Month (left side) -->
        <div class="flex items-center gap-3">
        <i class="pi pi-calendar text-muted-color text-2xl"></i>
        <span class="text-muted-color font-semibold text-2xl leading-none">
            {{ months[selectedMonth] }} - {{ selectedYear.getFullYear() }}
        </span>
        </div>

        <!-- Metrics (float right on desktop, 2x2 grid on mobile) -->
        <div
        class="
            grid grid-cols-2 gap-4
            md:flex md:flex-row md:items-center md:gap-8
            md:ml-auto
        "
        >

        <!-- Income -->
        <div class="flex items-center gap-2">
            <i class="pi pi-arrow-up text-green-500 text-2xl"></i>
            <div>
            <span class="text-muted-color text-xs block">{{ t('home-budget.manage.income-count', { count: incomeCount }) }}</span>
            <span class="text-green-500 text-lg font-bold">
                {{ totalIncome.toFixed(2) }}
            </span>
            </div>
        </div>

        <!-- Expenses -->
        <div class="flex items-center gap-2">
            <i class="pi pi-arrow-down text-red-500 text-2xl"></i>
            <div>
            <span class="text-muted-color text-xs block">{{ t('home-budget.manage.expenses-count', { count: expenseCount }) }}</span>
            <span class="text-red-500 text-lg font-bold">
                {{ totalExpenses.toFixed(2) }}
            </span>
            </div>
        </div>

        <!-- Balance -->
        <div class="flex items-center gap-2">
            <i class="pi pi-equals"></i>
            <div>
            <span class="text-muted-color text-xs block">{{ t('home-budget.manage.balance') }}</span>
            <span
                class="text-lg font-bold"
                :class="totalDifference >= 0 ? 'text-green-500' : 'text-red-500'"
            >
                {{ (totalDifference >= 0 ? '+' : '-') + Math.abs(totalDifference).toFixed(2) }}
            </span>
            </div>
        </div>

        <!-- Expense Ratio -->
        <div class="flex items-center gap-2">
            <i class="pi pi-percentage"></i>
            <div>
            <span class="text-muted-color text-xs block">{{ t('home-budget.manage.spending-ratio') }}</span>
            <span
                :class="[
                'text-lg font-bold mt-1',
                periodResultPct <= 100 ? 'text-color-primary' : 'text-red-600'
                ]"
            >
                {{ Math.round(periodResultPct || 0) }}
            </span>
            </div>
        </div>

        </div>
    </div>

    <!-- Export action -->
    <div class="flex justify-end">
        <Button
            icon="pi pi-download"
            :label="t('home-budget.manage.export-csv')"
            size="small"
            severity="secondary"
            outlined
            @click="exportCsv"
        />
    </div>
    </div>

  </template>
</Card>

<Card>
    <template #content>
        <EntryTable
            ref="entryTableRef"
            :entries="sortedEntries"
            :groupedCategories="groupedCategories"
            :nameSuggestions="nameSuggestions"
            :month="selectedMonth"
            :year="selectedYear.getFullYear()"
            v-model:editingRows="editingEntryRows"
            @save-entry="onEntrySave"
            @bulk-save-entries="onBulkSaveEntries"
            @edit-init="onRowEditInit"
            @delete-entry="deleteEntry"
            @open-recurrence="openRecurrenceDialog"
            @category-change="onCategoryChange"
            @refresh-entries="fetchEntries"
        />
    </template>
</Card>


</div>
</div>

<ConfirmDialog />
<Toast />

<!-- Delete entry dialog -->
<Dialog
    v-model:visible="showDeleteDialog"
    modal
    :header="t('home-budget.manage.confirm.delete-scope-header', { name: entryToDelete?.name ?? '' })"
    :style="{ width: '400px' }"
>
    <p class="mb-4 text-muted-color text-sm">{{ t('home-budget.manage.confirm.delete-scope-message') }}</p>
    <div class="flex flex-col gap-2">
        <Button
            :label="t('home-budget.manage.confirm.delete-only-this')"
            icon="pi pi-trash"
            severity="danger"
            variant="outlined"
            class="w-full justify-start"
            :disabled="deletePending"
            :loading="deletePending"
            @click="doDeleteSingle"
        />
        <Button
            :label="t('home-budget.manage.confirm.delete-entire-series')"
            icon="pi pi-calendar-times"
            severity="danger"
            class="w-full justify-start"
            :disabled="deletePending"
            :loading="deletePending"
            @click="doDeleteSeries"
        />
    </div>
    <template #footer>
        <Button :label="t('home-budget.manage.confirm.cancel')" text :disabled="deletePending" @click="showDeleteDialog = false" />
    </template>
</Dialog>

<!-- Manage categories modal -->
<ManageCategoriesModal v-if="selectedBudget" v-model="showManageCategoriesModal" :categories="budgetCategories" :ledger-id="selectedBudget.id" @saved="fetchCategories" :selected-month-entries="sortedEntries" />

<!-- Recurrence modal -->
<EntryRecurrenceModal v-model="showRecurrenceDialog" :entry="recurrenceEntry" :ledger-id="selectedBudget?.id" @scheduled="onRecurrenceScheduled" />

</template>

<style scoped lang="scss">
.year-div {
    padding: 0%;
    height: 100%;
}

.selected-budget-div {
    padding: 0%;
    height: 100%;
    cursor: pointer;
}

:deep(.p-datepicker) {
    width: 100%;
    height: 100%;
    border-radius: 0.5rem;
    background-color: transparent !important;
    border: none !important;
}

:deep(.p-datepicker-input) {
    border: none !important;
    background-color: transparent !important;
    text-align: center;
}

.items-and-chart-div {
    min-height: 35rem;
    max-height: 35rem;
}
</style>