<template>
    <form @submit.prevent="$emit('submit')" class="finance-form">
        <slot />
    </form>
</template>

<script lang="ts">
import { defineComponent } from 'vue';

export default defineComponent({
    name: 'FinanceForm'
})
</script>

<style scoped>
.finance-form {
    /* optional styles */
}
</style>
