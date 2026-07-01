<template>
  <Card v-bind="$attrs" v-on="$attrs">
    <slot></slot>
  </Card>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import Card from 'primevue/card';

export default defineComponent({
  name: 'FinanceCard',
  components: {
    Card
  }
});
</script>