<template>
    <Rating v-bind="$attrs" v-on="$attrs">
      <slot></slot>
    </Rating>
  </template>
  
  <script lang="ts">
  import { defineComponent } from 'vue';
  import Rating from 'primevue/rating';
  
  export default defineComponent({
    name: 'FinanceRating',
    components: {
      Rating
    }
  });
  </script>