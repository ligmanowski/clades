<template>
    <PrimeSelect v-bind="$attrs" v-on="$attrs" class="finance-dropdown">
        <slot></slot>
    </PrimeSelect>
</template>

<script lang="ts">
import PrimeSelect from 'primevue/select';
import { defineComponent } from 'vue';

export default defineComponent({
    name: 'FinanceSelect', // or keep the same name if you prefer
    components: {
        PrimeSelect
    }
})
</script>

<style scoped>
.finance-dropdown {
    width: 100%;
}
</style>
