<script setup lang="ts">
import DataTable from 'primevue/datatable'
import { defineProps } from 'vue'

interface ColumnDef {
    field: string
    header: string
    body?: (row: any) => string
    sortable?: boolean
}

const props = defineProps<{
    value: any[]
    columns?: ColumnDef[]
    paginator?: boolean
    rows?: number
}>()
</script>

<template>
    <DataTable :value="value" :paginator="paginator ?? true" :rows="rows ?? 5" responsiveLayout="scroll">
        <slot />
    </DataTable>
</template>

<style scoped>
.p-datatable {
    background: white;
    border-radius: .5rem;
}
</style>
