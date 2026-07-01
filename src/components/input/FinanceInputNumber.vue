<template>
    <PrimeInputNumber v-bind="$attrs" v-on="$attrs" :modelValue="modelValue"
        @update:modelValue="$emit('update:modelValue', $event)" class="finance-input-number" />
</template>

<script lang="ts">
import PrimeInputNumber from 'primevue/inputnumber';
import { defineComponent } from 'vue';

export default defineComponent({
    name: 'FinanceInputNumber',
    components: {
        PrimeInputNumber
    },
    props: {
        modelValue: Number
    },
    emits: ['update:modelValue']
})
</script>

<style scoped>
.finance-input-number {
    @apply w-full;
}
</style>
