<template>
    <PrimeInputText v-bind="$attrs" v-on="$attrs" class="finance-input" />
</template>

<script lang="ts">
import PrimeInputText from 'primevue/inputtext';
import { defineComponent } from 'vue';

export default defineComponent({
    name: 'FinanceInputText',
    components: {
        PrimeInputText,
    },
})
</script>

<style scoped>
.finance-input {
    @apply border rounded px-3 py-2 w-full;
}
</style>
