<script setup lang="ts">
import GroupEntriesModal from '@/components/budget/GroupEntriesModal.vue';
import { Budget, BudgetService, Category, Entry, GetMonthlyResultResponse } from '@/services/BudgetService';
import { LedgerShareService, type LedgerShareDto } from '@/services/LedgerShareService';
import Chart from 'primevue/chart';
import ProgressSpinner from 'primevue/progressspinner';
import InlineMessage from 'primevue/inlinemessage';
import { useToast } from 'primevue/usetoast';
import { useConfirm } from 'primevue/useconfirm';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import SelectYourBudget from './SelectYourBudget.vue';
import { EntryHelper } from '@/utils/EntriesHelper';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
const confirm = useConfirm();

// ===== CONSTANTS =====
const INCOME_GROUP = 'income' as const;
const MONTHS_TO_PRELOAD = 3;
const TOAST_DURATION = {
    SHORT: 2000,
    MEDIUM: 2500,
    LONG: 4000
} as const;

const CHART_COLORS = [
    'rgba(255, 99, 132, 0.7)',
    'rgba(54, 162, 235, 0.7)',
    'rgba(255, 206, 86, 0.7)',
    'rgba(75, 192, 192, 0.7)',
    'rgba(153, 102, 255, 0.7)',
    'rgba(255, 159, 64, 0.7)',
    'rgba(199, 199, 199, 0.7)',
    'rgba(83, 102, 255, 0.7)',
    'rgba(255, 99, 255, 0.7)',
    'rgba(99, 255, 132, 0.7)',
] as const;

const THRESHOLDS = {
    incomeSaving: {
        greenPct: 100,
        yellowPct: 80
    },
    needWant: {
        greenMaxPct: 100,
        yellowMinPct: 101,
        yellowMaxPct: 120,
        redPct: 120
    }
} as const;

const PREFERRED_GROUP_ORDER = ['Need', 'Want', 'Saving'] as const;

// ===== TYPES =====
interface MonthToLoad {
    year: number;
    month: number;
}

interface GroupTarget {
    groupName: string;
    expected: number;
    made: number;
    expectedPct: number;
    count: number;
}

interface CategoryTarget {
    categoryName: string;
    groupName?: string;
    expected: number;
    made: number;
    expectedPct: number;
}

interface IncomeCategory {
    categoryName: string;
    made: number;
    madePct: number;
}

interface DataAggregation {
    income: number;
    expenses: number;
    groupMade: Record<string, number>;
    groupCount: Record<string, number>;
    categoryMade: Record<string, { name: string; groupName?: string; total: number }>;
}

// ===== STATE =====
const selectedBudget = ref<Budget | null>(null);
const selectedYear = ref<Date>(new Date());
const selectedBudgetCategories = ref<Category[]>([]);
const selectedMonths = ref<Record<number, number[]>>({});
const selectedPeriodEntries = ref<GetMonthlyResultResponse[]>([]);

const isLoadingCategories = ref(false);
const loadingError = ref<string | null>(null);

// ===== SHARE STATE =====
const shareDialogVisible = ref(false);
const shareEmail = ref('');
const shareAccessLevel = ref<'read' | 'write'>('read');
const sharing = ref(false);
const ledgerShares = ref<LedgerShareDto[]>([]);
const accessLevelOptions = [
    { label: t('budget.read-only'), value: 'read' },
    { label: t('budget.read-write'), value: 'write' }
];

const isOwner = computed(() => !selectedBudget.value?.isShared);
const isReadOnly = computed(() => selectedBudget.value?.isShared && selectedBudget.value?.accessLevel === 'read');

function openShareDialog() {
    shareEmail.value = '';
    shareAccessLevel.value = 'read';
    shareDialogVisible.value = true;
    loadShares();
}

async function loadShares() {
    if (!selectedBudget.value) return;
    const result = await LedgerShareService.getLedgerShares(selectedBudget.value.id);
    if (result.success) {
        ledgerShares.value = result.shares;
    }
}

async function submitShare() {
    if (!selectedBudget.value || !shareEmail.value.trim()) {
        toast.add({ severity: 'warn', summary: t('common.warning'), detail: t('budget.email-required'), life: 3000 });
        return;
    }
    sharing.value = true;
    try {
        const result = await LedgerShareService.shareLedger({
            ledgerId: selectedBudget.value.id,
            sharedWithEmail: shareEmail.value.trim(),
            accessLevel: shareAccessLevel.value
        });
        if (result.success) {
            toast.add({ severity: 'success', summary: t('common.success'), detail: t('budget.share-success'), life: 3000 });
            shareEmail.value = '';
            await loadShares();
        } else {
            toast.add({ severity: 'error', summary: t('common.error'), detail: result.message, life: 4000 });
        }
    } catch (e: any) {
        toast.add({ severity: 'error', summary: t('common.error'), detail: e.message, life: 4000 });
    } finally {
        sharing.value = false;
    }
}

function confirmDeleteShare(share: LedgerShareDto) {
    confirm.require({
        message: t('budget.confirm-remove-share', { email: share.sharedWithEmail }),
        header: t('budget.remove-share'),
        icon: 'pi pi-exclamation-triangle',
        acceptClass: 'p-button-danger',
        accept: () => deleteShare(share),
        reject: () => {}
    });
}

async function deleteShare(share: LedgerShareDto) {
    const result = await LedgerShareService.deleteShare(share.id);
    if (result.success) {
        toast.add({ severity: 'success', summary: t('common.success'), detail: t('budget.share-removed'), life: 3000 });
        await loadShares();
    } else {
        toast.add({ severity: 'error', summary: t('common.error'), detail: result.message, life: 4000 });
    }
}

const totalIncome = ref(0);
const totalExpenses = ref(0);
const groupTargets = ref<GroupTarget[]>([]);
const categoryTargets = ref<CategoryTarget[]>([]);

// Modal state
const showGroupEntriesModal = ref(false);
const groupEntriesModalResults = ref<GetMonthlyResultResponse[]>([]);
const selectedGroupName = ref<string>('');

const toast = useToast();

// Array of month names (translated)
const months = computed(() => [
    t('home-budget.months.january'), t('home-budget.months.february'), t('home-budget.months.march'),
    t('home-budget.months.april'), t('home-budget.months.may'), t('home-budget.months.june'),
    t('home-budget.months.july'), t('home-budget.months.august'), t('home-budget.months.september'),
    t('home-budget.months.october'), t('home-budget.months.november'), t('home-budget.months.december')
]);

// ===== COMPUTED PROPERTIES =====
const totalSelectedMonths = computed(() => {
    return Object.values(selectedMonths.value).reduce((sum, arr) => sum + arr.length, 0);
});

const periodResult = computed(() => totalIncome.value - totalExpenses.value);

const periodResultPct = computed(() => {
    if (totalIncome.value === 0) return 0;
    return (totalExpenses.value / totalIncome.value) * 100;
});

const nonIncomeGroupTargets = computed(() => {
    return groupTargets.value.filter(gt => !isIncomeGroup(gt.groupName));
});

const incomeCategoryTargets = computed<IncomeCategory[]>(() => {
    const incomeMap: Record<string, { name: string; total: number }> = {};

    selectedPeriodEntries.value.forEach(month => {
        month.entries?.forEach(entry => {
            const group = getEntryGroup(entry);

            if (isIncomeGroup(group)) {
                const displayName = entry.categoryName || entry.category?.name || entry.name || 'Unknown';
                const keyName = displayName.trim();

                if (!incomeMap[keyName]) {
                    incomeMap[keyName] = {
                        name: displayName,
                        total: 0
                    };
                }

                incomeMap[keyName].total += Math.abs(safeNumber(entry.amount));
            }
        });
    });

    return Object.values(incomeMap)
        .map(item => ({
            categoryName: item.name,
            made: item.total,
            madePct: totalIncome.value > 0 ? (item.total / totalIncome.value) * 100 : 0
        }))
        .sort((a, b) => b.made - a.made);
});

// Add chart view state
const chartView = ref<'category' | 'group'>('group');

// Rename existing chartData to chartDataByCategory
const chartDataByCategory = computed(() => {
    const sortedMonths: Array<{ year: number; month: number; label: string }> = [];

    Object.keys(selectedMonths.value).forEach(yearStr => {
        const year = parseInt(yearStr);
        const monthIndices = selectedMonths.value[year];
        monthIndices?.forEach(monthIndex => {
            sortedMonths.push({
                year,
                month: monthIndex + 1,
                label: `${months.value[monthIndex].substring(0, 3)} ${year}`
            });
        });
    });

    sortedMonths.sort((a, b) => {
        if (a.year !== b.year) return a.year - b.year;
        return a.month - b.month;
    });

    const expenseCategories = new Set<string>();
    selectedPeriodEntries.value.forEach(month => {
        month.entries?.forEach(entry => {
            const group = getEntryGroup(entry);
            if (!isIncomeGroup(group)) {
                const categoryName = entry.categoryName || entry.category?.name || entry.name || 'Unknown';
                expenseCategories.add(categoryName);
            }
        });
    });

    const categoryColors: Record<string, string> = {};
    Array.from(expenseCategories).forEach((cat, idx) => {
        categoryColors[cat] = CHART_COLORS[idx % CHART_COLORS.length];
    });

    const datasets: any[] = [];

    expenseCategories.forEach(categoryName => {
        const data = sortedMonths.map(({ year, month }) => {
            const monthData = selectedPeriodEntries.value.find(
                m => m.year === year && m.monthBase12 === month
            );

            if (!monthData) return 0;

            const total = monthData.entries
                ?.filter(entry => {
                    const group = getEntryGroup(entry);
                    if (isIncomeGroup(group)) return false;

                    const entryCategory = entry.categoryName || entry.category?.name || entry.name || 'Unknown';
                    return entryCategory === categoryName;
                })
                .reduce((sum, entry) => sum + Math.abs(safeNumber(entry.amount)), 0) || 0;

            return total;
        });

        datasets.push({
            type: 'bar',
            label: translateCategoryName(categoryName),
            data,
            backgroundColor: categoryColors[categoryName],
            borderColor: categoryColors[categoryName].replace('0.7', '1'),
            borderWidth: 1,
            stack: 'expenses'
        });
    });

    const incomeData = sortedMonths.map(({ year, month }) => {
        const monthData = selectedPeriodEntries.value.find(
            m => m.year === year && m.monthBase12 === month
        );

        if (!monthData) return 0;

        const total = monthData.entries
            ?.filter(entry => isIncomeGroup(getEntryGroup(entry)))
            .reduce((sum, entry) => sum + Math.abs(safeNumber(entry.amount)), 0) || 0;

        return total;
    });

    datasets.push({
        type: 'line',
        label: t('home-budget.dashboard.income'),
        data: incomeData,
        borderColor: 'rgba(34, 197, 94, 1)',
        backgroundColor: 'rgba(34, 197, 94, 0.1)',
        borderWidth: 3,
        fill: false,
        tension: 0.4,
        pointRadius: 5,
        pointHoverRadius: 7
    });

    return {
        labels: sortedMonths.map(m => m.label),
        datasets
    };
});

// Add new chartDataByGroup computed
const chartDataByGroup = computed(() => {
    const sortedMonths: Array<{ year: number; month: number; label: string }> = [];

    Object.keys(selectedMonths.value).forEach(yearStr => {
        const year = parseInt(yearStr);
        const monthIndices = selectedMonths.value[year];
        monthIndices?.forEach(monthIndex => {
            sortedMonths.push({
                year,
                month: monthIndex + 1,
                label: `${months.value[monthIndex].substring(0, 3)} ${year}`
            });
        });
    });

    sortedMonths.sort((a, b) => {
        if (a.year !== b.year) return a.year - b.year;
        return a.month - b.month;
    });

    // Collect all expense groups
    const expenseGroups = new Set<string>();
    selectedPeriodEntries.value.forEach(month => {
        month.entries?.forEach(entry => {
            const group = getEntryGroup(entry);
            if (!isIncomeGroup(group)) {
                expenseGroups.add(group);
            }
        });
    });

    // Define colors for groups
    const groupColors: Record<string, string> = {
        'Need': 'rgba(239, 68, 68, 0.7)',      // red
        'Want': 'rgba(251, 191, 36, 0.7)',     // amber
        'Saving': 'rgba(34, 197, 94, 0.7)',    // green
    };

    const datasets: any[] = [];

    // Create dataset for each group
    expenseGroups.forEach((groupName, idx) => {
        const data = sortedMonths.map(({ year, month }) => {
            const monthData = selectedPeriodEntries.value.find(
                m => m.year === year && m.monthBase12 === month
            );

            if (!monthData) return 0;

            const total = monthData.entries
                ?.filter(entry => {
                    const group = getEntryGroup(entry);
                    return group === groupName;
                })
                .reduce((sum, entry) => sum + Math.abs(safeNumber(entry.amount)), 0) || 0;

            return total;
        });

        const color = groupColors[groupName] || CHART_COLORS[idx % CHART_COLORS.length];

        datasets.push({
            type: 'bar',
            label: translateGroupName(groupName),
            data,
            backgroundColor: color,
            borderColor: color.replace('0.7', '1'),
            borderWidth: 1,
            stack: 'expenses'
        });
    });

    // Add income line
    const incomeData = sortedMonths.map(({ year, month }) => {
        const monthData = selectedPeriodEntries.value.find(
            m => m.year === year && m.monthBase12 === month
        );

        if (!monthData) return 0;

        const total = monthData.entries
            ?.filter(entry => isIncomeGroup(getEntryGroup(entry)))
            .reduce((sum, entry) => sum + Math.abs(safeNumber(entry.amount)), 0) || 0;

        return total;
    });

    datasets.push({
        type: 'line',
        label: t('home-budget.dashboard.income'),
        data: incomeData,
        borderColor: 'rgba(34, 197, 94, 1)',
        backgroundColor: 'rgba(34, 197, 94, 0.1)',
        borderWidth: 3,
        fill: false,
        tension: 0.4,
        pointRadius: 5,
        pointHoverRadius: 7
    });

    return {
        labels: sortedMonths.map(m => m.label),
        datasets
    };
});

const chartOptions = ref({
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
        mode: 'index' as const,
        intersect: false
    },
    plugins: {
        legend: {
            position: 'bottom' as const,
            labels: {
                boxWidth: 12,
                padding: 10,
                font: {
                    size: 11
                },
                usePointStyle: true
            }
        },
        tooltip: {
            callbacks: {
                label: function (context: any) {
                    let label = context.dataset.label || '';
                    if (label) {
                        label += ': ';
                    }
                    label += formatCurrency(context.parsed.y);
                    return label;
                }
            }
        }
    },
    scales: {
        x: {
            stacked: true,
            grid: {
                display: false
            }
        },
        y: {
            stacked: true,
            beginAtZero: true,
            ticks: {
                callback: function (value: any) {
                    return formatCurrency(value);
                }
            }
        }
    }
});

// ===== UTILITY FUNCTIONS =====
function getEntryGroup(entry: any): string {
    return entry.categoryGroupName || entry.category?.groupName || 'Other';
}

function isIncomeGroup(groupName: string): boolean {
    return (groupName || '').toLowerCase() === INCOME_GROUP;
}

function safeNumber(value: any): number {
    const num = Number(value);
    return isNaN(num) ? 0 : num;
}

function formatCurrency(value: number, currency: string = 'BRL'): string {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(value);
}

// ===== TRANSLATION HELPERS =====
const GROUP_NAME_MAP: Record<string, string> = {
    'need': 'home-budget.dashboard.groups.need',
    'want': 'home-budget.dashboard.groups.want',
    'saving': 'home-budget.dashboard.groups.saving',
    'income': 'home-budget.dashboard.groups.income',
    'other': 'home-budget.dashboard.groups.other',
};

// Maps known template category names (any language) to locale keys
const CATEGORY_NAME_MAP: Record<string, string> = {
    // English names
    'fixed expenses': 'home-budget.create.categories.fixed-expenses',
    'education': 'home-budget.create.categories.education',
    'lifestyle & leisure': 'home-budget.create.categories.lifestyle',
    'future': 'home-budget.create.categories.future',
    'asset building': 'home-budget.create.categories.asset-building',
    'kids': 'home-budget.create.categories.kids',
    'health & wellness': 'home-budget.create.categories.health',
    'capital preservation': 'home-budget.create.categories.capital-preservation',
    'earnings': 'home-budget.create.categories.earnings',
    // Portuguese names
    'despesas fixas': 'home-budget.create.categories.fixed-expenses',
    'educação': 'home-budget.create.categories.education',
    'estilo de vida & lazer': 'home-budget.create.categories.lifestyle',
    'futuro': 'home-budget.create.categories.future',
    'construção de patrimônio': 'home-budget.create.categories.asset-building',
    'filhos': 'home-budget.create.categories.kids',
    'saúde & bem-estar': 'home-budget.create.categories.health',
    'preservação de capital': 'home-budget.create.categories.capital-preservation',
    'rendimentos': 'home-budget.create.categories.earnings',
    // Spanish names
    'gastos fijos': 'home-budget.create.categories.fixed-expenses',
    'educación': 'home-budget.create.categories.education',
    'estilo de vida y ocio': 'home-budget.create.categories.lifestyle',
    'construcción de patrimonio': 'home-budget.create.categories.asset-building',
    'hijos': 'home-budget.create.categories.kids',
    'salud y bienestar': 'home-budget.create.categories.health',
    'preservación de capital': 'home-budget.create.categories.capital-preservation',
    'ingresos': 'home-budget.create.categories.earnings',
};

function translateGroupName(name: string): string {
    const key = GROUP_NAME_MAP[(name || '').toLowerCase()];
    return key ? t(key) : name;
}

function translateCategoryName(name: string): string {
    const key = CATEGORY_NAME_MAP[(name || '').toLowerCase()];
    return key ? t(key) : name;
}

function formatMonthYear(year: number, monthBase12: number): string {
    const mName = months.value[monthBase12 - 1] ?? String(monthBase12);
    return `${mName} ${year}`;
}

function getSelectedForYear(year?: number): number[] {
    const y = typeof year === 'number' ? year : selectedYear.value.getFullYear();
    if (!selectedMonths.value[y]) {
        selectedMonths.value[y] = [];
    }
    return selectedMonths.value[y];
}

function isSelected(index: number, year?: number): boolean {
    return getSelectedForYear(year).includes(index);
}

// ===== STATUS & STYLING HELPERS =====
function getStatusForGroup(t: { made: number; expected: number }, groupName: string): string {
    if (!t.expected || t.expected <= 0) return 'gray';
    const pct = (t.made / t.expected) * 100;
    const g = (groupName || '').toLowerCase();

    if (g === INCOME_GROUP || g === 'saving' || g === 'future') {
        if (pct >= THRESHOLDS.incomeSaving.greenPct) return 'green';
        if (pct >= THRESHOLDS.incomeSaving.yellowPct) return 'yellow';
        return 'red';
    }

    if (pct > THRESHOLDS.needWant.redPct) return 'red';
    if (pct >= THRESHOLDS.needWant.yellowMinPct && pct <= THRESHOLDS.needWant.yellowMaxPct) return 'yellow';
    return 'green';
}

function fillBarClass(t: { made: number; expected: number; groupName?: string }): string {
    const status = getStatusForGroup(t, t.groupName || '');
    const classMap: Record<string, string> = {
        green: 'bg-green-400',
        yellow: 'bg-yellow-400',
        red: 'bg-red-400'
    };
    return classMap[status] || 'bg-gray-300';
}

function fillIndicatorClass(t: { made: number; expected: number; groupName?: string }): string {
    const status = getStatusForGroup(t, t.groupName || '');
    const classMap: Record<string, string> = {
        green: 'bg-green-300',
        yellow: 'bg-yellow-300',
        red: 'bg-red-300'
    };
    return classMap[status] || 'bg-gray-300';
}

function amountTextClass(t: { made: number; expected: number; groupName?: string }): string {
    const status = getStatusForGroup(t, t.groupName || '');
    const classMap: Record<string, string> = {
        green: 'text-green-600',
        yellow: 'text-yellow-600',
        red: 'text-red-600'
    };
    return classMap[status] || 'text-color-secondary';
}

function barWidth({ expectedPct }) { return Math.min(expectedPct, 100) + '%' }

function barWidthByExpenses(made: number): string {
    if (!totalExpenses.value || totalExpenses.value === 0) return '0%';
    const pct = (made / totalExpenses.value) * 100;
    return Math.min(pct, 100) + '%';
}

function formatMadePercent(t: { made: number; expected: number }): string {
    if (!totalIncome.value || totalIncome.value === 0) return '-';
    const pct = (t.made / totalIncome.value) * 100;
    return `${Math.round(pct)}%`;
}

function formatDifference(made: number, expected: number): { value: string; isPositive: boolean } {
    const diff = made - expected;
    return {
        value: formatCurrency(Math.abs(diff)),
        isPositive: diff >= 0
    };
}

// ===== DATA LOADING FUNCTIONS =====
function appendMonthEntries(result: GetMonthlyResultResponse): void {
    const exists = selectedPeriodEntries.value.some(
        e => e.year === result.year && e.monthBase12 === result.monthBase12
    );

    if (!exists) {
        selectedPeriodEntries.value.push(result);
    }
}

async function getSelectedMonthEntries(year: number, month: number): Promise<GetMonthlyResultResponse | null> {
    if (!selectedBudget.value) return null;

    try {
        const entries = await BudgetService.getEntries(selectedBudget.value.id, month - 1, year) || [];

        EntryHelper.applyParentChildAmountAdjustments(entries);

        return {
            year,
            monthBase12: month,
            entries
        };
    } catch (err) {
        console.error('Error loading monthly entries:', err);
        throw err;
    }
}



async function loadAndAppendMonth(
    year: number,
    monthBase12: number,
    retries = 2
): Promise<boolean> {
    const monthLabel = formatMonthYear(year, monthBase12);

    try {
        const data = await getSelectedMonthEntries(year, monthBase12);

        if (data) {
            appendMonthEntries(data);
            return true;
        }
        return false;
    } catch (err) {
        console.error(`Error loading ${monthLabel}:`, err);

        if (retries > 0) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            return loadAndAppendMonth(year, monthBase12, retries - 1);
        }

        loadingError.value = t('home-budget.dashboard.toasts.load-failed-detail', { month: monthLabel });
        toast.add({
            severity: 'error',
            summary: t('home-budget.dashboard.toasts.load-failed'),
            detail: t('home-budget.dashboard.toasts.load-failed-detail', { month: monthLabel }),
            life: TOAST_DURATION.LONG
        });
        return false;
    }
}

async function toggleMonth(index: number): Promise<void> {

    const year = selectedYear.value.getFullYear();
    const arr = getSelectedForYear(year);
    const i = arr.indexOf(index);
    const monthName = months.value[index];

    if (i === -1) {
        arr.push(index);

        const success = await loadAndAppendMonth(year, index + 1);

        if (success) {
            toast.add({
                severity: 'success',
                summary: t('home-budget.dashboard.toasts.added'),
                detail: `${monthName} ${year}`,
                life: TOAST_DURATION.SHORT
            });
            calculate();
        } else {
            arr.splice(arr.indexOf(index), 1);
        }
    } else {
        arr.splice(i, 1);
        selectedPeriodEntries.value = selectedPeriodEntries.value.filter(
            entry => !(entry.year === year && entry.monthBase12 === index + 1)
        );

        toast.add({
            severity: 'info',
            summary: t('home-budget.dashboard.toasts.removed'),
            detail: `${monthName} ${year}`,
            life: TOAST_DURATION.SHORT
        });

        calculate();
    }
}

// ===== CALCULATION FUNCTIONS =====
function calculate(): void {
    if (!selectedBudgetCategories.value.length) {
        return;
    }

    const aggregation: DataAggregation = {
        income: 0,
        expenses: 0,
        groupMade: {},
        groupCount: {},
        categoryMade: {}
    };

    selectedPeriodEntries.value.forEach(month => {
        month.entries?.forEach(entry => {
            const group = getEntryGroup(entry);
            const amount = safeNumber(entry.amount);
            const absAmount = Math.abs(amount);

            if (isIncomeGroup(group)) {
                aggregation.income += absAmount;
            } else {
                aggregation.expenses += absAmount;

                const categoryName = entry.categoryName || entry.category?.name || entry.name || 'Unknown';
                const key = categoryName.trim();

                if (!aggregation.categoryMade[key]) {
                    aggregation.categoryMade[key] = {
                        name: categoryName,
                        groupName: entry.categoryGroupName || entry.category?.groupName,
                        total: 0
                    };
                }
                aggregation.categoryMade[key].total += absAmount;
            }

            aggregation.groupMade[group] = (aggregation.groupMade[group] || 0) + absAmount;
            aggregation.groupCount[group] = (aggregation.groupCount[group] || 0) + 1;
        });
    });

    totalIncome.value = aggregation.income;
    totalExpenses.value = aggregation.expenses;

    const expectedMap: Record<string, number> = {};
    const pctMap: Record<string, number> = {};

    selectedBudgetCategories.value.forEach(cat => {
        const group = cat.groupName || 'Other';
        if (isIncomeGroup(group)) return;

        const targetPct = safeNumber(cat.targetAllocation) / 100;
        expectedMap[group] = (expectedMap[group] || 0) + (aggregation.income * targetPct);
        pctMap[group] = (pctMap[group] || 0) + safeNumber(cat.targetAllocation);
    });

    groupTargets.value = Array.from(PREFERRED_GROUP_ORDER).map(g => ({
        groupName: g,
        expected: expectedMap[g] || 0,
        made: aggregation.groupMade[g] || 0,
        expectedPct: pctMap[g] || 0,
        count: aggregation.groupCount[g] || 0
    }));

    Object.keys(expectedMap).forEach(g => {
        if (!PREFERRED_GROUP_ORDER.includes(g as any)) {
            groupTargets.value.push({
                groupName: g,
                expected: expectedMap[g],
                made: aggregation.groupMade[g] || 0,
                expectedPct: pctMap[g] || 0,
                count: aggregation.groupCount[g] || 0
            });
        }
    });

    Object.keys(aggregation.groupMade).forEach(g => {
        if (!groupTargets.value.some(x => x.groupName === g)) {
            groupTargets.value.push({
                groupName: g,
                expected: 0,
                made: aggregation.groupMade[g],
                expectedPct: 0,
                count: aggregation.groupCount[g] || 0
            });
        }
    });

    const catExpectedMap: Record<string, number> = {};
    const catPctMap: Record<string, number> = {};

    selectedBudgetCategories.value.forEach(cat => {
        if (isIncomeGroup(cat.groupName || '')) return;

        catExpectedMap[cat.name] = aggregation.income * (safeNumber(cat.targetAllocation) / 100);
        catPctMap[cat.name] = safeNumber(cat.targetAllocation);
    });

    categoryTargets.value = Object.keys(catExpectedMap)
        .map(catName => {
            const budgetCat = selectedBudgetCategories.value.find(c => c.name === catName);
            const madeCat = aggregation.categoryMade[catName];

            return {
                categoryName: catName,
                groupName: budgetCat?.groupName || madeCat?.groupName,
                expected: catExpectedMap[catName] || 0,
                made: madeCat?.total || 0,
                expectedPct: catPctMap[catName] || 0
            };
        })
        .sort((a, b) => b.made - a.made);
}

// ===== BUDGET SELECTION =====
function budgetSelected(budget: Budget): void {
    selectedBudget.value = budget;
    fetchCategories();
}

async function fetchCategories(): Promise<void> {
    if (!selectedBudget.value) return;

    isLoadingCategories.value = true;

    try {
        const response = await BudgetService.getCategories(selectedBudget.value.id);
        selectedBudgetCategories.value = response || [];
        calculate();
    } catch (error) {
        console.error('Error fetching categories:', error);
        toast.add({
            severity: 'error',
            summary: t('home-budget.dashboard.toasts.error'),
            detail: t('home-budget.dashboard.toasts.error-categories'),
            life: TOAST_DURATION.LONG
        });
    } finally {
        isLoadingCategories.value = false;
    }
}

// ===== MODAL FUNCTIONS =====
function openGroupEntries(gt: { groupName: string; count?: number }): void {
    if (!gt?.groupName || !gt.count) return;

    const results: GetMonthlyResultResponse[] = [];

    selectedPeriodEntries.value.forEach(month => {
        const filtered = (month.entries || []).filter(e => {
            const g = getEntryGroup(e);
            return g === gt.groupName;
        });

        if (filtered.length > 0) {
            results.push({
                year: month.year,
                monthBase12: month.monthBase12,
                entries: filtered
            });
        }
    });

    groupEntriesModalResults.value = results;
    selectedGroupName.value = gt.groupName;
    showGroupEntriesModal.value = true;
}

// ===== LIFECYCLE HOOKS =====
onMounted(() => {
    const now = new Date();
    const monthsToLoad: MonthToLoad[] = [];

    for (let i = MONTHS_TO_PRELOAD - 1; i >= 0; i--) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
        monthsToLoad.push({
            year: date.getFullYear(),
            month: date.getMonth()
        });
    }

    monthsToLoad.forEach(({ year, month }) => {
        const arr = getSelectedForYear(year);
        if (!arr.includes(month)) {
            arr.push(month);
        }
    });

    const loadMonths = async () => {
        loadingError.value = null;

        let successCount = 0;

        for (const { year, month } of monthsToLoad) {
            const success = await loadAndAppendMonth(year, month + 1);
            if (success) successCount++;
        }

        if (successCount === monthsToLoad.length) {
            toast.add({
                severity: 'success',
                summary: t('home-budget.dashboard.toasts.complete'),
                detail: t('home-budget.dashboard.toasts.loaded-months', { count: successCount }),
                life: TOAST_DURATION.MEDIUM
            });
        } else if (successCount > 0) {
            toast.add({
                severity: 'warn',
                summary: t('home-budget.dashboard.toasts.partially-loaded'),
                detail: t('home-budget.dashboard.toasts.loaded-partial', { loaded: successCount, total: monthsToLoad.length }),
                life: TOAST_DURATION.LONG
            });
        }

        calculate();
    };

    let stopWatch: (() => void) | null = null;

    if (selectedBudget.value) {
        loadMonths();
    } else {
        stopWatch = watch(selectedBudget, (val) => {
            if (val) {
                loadMonths();
                stopWatch?.();
            }
        });
    }

    onUnmounted(() => {
        stopWatch?.();
    });
});

// Add computed property to separate savings from other expenses
const expenseCategoryTargets = computed(() => {
    return categoryTargets.value
        .filter(c => (c.groupName || '').toLowerCase() !== 'saving')
        .sort((a, b) => b.made - a.made); // Sort by total, higher first
});

const savingsCategoryTargets = computed(() => {
    return categoryTargets.value
        .filter(c => (c.groupName || '').toLowerCase() === 'saving')
        .sort((a, b) => b.made - a.made);
});

</script>

<template>
    <SelectYourBudget v-if="selectedBudget == null" @budgetSelected="budgetSelected" />

    <div v-if="selectedBudget" class="grid grid-cols-12 gap-6">
        <Toast />

        <!-- Budget Selection Card -->
        <div class="col-span-6 lg:col-span-6 xl:col-span-4">
            <Card class="shadow rounded-2xl text-center p-4 hover:shadow-lg transition-all">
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
                    <div class="flex flex-wrap justify-center gap-1">
                        <Button v-if="!isReadOnly" label="" variant="text" size="small">
                            <router-link to="/budget/manage" class="btn btn-primary">
                                {{ t('home-budget.dashboard.manage') }}
                            </router-link>
                        </Button>
                        <Button label="" variant="text" size="small" @click="selectedBudget = null">{{ t('home-budget.dashboard.switch') }}</Button>
                        <Button v-if="isOwner" icon="pi pi-share-alt" text rounded severity="secondary" v-tooltip="t('budget.share')" @click="openShareDialog" />
                    </div>
                </template>
            </Card>
        </div>

        <!-- Year Selection -->
        <div class="col-span-6 lg:col-span-6 xl:col-span-2">
            <div class="year-div card mb-0 shadow rounded-2xl text-center p-4 hover:shadow-lg transition-all flex items-center justify-center">
                <DatePicker 
                    v-model="selectedYear" 
                    size="large" 
                    view="year" 
                    dateFormat="yy" 
                    showIcon 
                    iconDisplay="input"
                    class="date-picker-no-border"
                />
            </div>
        </div>

        <!-- Month Selection Grid -->
        <div class="col-span-12 xl:col-span-6">
            <div class="grid grid-cols-6 gap-2">
                <div v-for="(month, index) in months" :key="index" class="col-span-1">
                    <div
                        class="month-card relative cursor-pointer card mb-0 shadow rounded-2xl text-center p-4 hover:shadow-lg transition-all flex flex-col justify-between"
                        :class="{ 'selected-month': isSelected(index) }"
                        @click="toggleMonth(index)"
                    >
                        <button 
                            type="button" 
                            :title="isSelected(index) ? t('home-budget.dashboard.remove-month') : t('home-budget.dashboard.add-month')" 
                            class="toggle-icon absolute top-2 right-2 p-1 rounded-full hover:bg-primary/20"
                            @click.stop="toggleMonth(index)"
                        >
                            <i :class="isSelected(index) ? 'pi pi-minus text-red-500' : 'pi pi-plus text-primary'"></i>
                        </button>
                        <div class="flex flex-col items-center justify-center">
                            <span 
                                class="font-medium"
                                :class="{ 'text-xl font-bold text-primary': isSelected(index) }"
                            >
                                {{ month.substring(0, 3) }}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Summary Cards - 4 separate cards -->
    <div id="result-summary-cards" class="col-span-12 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <!-- Totals Card -->
        <Card class="card shadow rounded-2xl hover:shadow-lg transition-all h-full">
            <template #header>
                <div class="flex justify-between items-center mb-2">
                    <span class="font-semibold">{{ t('home-budget.dashboard.totals') }}</span>
                    <span class="text-xs text-color-secondary">{{ t('home-budget.dashboard.months-count', { count: totalSelectedMonths }) }}</span>
                </div>
            </template>

            <template #content>
                <div class="flex flex-col gap-3">
                    <div class="flex items-center justify-between">
                        <div class="flex items-center gap-2">
                            <i class="pi pi-arrow-up text-green-500"></i>
                            <div class="text-xs text-color-secondary">{{ t('home-budget.dashboard.income') }}</div>
                        </div>
                        <div class="text-sm font-bold">{{ formatCurrency(totalIncome) }}</div>
                    </div>

                    <div class="flex items-center justify-between">
                        <div class="flex items-center gap-2">
                            <i class="pi pi-arrow-down text-red-500"></i>
                            <div class="text-xs text-color-secondary">{{ t('home-budget.dashboard.expenses') }}</div>
                        </div>
                        <div class="text-sm font-bold">{{ formatCurrency(totalExpenses) }}</div>
                    </div>

                    <div class="border-t pt-2 mt-1">
                        <div class="flex items-center justify-between">
                            <div class="flex items-center gap-2">
                                <i class="pi pi-equals text-primary"></i>
                                <div class="text-xs text-color-secondary">{{ t('home-budget.dashboard.balance') }}</div>
                            </div>
                            <div :class="['text-sm font-bold', periodResult >= 0 ? 'text-green-600' : 'text-red-600']">
                                {{ formatCurrency(periodResult) }}
                            </div>
                        </div>
                    </div>

                    <div class="flex items-center justify-between">
                        <div class="flex items-center gap-2">
                            <i class="pi pi-percentage text-primary"></i>
                            <div class="text-xs text-color-secondary">{{ t('home-budget.dashboard.spending-ratio') }}</div>
                        </div>
                        <div :class="['text-sm font-bold', periodResultPct <= 100 ? 'text-color-primary' : 'text-red-600']">
                            {{ Math.round(periodResultPct || 0) }}%
                        </div>
                    </div>
                </div>
            </template>
        </Card>

        <!-- Group Cards (Need, Want, Saving) -->
        <Card 
            v-for="gt in nonIncomeGroupTargets.filter(g => ['Need', 'Want', 'Saving'].includes(g.groupName))" 
            :key="gt.groupName"
            class="card shadow rounded-2xl hover:shadow-lg transition-all cursor-pointer h-full"
            @click="openGroupEntries(gt)"
        >
            <template #header>
                <div class="flex justify-between items-center mb-2 min-h-[24px]">
                    <div class="flex items-center gap-2">
                        <div
                            class="w-3 h-3 rounded-full flex-shrink-0"
                            :class="fillIndicatorClass({ made: gt.made, expected: gt.expected, groupName: gt.groupName })"
                        ></div>
                        <span class="font-semibold leading-none">{{ translateGroupName(gt.groupName) }}</span>
                    </div>
                    <span class="text-xs text-color-secondary leading-none">({{ gt.count || 0 }})</span>
                </div>
            </template>

            <template #content>
                <div class="flex flex-col gap-3">
                    <div class="flex items-center justify-between min-h-[20px]">
                        <div class="text-xs text-color-secondary leading-none">{{ t('home-budget.dashboard.target') }}</div>
                        <div class="text-sm font-bold leading-none">{{ formatCurrency(gt.expected) }}</div>
                    </div>

                    <div class="flex items-center justify-between min-h-[20px]">
                        <div class="text-xs text-color-secondary leading-none">{{ t('home-budget.dashboard.actual') }}</div>
                        <div 
                            class="text-sm font-bold leading-none"
                            :class="amountTextClass({ made: gt.made, expected: gt.expected, groupName: gt.groupName })"
                        >
                            {{ formatCurrency(gt.made) }}
                        </div>
                    </div>

                    <div class="border-t pt-2 mt-1">
                        <div class="flex items-center justify-between min-h-[20px]">
                            <div class="text-xs text-color-secondary leading-none">{{ t('home-budget.dashboard.difference') }}</div>
                            <div class="flex items-center gap-1">
                                <i
                                    :class="[
                                        gt.made >= gt.expected ? 'pi-arrow-up' : 'pi-arrow-down',
                                        'pi text-xs',
                                        amountTextClass({ made: gt.made, expected: gt.expected, groupName: gt.groupName })
                                    ]"
                                ></i>
                                <span
                                    class="text-sm font-bold leading-none"
                                    :class="amountTextClass({ made: gt.made, expected: gt.expected, groupName: gt.groupName })"
                                >
                                    {{ formatCurrency(Math.abs(gt.made - gt.expected)) }}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div class="flex items-center gap-3 mt-2">
                        <div class="w-full relative h-6">
                            <!-- Full width background -->
                            <div class="absolute inset-0 bg-surface-100 rounded-full overflow-hidden">
                                <!-- Actual progress bar -->
                                <div
                                    class="h-full transition-all rounded-full"
                                    :class="fillBarClass({ made: gt.made, expected: gt.expected, groupName: gt.groupName })"
                                    :style="{ width: formatMadePercent({ made: gt.made, expected: gt.expected }) }"
                                ></div>
                            </div>
                            
                            <!-- Target marker (dotted red line) -->
                            <div
                                class="absolute top-0 bottom-0 w-0.5 border-l-2 border-dotted border-red-500 z-10 transition-all"
                                :style="{ left: barWidth({ expectedPct: gt.expectedPct }) }"
                            ></div>
                        </div>
                        <div class="target-percent leading-none whitespace-nowrap">
                            {{ formatMadePercent({ made: gt.made, expected: gt.expected }) }}
                        </div>
                    </div>

                    <div class="text-center text-xs text-color-secondary leading-none">
                        {{ t('home-budget.dashboard.of-budget', { pct: Math.round(gt.expectedPct || 0) }) }}
                    </div>
                </div>
            </template>
        </Card>
    </div>

    <!-- Group Entries Modal -->
    <GroupEntriesModal 
        v-model="showGroupEntriesModal" 
        :results="groupEntriesModalResults" 
        :header="`${translateGroupName(selectedGroupName)} (${groupEntriesModalResults.reduce((s, r) => s + (r.entries?.length || 0), 0)})`" 
    />

    <!-- Expenses by Category (Left column, spans 2 rows) -->
    <div id="expenses-summary-by-category" class="col-span-12 xl:col-span-6 xl:row-span-2 flex">
        <Card class="card cards summary-equal flex-1 flex flex-col">
            <template #header>
                <div class="flex justify-between items-center mb-4">
                    <span class="font-semibold">{{ t('home-budget.dashboard.expenses-by-category') }}</span>
                    <span class="text-sm text-color-secondary">{{ t('home-budget.dashboard.months-count', { count: totalSelectedMonths }) }}</span>
                </div>
            </template>

            <template #content>
                <div class="flex-1 overflow-y-auto">
                    <div v-if="expenseCategoryTargets.length > 0" class="space-y-3">
                        <div v-for="c in expenseCategoryTargets" :key="c.categoryName" class="space-y-2">
                            <div class="flex justify-between items-center gap-3">
                                <div class="flex items-center gap-2 min-w-0 flex-1">
                                    <div
                                        class="w-3 h-3 rounded-full flex-shrink-0"
                                        :class="fillIndicatorClass({ made: c.made, expected: c.expected, groupName: c.groupName })"
                                    ></div>

                                    <div class="text-sm font-medium truncate">
                                        {{ translateCategoryName(c.categoryName) }}
                                    </div>
                                </div>

                                <div class="text-sm font-bold flex items-center gap-1 flex-shrink-0">
                                    <i
                                        :class="[
                                            c.made >= c.expected ? 'pi-arrow-up' : 'pi-arrow-down',
                                            'pi',
                                            amountTextClass({ made: c.made, expected: c.expected, groupName: c.groupName })
                                        ]"
                                    ></i>
                                    <span
                                        :class="amountTextClass({ made: c.made, expected: c.expected, groupName: c.groupName })"
                                    >
                                        {{ formatCurrency(c.made - c.expected) }}
                                    </span>
                                </div>
                            </div>

                            <div class="flex items-center gap-3">
                                <div class="w-full relative h-6">
                                    <!-- Full width background -->
                                    <div class="absolute inset-0 bg-surface-100 rounded-full overflow-hidden">
                                        <!-- Actual spending bar -->
                                        <div
                                            class="h-full transition-all rounded-full"
                                            :class="fillBarClass({ made: c.made, expected: c.expected, groupName: c.groupName })"
                                            :style="{ width: formatMadePercent({ made: c.made, expected: c.expected }) }"
                                        ></div>
                                    </div>
                                    
                                    <!-- Target marker (dotted red line) -->
                                    <div
                                        class="absolute top-0 bottom-0 w-0.5 border-l-2 border-dotted border-red-500 z-10 transition-all"
                                        :style="{ left: barWidth({ expectedPct: c.expectedPct }) }"
                                    ></div>
                                </div>

                                <div class="target-percent whitespace-nowrap">
                                    {{ formatMadePercent({ made: c.made, expected: c.expected }) }}
                                </div>
                            </div>

                            <div class="text-xs text-color-secondary flex justify-between">
                                <span>{{ t('home-budget.dashboard.target') }}<span v-if="c.expectedPct" class="text-color-secondary text-xs">
                                    ({{ Math.round(c.expectedPct) }}%)
                                </span>: {{ formatCurrency(c.expected) }}</span>
                                <span
                                    class="font-semibold"
                                    :class="amountTextClass({ made: c.made, expected: c.expected, groupName: c.groupName })"
                                >
                                    {{ t('home-budget.dashboard.spent') }}: {{ formatCurrency(c.made) }}
                                </span>
                            </div>
                        </div>
                    </div>
                    <div v-else class="text-center text-color-secondary py-4">
                        {{ t('home-budget.dashboard.no-expense-categories') }}
                    </div>
                </div>
            </template>
        </Card>
    </div>

    <!-- Income by Category (Right column, top row) -->
    <div id="income-summary-by-category" class="col-span-12 xl:col-span-6 flex">
        <Card class="card cards summary-equal flex-1 flex flex-col">
            <template #header>
                <div class="flex justify-between items-center mb-4">
                    <span class="font-semibold">{{ t('home-budget.dashboard.income-by-category') }}</span>
                    <span class="text-sm text-color-secondary">{{ t('home-budget.dashboard.months-count', { count: totalSelectedMonths }) }}</span>
                </div>
            </template>

            <template #content>
                <div class="flex-1 overflow-y-auto">
                    <div v-if="incomeCategoryTargets.length > 0">
                        <div class="space-y-3">
                            <div v-for="c in incomeCategoryTargets" :key="c.categoryName" class="space-y-2">
                                <div class="flex justify-between items-center">
                                    <div class="flex items-center gap-3">
                                        <div class="w-3 h-3 rounded-full bg-green-300"></div>

                                        <div class="text-sm font-medium">
                                            {{ translateCategoryName(c.categoryName) }}
                                            <span class="text-color-secondary text-xs">
                                                ({{ Math.round(c.madePct) }}%)
                                            </span>
                                        </div>
                                    </div>

                                    <div class="text-sm font-bold">
                                        {{ formatCurrency(c.made) }}
                                    </div>
                                </div>

                                <div class="flex items-center gap-3">
                                    <div class="w-full relative h-6">
                                        <!-- Full width background -->
                                        <div class="absolute inset-0 bg-surface-100 rounded-full overflow-hidden">
                                            <!-- Income bar (always green, no target comparison) -->
                                            <div
                                                class="h-full transition-all rounded-full bg-green-400"
                                                :style="{ width: Math.min(Math.round(c.madePct), 100) + '%' }"
                                            ></div>
                                        </div>
                                    </div>

                                    <div class="target-percent">
                                        {{ Math.round(c.madePct) }}%
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div v-else class="text-center text-color-secondary py-4">
                        {{ t('home-budget.dashboard.no-income-entries') }}
                    </div>
                </div>
            </template>
        </Card>
    </div>

    <!-- Savings by Category (Right column, bottom row) -->
    <div id="savings-summary-by-category" class="col-span-12 xl:col-span-6 flex">
        <Card class="card cards summary-equal flex-1 flex flex-col">
            <template #header>
                <div class="flex justify-between items-center mb-4">
                    <span class="font-semibold">{{ t('home-budget.dashboard.savings-by-category') }}</span>
                    <span class="text-sm text-color-secondary">{{ t('home-budget.dashboard.months-count', { count: totalSelectedMonths }) }}</span>
                </div>
            </template>

            <template #content>
                <div class="flex-1 overflow-y-auto">
                    <div v-if="savingsCategoryTargets.length > 0" class="space-y-3">
                        <div v-for="c in savingsCategoryTargets" :key="c.categoryName" class="space-y-2">
                            <div class="flex justify-between items-center gap-3">
                                <div class="flex items-center gap-2 min-w-0 flex-1">
                                    <div
                                        class="w-3 h-3 rounded-full flex-shrink-0"
                                        :class="fillIndicatorClass({ made: c.made, expected: c.expected, groupName: c.groupName })"
                                    ></div>

                                    <div class="text-sm font-medium truncate">
                                        {{ translateCategoryName(c.categoryName) }}
                                    </div>
                                </div>

                                <div class="text-sm font-bold flex items-center gap-1 flex-shrink-0">
                                    <i
                                        :class="[
                                            c.made >= c.expected ? 'pi-arrow-up' : 'pi-arrow-down',
                                            'pi',
                                            amountTextClass({ made: c.made, expected: c.expected, groupName: c.groupName })
                                        ]"
                                    ></i>
                                    <span
                                        :class="amountTextClass({ made: c.made, expected: c.expected, groupName: c.groupName })"
                                    >
                                        {{ formatCurrency(c.made - c.expected) }}
                                    </span>
                                </div>
                            </div>

                            <div class="flex items-center gap-3">
                                <div class="w-full relative h-6">
                                    <!-- Full width background -->
                                    <div class="absolute inset-0 bg-surface-100 rounded-full overflow-hidden">
                                        <!-- Actual savings bar -->
                                        <div
                                            class="h-full transition-all rounded-full"
                                            :class="fillBarClass({ made: c.made, expected: c.expected, groupName: c.groupName })"
                                            :style="{ width: formatMadePercent({ made: c.made, expected: c.expected }) }"
                                        ></div>
                                    </div>
                                    
                                    <!-- Target marker (dotted red line) -->
                                    <div
                                        class="absolute top-0 bottom-0 w-0.5 border-l-2 border-dotted border-red-500 z-10 transition-all"
                                        :style="{ left: barWidth({ expectedPct: c.expectedPct }) }"
                                    ></div>
                                </div>

                                <div class="target-percent whitespace-nowrap">
                                    {{ formatMadePercent({ made: c.made, expected: c.expected }) }}
                                </div>
                            </div>

                            <div class="text-xs text-color-secondary flex justify-between">
                                <span>{{ t('home-budget.dashboard.target') }}<span v-if="c.expectedPct" class="text-color-secondary text-xs">
                                    ({{ Math.round(c.expectedPct) }}%)
                                </span>: {{ formatCurrency(c.expected) }}</span>
                                <span
                                    class="font-semibold"
                                    :class="amountTextClass({ made: c.made, expected: c.expected, groupName: c.groupName })"
                                >
                                    {{ t('home-budget.dashboard.saved') }}: {{ formatCurrency(c.made) }}
                                </span>
                            </div>
                        </div>
                    </div>
                    <div v-else class="text-center text-color-secondary py-4">
                        {{ t('home-budget.dashboard.no-savings-categories') }}
                    </div>
                </div>
            </template>
        </Card>
    </div>

        <!-- Chart with Toggle -->
    <div id="result-bar-chart" class="col-span-12 xl:col-span-12">
        <Card class="card cards">
            <template #header>
                <div class="flex flex-col gap-3">
                    <div class="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                        <span class="font-semibold">{{ t('home-budget.dashboard.budget-over-time') }}</span>
                        <span class="text-sm text-color-secondary">{{ t('home-budget.dashboard.months-count', { count: totalSelectedMonths }) }}</span>
                    </div>
                    
                    <!-- Toggle buttons -->
                    <div class="flex gap-2">
                        <Button 
                            :label="t('home-budget.dashboard.by-group')" 
                            :severity="chartView === 'group' ? 'primary' : 'secondary'"
                            :outlined="chartView !== 'group'"
                            @click="chartView = 'group'"
                            size="small"
                            icon="pi pi-chart-bar"
                        />
                        <Button 
                            :label="t('home-budget.dashboard.by-category')" 
                            :severity="chartView === 'category' ? 'primary' : 'secondary'"
                            :outlined="chartView !== 'category'"
                            @click="chartView = 'category'"
                            size="small"
                            icon="pi pi-chart-line"
                        />
                    </div>
                </div>
            </template>

            <template #content>
                <div v-if="chartView === 'category' && chartDataByCategory.datasets.length > 0">
                    <Chart type="bar" :data="chartDataByCategory" :options="chartOptions" class="h-[30rem]" />
                </div>
                <div v-else-if="chartView === 'group' && chartDataByGroup.datasets.length > 0">
                    <Chart type="bar" :data="chartDataByGroup" :options="chartOptions" class="h-[30rem]" />
                </div>
                <div v-else class="text-center text-color-secondary py-8">
                    <i class="pi pi-chart-bar text-4xl mb-3"></i>
                    <p>{{ t('home-budget.dashboard.no-chart-data') }}</p>
                </div>
            </template>
        </Card>
    </div>

    </div>

    <!-- Share Budget Dialog -->
    <Dialog v-model:visible="shareDialogVisible" :header="t('budget.share-budget')" modal class="w-full max-w-lg">
        <div class="flex flex-col gap-4">
            <div>
                <label class="block text-sm font-medium mb-1">{{ t('budget.budget-name') }}</label>
                <p class="font-semibold">{{ selectedBudget?.name }}</p>
            </div>
            <div>
                <label class="block text-sm font-medium mb-1">{{ t('budget.share-with-email') }}</label>
                <InputText
                    v-model="shareEmail"
                    :placeholder="t('budget.enter-email')"
                    class="w-full"
                    type="email"
                />
            </div>
            <div>
                <label class="block text-sm font-medium mb-1">{{ t('budget.access-level') }}</label>
                <Select
                    v-model="shareAccessLevel"
                    :options="accessLevelOptions"
                    optionLabel="label"
                    optionValue="value"
                    class="w-full"
                />
            </div>

            <!-- Current shares table -->
            <div v-if="ledgerShares.length > 0" class="mt-2">
                <label class="block text-sm font-medium mb-2">{{ t('budget.current-shares') }}</label>
                <div class="border rounded-lg" style="border-color: var(--surface-border)">
                    <div v-for="share in ledgerShares" :key="share.id"
                        class="flex items-center justify-between px-3 py-2 border-b last:border-b-0"
                        style="border-color: var(--surface-border)">
                        <div>
                            <span class="text-sm">{{ share.sharedWithEmail }}</span>
                            <Tag :value="share.accessLevel" :severity="share.accessLevel === 'write' ? 'success' : 'info'" class="ml-2 text-xs" />
                        </div>
                        <Button icon="pi pi-trash" severity="danger" text size="small" @click="confirmDeleteShare(share)" />
                    </div>
                </div>
            </div>
        </div>
        <template #footer>
            <Button :label="t('common.cancel')" text @click="shareDialogVisible = false" />
            <Button :label="t('budget.share')" icon="pi pi-share-alt" @click="submitShare" :loading="sharing" />
        </template>
    </Dialog>

    <ConfirmDialog />
</template>

<style scoped>
.cards {
    min-height: 10rem;
}

.summary-equal {
    min-height: 12rem;
    height: 100%;
}

.summary-equal :deep(.p-card-content) {
    overflow-y: auto;
    flex: 1;
}

.target-bar {
    height: 0.5rem;
    background-color: rgba(0, 0, 0, 0.06);
    border-radius: 999px;
    overflow: hidden;
    width: 100%;
}

.target-bar-fill {
    height: 100%;
    border-radius: 999px;
}

.target-percent {
    min-width: 3rem;
    text-align: right;
    font-size: 0.875rem;
}

.year-div {
    padding: 0%;
    height: 100%;
}

:deep(.p-datepicker) {
    width: 100%;
    height: 100%;
    border-radius: 0.5rem;
    background-color: transparent !important;
    border: none !important;
    text-align: center;
}

:deep(.p-datepicker-input) {
    border: none !important;
    background-color: transparent !important;
    text-align: center;
}

.month-card {
    transition: all 0.2s ease;
}

.month-card.selected-month {
    background-color: color-mix(in srgb, var(--primary-color) 8%, white 92%);
    border: 1px solid color-mix(in srgb, var(--primary-color) 16%, white 84%);
}

.month-card.selected-month .font-medium {
    color: var(--primary-color) !important;
    font-weight: 600;
}

.month-card .toggle-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.75rem;
    height: 1.75rem;
    font-size: 0.875rem;
    transition: all 0.2s ease;
}

.month-card .toggle-icon:disabled {
    cursor: not-allowed;
    opacity: 0.5;
}

.month-card .toggle-icon i {
    font-size: 1rem;
}

.loading-overlay {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 2rem;
    background-color: rgba(255, 255, 255, 0.9);
    border-radius: 0.5rem;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

/* Adjust heights for 2:1 ratio */
.xl\:row-span-2 .summary-equal {
    min-height: 24rem;
}

.summary-equal {
    min-height: 11.5rem;
    height: 100%;
}
</style>