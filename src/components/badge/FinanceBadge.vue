<template>
    <Badge :value="label" :severity="severity" class="text-sm font-medium px-2 py-1" />
</template>

<script setup lang="ts">
import Badge from 'primevue/badge';
import { computed } from 'vue';

// **Capture props** into a const
const props = defineProps<{
    eventType: 'BUY' | 'SELL' | 'BONUS' | 'SUBSCRIPTION'
}>()

const label = computed(() => props.eventType)
const severity = computed(() => {
    switch (props.eventType) {
        case 'BUY': return 'success'
        case 'SELL': return 'danger'
        case 'BONUS': return 'info'
        case 'SUBSCRIPTION': return 'warning'
        default: return undefined
    }
})
</script>

<style scoped>
.p-badge {
    border-radius: 0.25rem;
}
</style>
