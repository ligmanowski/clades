<template>
  <!-- Hosts all sections; enables collapse/expand UI -->
  <Accordion
    v-model:activeIndex="activeIndex"
    :multiple="true"
    :expandIcon="expandIconComputed"
    :collapseIcon="collapseIconComputed"
    class="mt-4 pt-2"
    :style="{ border: 'none', boxShadow: 'none', background: 'transparent' }"
  >
    <slot />
  </Accordion>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import Accordion from 'primevue/accordion'

/**
 * defaultOpen:
 *  - true  -> open first panel
 *  - false -> all collapsed (default)
 */
const props = defineProps<{
  defaultOpen?: boolean
  expandIcon?: string
  collapseIcon?: string
}>()

const activeIndex = ref<number[] | null>(props.defaultOpen ? [0] : null)
const expandIconComputed = computed(() => props.expandIcon ?? 'pi pi-chevron-down')
const collapseIconComputed = computed(() => props.collapseIcon ?? 'pi pi-chevron-up')
</script>
