<script setup lang="ts">
import Column from 'primevue/column';
import { useAttrs, useSlots } from 'vue';

const attrs = useAttrs();
const slots = useSlots();
</script>

<template>
    <Column v-bind="attrs">
        <template v-if="$slots.body" #body="slotProps">
            <slot name="body" v-bind="slotProps" />
        </template>
        <template v-if="$slots.header" #header="slotProps">
            <slot name="header" v-bind="slotProps" />
        </template>
        <template v-if="$slots.footer" #footer="slotProps">
            <slot name="footer" v-bind="slotProps" />
        </template>
        <template v-if="$slots.editor" #editor="slotProps">
            <slot name="editor" v-bind="slotProps" />
        </template>
        <template v-if="$slots.filter" #filter="slotProps">
            <slot name="filter" v-bind="slotProps" />
        </template>
        <slot />
    </Column>
</template>
