<template>
  <Password v-bind="$attrs" v-on="$attrs" toggleMask>
    <slot></slot>
  </Password>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import Password from 'primevue/password'

export default defineComponent({
  name: 'FinanceInputPassword',
  components: {
    Password,
  },
})
</script>

<style scoped>
/* Customize the password input if needed */
</style>
