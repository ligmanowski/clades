<template>
    <div class="events-table">
        <DataTable :value="events" dataKey="product" :filters="filters" filterDisplay="row"
            :globalFilterFields="['product', 'transactionType']" paginator :rows="10" responsiveLayout="scroll">
            <!-- Global Search -->
            <template #header>
                <div class="flex justify-end mb-2">
                    <i class="pi pi-search mr-2" />
                    <InputText v-model="filters.global.value" placeholder="Search..." />
                </div>
            </template>

            <!-- Product -->
            <Column field="product" header="Product" style="min-width:12rem">
                <template #body="{ data }">{{ data.product }}</template>
            </Column>

            <!-- Transaction Type -->
            <Column field="transactionType" header="Type" style="min-width:10rem">
                <template #body="{ data }">{{ data.transactionType }}</template>
            </Column>
        </DataTable>
    </div>
</template>

<script setup lang="ts">
import { FilterMatchMode } from '@primevue/core/api'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import InputText from 'primevue/inputtext'
import { defineProps, ref } from 'vue'

interface EventRecord {
    product: string
    transactionType: string
}

const props = defineProps<{ events: EventRecord[] }>()

// global filter setup
const filters = ref({
    global: { value: null, matchMode: FilterMatchMode.CONTAINS }
})
</script>

<style scoped>
.events-table {
    margin-top: 1rem;
}
</style>
