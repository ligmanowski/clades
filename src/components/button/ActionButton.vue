<script setup lang="ts">
import FinanceIconButton from './FinanceIconButton.vue'
import { computed } from 'vue'

type ActionType = 'edit' | 'delete' | 'add' | 'add-header' | 'move' | 'recurrence' | 'view-children'

const ACTION_DEFAULTS: Record<ActionType, { icon: string; severity: string; text: boolean; rounded: boolean; raised: boolean }> = {
  edit:             { icon: 'pi pi-pencil',  severity: 'info',      text: true,  rounded: true, raised: false },
  delete:           { icon: 'pi pi-trash',   severity: 'danger',    text: true,  rounded: true, raised: false },
  add:              { icon: 'pi pi-plus',    severity: 'success',   text: true,  rounded: true, raised: false },
  'add-header':     { icon: 'pi pi-plus',    severity: 'success',   text: false, rounded: true, raised: true  },
  move:             { icon: 'pi pi-sync',    severity: 'secondary', text: true,  rounded: true, raised: false },
  recurrence:       { icon: 'pi pi-refresh', severity: 'secondary', text: true,  rounded: true, raised: false },
  'view-children':  { icon: 'pi pi-list',    severity: 'secondary', text: true,  rounded: true, raised: false },
}

const props = withDefaults(defineProps<{
  action: ActionType
  label?: string
  size?: 'small' | 'large'
  severity?: 'primary' | 'secondary' | 'contrast' | 'success' | 'info' | 'warn' | 'danger'
  icon?: string
}>(), {})

const defaults = computed(() => ACTION_DEFAULTS[props.action])
const resolvedIcon = computed(() => props.icon ?? defaults.value.icon)
const resolvedSeverity = computed(() => props.severity ?? defaults.value.severity)
</script>

<template>
  <FinanceIconButton
    :icon="resolvedIcon"
    :label="label"
    :size="size ?? 'small'"
    :severity="resolvedSeverity as any"
    :text="defaults.text"
    :rounded="defaults.rounded"
    :raised="defaults.raised"
    v-bind="$attrs"
  />
</template>
