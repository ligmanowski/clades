<template>
  <PrimeButton v-bind="$attrs" v-on="$attrs" class="finance-button">
    <slot></slot>
  </PrimeButton>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import PrimeButton from 'primevue/button'

export default defineComponent({
  name: 'FinanceButton',
  components: {
    PrimeButton,
  },
})
</script>

<style scoped>
.finance-button {
  /* Add your custom styles here */
}
</style>
