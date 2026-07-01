<template>
  <Badge
    :value="value"
    :severity="severity"
    class="text-xs font-medium px-2 py-1"
    v-bind="$attrs"
  />
</template>

<script setup lang="ts">
import Badge from 'primevue/badge'

withDefaults(defineProps<{
  value?: string | number
  severity?: string
}>(), {
  value: '',
  severity: undefined
})
</script>

<style scoped>
.p-badge {
  border-radius: 0.25rem;
}
</style>
