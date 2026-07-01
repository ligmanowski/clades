<template>
  <div class="finance-spinner-wrapper" :class="wrapperClass">
    <ProgressSpinner
      :style="spinnerStyle"
      :strokeWidth="strokeWidth"
      :fill="fill"
      :animationDuration="animationDuration"
      aria-label="Loading"
    />
    <span v-if="label" class="finance-spinner-label">{{ label }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import ProgressSpinner from 'primevue/progressspinner'

const props = withDefaults(defineProps<{
  /** Size of the spinner: 'small', 'medium', 'large' */
  size?: 'small' | 'medium' | 'large'
  /** Optional label to display below spinner */
  label?: string
  /** Stroke width of spinner */
  strokeWidth?: string
  /** Fill color of spinner background */
  fill?: string
  /** Animation duration in seconds */
  animationDuration?: string
  /** Center the spinner in its container */
  centered?: boolean
}>(), {
  size: 'medium',
  strokeWidth: '4',
  fill: 'transparent',
  animationDuration: '.5s',
  centered: true
})

const sizeMap = {
  small: { width: '24px', height: '24px' },
  medium: { width: '40px', height: '40px' },
  large: { width: '60px', height: '60px' }
}

const spinnerStyle = computed(() => sizeMap[props.size])

const wrapperClass = computed(() => ({
  'finance-spinner-centered': props.centered
}))
</script>

<style scoped>
.finance-spinner-wrapper {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.finance-spinner-centered {
  display: flex;
  justify-content: center;
  align-items: center;
  width: 100%;
  padding: 1rem;
}

.finance-spinner-label {
  font-size: 0.875rem;
  color: var(--text-color-secondary, #6b7280);
}
</style>
