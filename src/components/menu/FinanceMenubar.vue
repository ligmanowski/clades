<template>
  <Menubar v-bind="$attrs" v-on="$attrs">
    <slot></slot>
  </Menubar>
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import Menubar from 'primevue/menubar';

export default defineComponent({
  name: 'FinanceMenubar',
  components: {
    Menubar
  }
});
</script>