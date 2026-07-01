<template>
  <Dialog v-model:visible="visible" :header="headerText" modal :style="{ width: '95vw', maxWidth: '900px' }" >
    <div class="overflow-x-auto" v-if="flattenedEntries && flattenedEntries.length">
<DataView
  :value="flattenedEntries"
  dataKey="id"
  paginator
  :rows="10"
>
  <template #list="{ items }">

    <!-- MOBILE: CARD VIEW -->
    <div class="grid gap-4 md:hidden">
      <div
        v-for="item in items"
        :key="item.id"
        class="p-4 border rounded-lg shadow-sm bg-surface-0"
      >
        <div class="text-sm text-color-secondary">{{ dateBody(item) }}</div>
        <div class="font-semibold">{{ item.name }}</div>

        <div class="mt-2 text-sm">
          <div><strong>{{ t('home-budget.group-entries-modal.group') }}:</strong> {{ groupBody(item) }}</div>
          <div><strong>{{ t('home-budget.group-entries-modal.category') }}:</strong> {{ item.categoryName }}</div>
        </div>

        <div class="mt-3 font-bold text-right">
          {{ amountBody(item) }}
        </div>
      </div>
    </div>

    <!-- DESKTOP: TABLE VIEW -->
    <div class="hidden md:block overflow-x-auto">
      <table class="w-full border-collapse">
        <thead>
          <tr class="border-b">
            <th class="p-2 text-left">{{ t('home-budget.group-entries-modal.date') }}</th>
            <th class="p-2 text-left">{{ t('home-budget.group-entries-modal.description') }}</th>
            <th class="p-2 text-left">{{ t('home-budget.group-entries-modal.group') }}</th>
            <th class="p-2 text-left">{{ t('home-budget.group-entries-modal.category') }}</th>
            <th class="p-2 text-right">{{ t('home-budget.group-entries-modal.amount') }}</th>
          </tr>
        </thead>

        <tbody>
          <tr
            v-for="item in items"
            :key="item.id"
            class="border-b hover:bg-surface-100"
          >
            <td class="p-2">{{ dateBody(item) }}</td>
            <td class="p-2">{{ item.name }}</td>
            <td class="p-2">{{ groupBody(item) }}</td>
            <td class="p-2">{{ item.categoryName }}</td>
            <td class="p-2 text-right">{{ amountBody(item) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

  </template>
</DataView>


      <div id="total">
        <div class="flex justify-end mt-4 font-bold text-lg">
          {{ t('home-budget.group-entries-modal.total') }}: {{ new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(flattenedEntries.reduce((sum, e) => sum + (e.amount || 0), 0)) }}
      </div>
      </div>
    </div>
    <div v-else class="text-center text-color-secondary py-4">
      {{ t('home-budget.group-entries-modal.no-entries') }}
    </div>

    <template #footer>
      <div class="flex justify-end">
        <Button :label="t('home-budget.group-entries-modal.close')" variant="text" @click="visible = false" />
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import type { Entry, GetMonthlyResultResponse } from '@/services/BudgetService';
import Dialog from 'primevue/dialog';
import DataView from 'primevue/dataview';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

const props = defineProps({
  modelValue: { type: Boolean, required: true },
  results: { type: Array as () => GetMonthlyResultResponse[], required: true },
  header: { type: String, default: '' },
  currency: { type: String, default: 'BRL' }
});

const emit = defineEmits(['update:modelValue']);

const visible = ref<boolean>(props.modelValue);
watch(() => props.modelValue, (v) => (visible.value = v));
watch(visible, (v) => emit('update:modelValue', v));

function formatDate(row: any) {
  const y = row.year;
  const m = row.monthBase12;
  const day = row.dayOfMonth;
  if (day) {
    return `${String(day).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
  }
  if (m && y) {
    const d = new Date(y, m - 1, 1);
    return d.toLocaleString('pt-BR', { month: 'short', year: 'numeric' });
  }
  return '-';
}

function formatAmount(row: any) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: props.currency }).format(row.amount);
}

const flattenedEntries = computed<Entry[]>(() => {
  if (!props.results) return [];

  return props.results.flatMap(r =>
    (r.entries || []).map(e => ({
      ...e,
      year: r.year,
      monthBase12: r.monthBase12
    }))
  );
});


const headerText = computed(() => {
  if (props.header && props.header.length) return props.header;
  const months = props.results?.map(r => `${new Date(r.year, r.monthBase12 - 1).toLocaleString('pt-BR', { month: 'short', year: 'numeric' })}`) || [];
  const uniqueMonths = Array.from(new Set(months));
  return `${t('home-budget.group-entries-modal.entries-header', { count: flattenedEntries.value.length })} - ${uniqueMonths.join(', ')}`;
});

// Translation helpers
const GROUP_KEY_MAP: Record<string, string> = {
  'need': 'home-budget.dashboard.groups.need',
  'want': 'home-budget.dashboard.groups.want',
  'saving': 'home-budget.dashboard.groups.saving',
  'income': 'home-budget.dashboard.groups.income',
  'other': 'home-budget.dashboard.groups.other',
};
function translateGroupName(name: string): string {
  const key = GROUP_KEY_MAP[(name || '').toLowerCase()];
  return key ? t(key) : name;
}

// Column body functions
const dateBody = (row: any) => formatDate(row);
const amountBody = (row: any) => formatAmount(row);
const groupBody = (row: any) => translateGroupName(row.categoryGroupName || row.category?.groupName || '-');
</script>

<style scoped>
/* ensure table cells vertically align */
.p-datatable .p-datatable-tbody>tr>td {
  vertical-align: middle;
}
</style>