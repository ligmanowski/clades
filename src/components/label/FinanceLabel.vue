<template>
    <label class="block text-sm font-medium text-muted-color mb-1">
        <slot />
    </label>
</template>

<script lang="ts">
import { defineComponent } from 'vue';

export default defineComponent({
    name: 'FinanceLabel',
})
</script>
