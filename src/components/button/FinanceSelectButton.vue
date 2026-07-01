<template>
    <div class="custom-selectbutton w-full">
        <SelectButton v-model="value" :options="options" optionLabel="label" optionValue="value" class="w-full"
            v-bind="$attrs" />
    </div>
</template>

<script setup lang="ts">
import SelectButton from 'primevue/selectbutton'
import { computed, defineEmits, defineProps } from 'vue'

const props = defineProps({
    modelValue: {
        type: [String, Number, Object],
        default: null,
    },
    options: {
        type: Array,
        default: () => []
    }
})

const emits = defineEmits(['update:modelValue'])

const value = computed({
    get: () => props.modelValue,
    set: (val) => emits('update:modelValue', val)
})
</script>

<!-- No 'scoped' attribute, so these styles apply globally. -->
<style>
.custom-selectbutton .p-buttonset {
    display: flex;
    justify-content: space-around;
    width: 100%;
}

.custom-selectbutton .p-buttonset .p-button {
    flex: 1 1 0;
    text-align: center;
    margin: 0 0.25rem;
}
</style>
