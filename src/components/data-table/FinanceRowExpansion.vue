<template>
    <DataTable v-bind="$attrs" :value="data" :dataKey="rowKey" v-model:expandedRows="expandedRows"
        @rowExpand="handleRowExpand" @rowCollapse="handleRowCollapse">

        <!-- built-in expander column -->
        <Column expander style="width:3rem" />

        <!-- default slot for all your <Column> definitions -->
        <slot />

        <!-- **use the `expansion` slot** for the expanded row content -->
        <template #expansion="slotProps">
            <slot name="expansion" v-bind="slotProps" />
        </template>
    </DataTable>
</template>

<script setup lang="ts">
import Column from 'primevue/column';
import DataTable from 'primevue/datatable';
import { defineEmits, defineProps, ref } from 'vue';

const props = defineProps({
    data: { type: Array as () => any[], required: true },
    rowKey: { type: String, default: 'id' }
});

const emits = defineEmits<{
    (e: 'rowExpand', event: any): void;
    (e: 'rowCollapse', event: any): void;
}>();

const expandedRows = ref<any[]>([]);

function handleRowExpand(event: any) {
    emits('rowExpand', event);
}
function handleRowCollapse(event: any) {
    emits('rowCollapse', event);
}
</script>
