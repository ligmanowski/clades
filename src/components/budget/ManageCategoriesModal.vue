<template>
  <Dialog v-model:visible="visible" :header="t('home-budget.manage-categories.title')" modal :style="{ width: '95vw', maxWidth: '900px' }">
    <div class="mb-4 flex items-center justify-between">
      <div class="flex items-center gap-2">
        <Button icon="pi pi-plus" :label="t('home-budget.manage-categories.add')" class="ml-2" @click="activeIndex === 0 ? addIncomeRow() : addExpenseRow()" />
      </div>
      <div class="text-right">
        <div :class="[{ 'text-red-600': !isIncomeValid, 'font-bold': activeIndex === 0 }]">
          {{ t('home-budget.manage-categories.income-total') }}: <strong>{{ incomeTotal.toFixed(0) }}%</strong>
        </div>
        <div v-if="!isIncomeValid" class="text-sm text-red-500">{{ t('home-budget.manage-categories.income-must-100') }}</div>

        <div class="mt-2" :class="[{ 'text-red-600': !isExpensesValid, 'font-bold': activeIndex === 1 }]">
          {{ t('home-budget.manage-categories.expenses-total') }}: <strong>{{ expensesTotal.toFixed(0) }}%</strong>
        </div>
        <div v-if="!isExpensesValid" class="text-sm text-red-500">{{ t('home-budget.manage-categories.expenses-must-100') }}</div>
      </div>
    </div>

    <TabView v-model:activeIndex="activeIndex">

      <!-- INCOME TAB -->
      <TabPanel :value="0">
        <template #header>
          <div class="flex items-center gap-2">
            <i class="pi pi-dollar text-green-500"></i><span>{{ t('home-budget.manage-categories.income') }}</span>
          </div>
        </template>

        <!-- NEW HEADER ACTION -->
        <div class="flex justify-end mb-2 text-sm items-center">
          <a
            href="#"
            @click.prevent="useCurrentMonthAsTemplate"
            class="text-primary cursor-pointer font-medium"
          >
            {{ t('home-budget.manage-categories.auto-calculate') }}
          </a>

          <span
            v-tooltip.left="{
              value: t('home-budget.manage-categories.auto-calculate-tooltip'),
              event: 'focus click'
            }"
            tabindex="0"
            class="ml-2 inline-flex items-center justify-center w-5 h-5 rounded-full bg-gray-200 text-gray-700 text-xs font-bold cursor-pointer select-none"
          >
            ?
          </span>
        </div>


        <DataTable :value="incomeRows" responsiveLayout="scroll">
          <!-- MOBILE ONLY COLUMN -->
          <Column class="md:hidden" :header="t('home-budget.manage-categories.income')">
            <template #body="{ data }">
              <div class="flex flex-col gap-2">
                <InputText v-model="data.name" :placeholder="t('home-budget.manage-categories.category-name')" />
                <InputNumber v-model="data.targetAllocation" :min="0" :max="100" :step="1" suffix="%" />
                <Button icon="pi pi-trash" severity="danger" text rounded class="self-end" @click="removeRow(data)" />
              </div>
            </template>
          </Column>

          <!-- DESKTOP COLUMNS -->
          <Column class="hidden md:table-cell" :header="t('home-budget.manage-categories.name')">
            <template #body="{ data }">
              <InputText v-model="data.name" :placeholder="t('home-budget.manage-categories.category-name')" />
            </template>
          </Column>

          <Column class="hidden md:table-cell" :header="t('home-budget.manage-categories.target-allocation')">
            <template #body="{ data }">
              <InputNumber v-model="data.targetAllocation" :min="0" :max="100" :step="1" suffix="%" />
            </template>
          </Column>

          <Column class="hidden md:table-cell" header="" style="width: 4rem; text-align: right;">
            <template #body="{ data }">
              <Button icon="pi pi-trash" severity="danger" text rounded @click="removeRow(data)" />
            </template>
          </Column>
        </DataTable>
      </TabPanel>

      <!-- EXPENSE TAB -->
      <TabPanel :value="1">
        <template #header>
          <div class="flex items-center gap-2">
            <i class="pi pi-dollar text-red-500"></i><span>{{ t('home-budget.manage-categories.expenses') }}</span>
          </div>
        </template>

        <!-- NEW HEADER ACTION -->
      <div class="flex justify-end mb-2 text-sm items-center">
        <a
          href="#"
          @click.prevent="useCurrentMonthAsTemplate"
          class="text-primary cursor-pointer font-medium"
        >
          {{ t('home-budget.manage-categories.auto-calculate') }}
        </a>

        <span
          v-tooltip.left="{
            value: t('home-budget.manage-categories.auto-calculate-tooltip'),
            event: 'focus click'
          }"
          tabindex="0"
          class="ml-2 inline-flex items-center justify-center w-5 h-5 rounded-full bg-gray-200 text-gray-700 text-xs font-bold cursor-pointer select-none"
        >
          ?
        </span>
      </div>


        <DataTable :value="expenseRows" responsiveLayout="scroll">
          <!-- MOBILE ONLY COLUMN -->
          <Column class="md:hidden" :header="t('home-budget.manage-categories.expense')">
            <template #body="{ data }">
              <div class="flex flex-col gap-2">
                <InputText v-model="data.name" :placeholder="t('home-budget.manage-categories.category-name')" />
                <Dropdown :options="expenseGroups" optionLabel="label" optionValue="value" v-model="data.groupName" />
                <InputNumber v-model="data.targetAllocation" :min="0" :max="100" :step="1" suffix="%" />
                <Button icon="pi pi-trash" severity="danger" text rounded class="self-end" @click="removeRow(data)" />
              </div>
            </template>
          </Column>

          <!-- DESKTOP COLUMNS -->
          <Column class="hidden md:table-cell" :header="t('home-budget.manage-categories.name')">
            <template #body="{ data }">
              <InputText v-model="data.name" :placeholder="t('home-budget.manage-categories.category-name')" />
            </template>
          </Column>

          <Column class="hidden md:table-cell" :header="t('home-budget.manage-categories.group')">
            <template #body="{ data }">
              <Dropdown :options="expenseGroups" optionLabel="label" optionValue="value" v-model="data.groupName" style="width: 10rem" />
            </template>
          </Column>

          <Column class="hidden md:table-cell" :header="t('home-budget.manage-categories.target-allocation')">
            <template #body="{ data }">
              <InputNumber v-model="data.targetAllocation" :min="0" :max="100" :step="1" suffix="%" />
            </template>
          </Column>

          <Column class="hidden md:table-cell" header="" style="width: 4rem; text-align: right;">
            <template #body="{ data }">
              <Button icon="pi pi-trash" severity="danger" text rounded @click="removeRow(data)" />
            </template>
          </Column>
        </DataTable>
      </TabPanel>
    </TabView>

    <template #footer>
      <div class="flex justify-end gap-2">
        <Button :label="t('home-budget.manage-categories.cancel')" variant="text" @click="onCancel" />
        <Button
          :label="t('home-budget.manage-categories.save')"
          :disabled="!(isIncomeValid && isExpensesValid && areNamesValid) || isSaving"
          :loading="isSaving"
          @click="onSave"
        />
      </div>
    </template>
  </Dialog>
</template>

<script lang="ts" setup>
import { BudgetService, Category, Entry } from '@/services/BudgetService';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useToast } from 'primevue/usetoast';

const { t } = useI18n();

const toast = useToast();
interface EditRow extends Category {
  _isNew?: boolean;
  _deleted?: boolean;
}

const props = defineProps({
  modelValue: { type: Boolean, required: true },
  categories: { type: Array as () => Category[], required: true },
  ledgerId: { type: String, required: true },
  selectedMonthEntries: { type: Array as () => Entry[], required: true }
});

const emit = defineEmits(['update:modelValue', 'saved']);

const visible = ref<boolean>(props.modelValue);
watch(() => props.modelValue, (v) => (visible.value = v));
watch(visible, (v) => emit('update:modelValue', v));

const areNamesValid = computed(() =>
  displayRows.value.every(r => r.name && r.name.trim() !== '')
);


const groups = computed(() => [
  { label: t('home-budget.dashboard.groups.income'), value: 'Income' },
  { label: t('home-budget.dashboard.groups.need'), value: 'Need' },
  { label: t('home-budget.dashboard.groups.want'), value: 'Want' },
  { label: t('home-budget.dashboard.groups.saving'), value: 'Saving' }
]);

const originalCategories = ref<Category[]>([]);
const rows = ref<EditRow[]>([]);
const deletedIds = ref<string[]>([]);
const isSaving = ref(false);
const activeIndex = ref<number>(0);
const expenseGroups = computed(() => groups.value.filter(g => g.value !== 'Income'));

watch(visible, (v) => {
  if (v) {
    originalCategories.value = JSON.parse(JSON.stringify(props.categories || []));
    rows.value = (props.categories || []).map(c => ({ ...c }));
    deletedIds.value = [];
  }
});

const displayRows = computed(() => rows.value.filter(r => !r._deleted));
const incomeRows = computed(() => displayRows.value.filter(r => r.groupName === 'Income'));
const expenseRows = computed(() => displayRows.value.filter(r => r.groupName !== 'Income'));

const incomeTotal = computed(() => incomeRows.value.reduce((s, r) => s + (Number(r.targetAllocation) || 0), 0));
const expensesTotal = computed(() => expenseRows.value.reduce((s, r) => s + (Number(r.targetAllocation) || 0), 0));
const isIncomeValid = computed(() => Math.abs(incomeTotal.value - 100) < 0.01);
const isExpensesValid = computed(() => Math.abs(expensesTotal.value - 100) < 0.01);

function addIncomeRow() {
  rows.value.unshift({ id: '', name: '', targetAllocation: 0, groupName: 'Income', _isNew: true });
}

function addExpenseRow() {
  rows.value.unshift({ id: '', name: '', targetAllocation: 0, groupName: 'Need', _isNew: true });
}

function removeRow(r: EditRow) {
  if (r.id) {
    if (!confirm(t('home-budget.manage-categories.confirm-delete', { name: r.name }))) return;
    r._deleted = true;
    deletedIds.value.push(r.id);
  } else {
    rows.value = rows.value.filter(x => x !== r);
  }
}

async function onSave() {
  if (!isIncomeValid.value || !isExpensesValid.value) {
    alert(t('home-budget.manage-categories.validation-100'));
    return;
  }
  for (const r of displayRows.value) {
    if (!r.name || r.name.trim() === '') {
      alert(t('home-budget.manage-categories.validation-name'));
      return;
    }
  }

  isSaving.value = true;
  try {
    const categoriesPayload = displayRows.value.map(r => ({
      id: r.id == "" ? undefined : r.id,
      name: r.name,
      targetAllocation: Number(r.targetAllocation),
      groupName: r.groupName
    }));

    await BudgetService.bulkUpsertCategories(props.ledgerId, categoriesPayload, deletedIds.value);

    emit('saved');
    visible.value = false;
  } catch (err) {
    console.error('Error saving categories', err);
    alert(t('home-budget.manage-categories.error-saving'));
  } finally {
    isSaving.value = false;
  }
}

function onCancel() {
  if (confirm(t('home-budget.manage-categories.confirm-discard'))) {
    visible.value = false;
  }
}

function useCurrentMonthAsTemplate() {
  if (!props.selectedMonthEntries || props.selectedMonthEntries.length === 0) {
    toast.add({
      severity: 'warn',
      summary: t('home-budget.manage-categories.toasts.no-data'),
      detail: t('home-budget.manage-categories.toasts.no-entries-month'),
      life: 3000
    });
    return;
  }

  // Reset all categories to 0% before recalculating
  for (const row of rows.value) {
    row.targetAllocation = 0;
  }

  const incomeEntries = props.selectedMonthEntries.filter(
    e => e.categoryGroupName === "Income"
  );

  const expenseEntries = props.selectedMonthEntries.filter(
    e => e.categoryGroupName !== "Income"
  );

  function calculatePercentages(entries: Entry[]) {
    const totals: Record<string, number> = {};

    for (const entry of entries) {
      const key = entry.categoryId || entry.categoryName;
      totals[key] = (totals[key] || 0) + Math.abs(entry.amount);
    }

    const grandTotal = Object.values(totals).reduce((s, n) => s + n, 0);
    if (grandTotal === 0) return {};

    const percentages: Record<string, number> = {};
    for (const key in totals) {
      const raw = (totals[key] / grandTotal) * 100;
      percentages[key] = Math.round(raw); // 0 decimals
    }

    return percentages;
  }

  const incomePercentages = calculatePercentages(incomeEntries);
  const expensePercentages = calculatePercentages(expenseEntries);

  for (const row of rows.value) {
    const key = row.id || row.name;

    if (row.groupName === "Income") {
      if (incomePercentages[key] !== undefined) {
        row.targetAllocation = incomePercentages[key];
      }
    } else {
      if (expensePercentages[key] !== undefined) {
        row.targetAllocation = expensePercentages[key];
      }
    }
  }

  toast.add({
    severity: 'success',
    summary: t('home-budget.manage-categories.toasts.targets-updated'),
    detail: t('home-budget.manage-categories.toasts.targets-updated-detail'),
    life: 3000
  });
}


</script>

<style scoped>
.p-inputnumber+.p-inputnumber {
  margin-left: 0.5rem;
}
</style>
