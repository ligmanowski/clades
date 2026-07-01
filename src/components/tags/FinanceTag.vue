<!-- FinanceTag.vue -->
<template>
    <Tag :value="label" class="px-3 py-1 text-sm font-medium rounded-full" :severity="severity" />
</template>

<script setup lang="ts">
import Tag from 'primevue/tag';

defineProps<{
    label: string
    severity?: 'success' | 'info' | 'warning' | 'danger' | undefined
}>()
</script>

<style scoped>
/* Optional: Enhance colors if severity is not set */
.p-tag {
    background-color: #e0f2fe;
    /* light blue fallback */
    color: #0369a1;
    /* text color fallback */
}
</style>
