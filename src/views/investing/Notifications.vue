<template>
    <div class="p-6">
        <h1 class="text-4xl font-bold mb-4 text-center">{{ t('wip.title') }}</h1>
        <div class="text-center space-y-2">
            <p class="text-lg">{{ t('wip.message1') }}</p>
            <p class="text-lg">{{ t('wip.message2') }}</p>
            <p class="text-lg">{{ t('wip.message3') }}</p>
        </div>
    </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
</script>

<style scoped>
/* no full-screen any more — let AppLayout handle sidebar vs content */
</style>
