<template>
  <Badge
    :value="display"
    :severity="resolvedSeverity"
    class="px-3 py-1 text-xs font-semibold rounded-md"
    v-bind="$attrs"
  />
</template>

<script setup lang="ts">
import Badge from 'primevue/badge'
import { computed } from 'vue'

const props = defineProps<{
  /** Number to display inside the pill */
  count: number | string
  /** Manually override PrimeVue severity if desired */
  severity?: 'success' | 'info' | 'warning' | 'danger' | 'secondary'
}>()

const display = computed(() => String(props.count ?? '0'))
const resolvedSeverity = computed(() => {
  if (props.severity) return props.severity
  const n = Number(props.count)
  return Number.isFinite(n) && n > 0 ? 'success' : 'secondary'
})
</script>

<style scoped>
/* tweak radius slightly to look like a pill */
.p-badge {
  border-radius: 0.5rem;
}
</style>
