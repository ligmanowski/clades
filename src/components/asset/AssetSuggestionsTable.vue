<template>
    <div class="asset-suggestions-table">
        <DataTable :value="assets" dataKey="name" :filters="filters" filterDisplay="row"
            :globalFilterFields="['name', 'eventType']" paginator :rows="10" responsiveLayout="scroll">
            <!-- Global Search -->
            <template #header>
                <div class="flex justify-end mb-2">
                    <i class="pi pi-search mr-2" />
                    <InputText v-model="filters.global.value" placeholder="Search..." />
                </div>
            </template>

            <!-- Asset ticker -->
            <Column field="name" header="Asset" style="min-width:12rem">
                <template #body="{ data }">{{ data.name }}</template>
            </Column>

            <!-- Quantity -->
            <Column field="quantity" header="Quantity" style="min-width:8rem">
                <template #body="{ data }">{{ data.quantity }}</template>
            </Column>

            <!-- New: Event Type -->
            <Column field="eventType" header="Type" style="min-width:8rem">
                <template #body="{ data }">{{ data.eventType }}</template>
            </Column>

            <!-- Country (always Brazil) -->
            <Column header="Country" style="min-width:8rem">
                <template #body="{ data }">
                    <img :src="getFlagUrl(data.country.code)" alt="BR flag" style="width:24px; margin-right:4px;" />
                    {{ data.country.name }}
                </template>
            </Column>
        </DataTable>
    </div>
</template>

<script setup lang="ts">
import { FilterMatchMode } from '@primevue/core/api';
import Column from 'primevue/column';
import DataTable from 'primevue/datatable';
import InputText from 'primevue/inputtext';
import { defineProps, ref } from 'vue';

interface Asset {
    name: string;
    quantity: number;
    eventType: string;
    country: { code: string; name: string };
}

const props = defineProps<{ assets: Asset[] }>();

// global filter setup
const filters = ref({
    global: { value: null, matchMode: FilterMatchMode.CONTAINS }
});

// helper to get flag URL
const getFlagUrl = (code: string) =>
    `https://flagcdn.com/24x18/${code.toLowerCase()}.png`;
</script>

<style scoped>
.asset-suggestions-table {
    margin-top: 1rem;
}
</style>
