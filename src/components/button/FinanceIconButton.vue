<script setup lang="ts">
import Button from 'primevue/button'
import { withDefaults, defineProps } from 'vue'

withDefaults(defineProps<{
  icon: string
  label?: string
  size?: 'small' | 'large'
  severity?: 'primary' | 'secondary' | 'contrast' | 'success' | 'info' | 'warn' | 'danger'
  text?: boolean
  outlined?: boolean
  rounded?: boolean
  raised?: boolean
}>(), {
  size: 'large',
  severity: 'contrast',
  text: true,        // ghost/clean by default
  outlined: false,   // no border by default
  rounded: true,
  raised: false
})
</script>

<template>
  <Button
    :icon="icon"
    :label="label"
    :size="size"
    :severity="severity"
    :text="text"
    :outlined="outlined"
    :rounded="rounded"
    :raised="raised"
    v-bind="$attrs"
  />
</template>
