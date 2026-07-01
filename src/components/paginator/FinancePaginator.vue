<template>
    <Paginator :rows="rows" :totalRecords="totalRecords" :first="first" @page="onPageChange" class="justify-center"
        template="PrevPageLink PageLinks NextPageLink CurrentPageReport"
        currentPageReportTemplate="Showing {first} to {last} of {totalRecords} entries" />
</template>

<script setup lang="ts">
import Paginator from 'primevue/paginator';

const props = defineProps<{
    rows: number;
    totalRecords: number;
    first: number;
}>()

const emit = defineEmits<{
    (e: 'update:first', value: number): void
}>()

function onPageChange(e: any) {
    emit('update:first', e.first);
}
</script>
