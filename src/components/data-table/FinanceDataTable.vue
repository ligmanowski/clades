<template>
    <DataTable v-bind="$attrs" v-on="$attrs">
        <slot></slot>
    </DataTable>
</template>

<script lang="ts">
import DataTable from 'primevue/datatable';
import { defineComponent } from 'vue';

export default defineComponent({
    name: 'FinanceDataTable',
    components: {
        DataTable,
    },
})
</script>
