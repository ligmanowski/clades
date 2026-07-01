<!-- bee-vue/src/components/crud/FDMGenericCrud.vue -->
<template>
    <div>
      <FinanceCrudToolbar
        :deleteDisabled="!selection.length"
        :maxFileSize="maxFileSize"
        @new="$emit('new')"
        @delete="$emit('delete')"
        @import="$emit('import', $event)"
        @export="$emit('export')"
      />

      <div class="mb-4">
        <slot name="search" />
      </div>

      <FinanceDataTable
        ref="dt"
        v-model:selection="selection"
        :value="items"
        dataKey="id"
        :paginator="true"
        :rows="rows"
        :filters="filters"
        :rowsPerPageOptions="rowsPerPageOptions"
        :globalFilterFields="globalFilterFields"
      >
        <slot name="columns" />
      </FinanceDataTable>

      <slot name="dialogs" />
    </div>
  </template>

  <script setup lang="ts">
  import { ref, watch } from 'vue';
  import FinanceCrudToolbar from './FinanceCrudToolbar.vue';
  import FinanceDataTable from '../data-table/FinanceDataTable.vue';

  const props = defineProps<{
    modelValue: any[];
    selection?: any[];
    filters: Record<string, any>;
    rows?: number;
    rowsPerPageOptions?: number[];
    globalFilterFields?: string[];
    maxFileSize?: number;
  }>();

  const emits = defineEmits<{
    (e: 'update:modelValue',     v: any[]): void;
    (e: 'update:filters',        v: Record<string, any>): void;
    (e: 'update:selection',      v: any[]): void;
    (e: 'new'): void;
    (e: 'delete'): void;
    (e: 'import',     v: any): void;
    (e: 'export'): void;
  }>();

  // items ↔ v-model:modelValue
  const items = ref(props.modelValue || []);
  watch(() => props.modelValue, v => items.value = v);
  watch(items, v => emits('update:modelValue', v));

  // filters ↔ update:filters
  const filters = ref(props.filters);
  watch(() => props.filters, v => filters.value = v);
  watch(filters, v => emits('update:filters', v));

  // **selection ↔ update:selection**
  const selection = ref<any[]>(props.selection || []);
  watch(() => props.selection, v => selection.value = v);
  watch(selection, v => emits('update:selection', v));
  </script>
