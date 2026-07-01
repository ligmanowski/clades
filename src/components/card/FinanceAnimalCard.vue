<template>
    <Card class="w-56 shadow rounded-2xl text-center p-4 hover:shadow-lg transition-all cursor-pointer">
        <template #header>
            <div class="flex justify-center">
                <i :class="icon" class="text-4xl text-primary mb-2"></i>
            </div>
        </template>
        <template #title>
            <span class="font-semibold text-md">{{ name }}</span>
        </template>
        <template #content>
            <p class="text-xs text-gray-500 dark:text-gray-400 mt-2">{{ description }}</p>
        </template>
    </Card>
</template>

<script setup lang="ts">
import Card from 'primevue/card';
import { defineProps } from 'vue';

defineProps<{
    name: string
    icon: string
    description: string
}>()
</script>
