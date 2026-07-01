<template>
    <div class="card max-w-3xl mx-auto p-6 space-y-6">
        <!-- Single Group: B3 Imports -->
        <div class="border rounded-lg p-6 bg-white text-center space-y-6">
            <!-- Group Title -->
            <h5 class="text-lg font-medium">{{ t('import.b3-imports') }}</h5>

            <!-- Selector, centered -->
            <SelectButton v-model="importType" :options="importOptions" optionLabel="name" optionValue="value"
                class="mx-auto" />

            <!-- File upload area -->
            <div class="asset-import p-4 border-2 border-dashed border-gray-300 rounded-lg"
                @dragover.prevent="dragging = true" @dragleave.prevent="dragging = false" @drop.prevent="onDrop"
                :class="{ 'border-blue-400 bg-blue-50': dragging }">
                <input type="file" ref="input" class="hidden" accept=".xlsx,.xls" @change="onFileChange" />

                <div class="flex flex-col items-center justify-center cursor-pointer" @click="triggerSelect">
                    <i class="pi pi-file-excel text-5xl text-green-600 mb-2" />
                    <p class="mb-1">{{ t('import.drag-drop') }}</p>
                    <small class="text-gray-500">{{ t('import.file-types') }}</small>
                </div>

                <div v-if="file" class="mt-6 space-y-4">
                    <div class="flex items-center justify-center gap-2">
                        <i class="pi pi-file-excel text-3xl text-green-600" />
                        <span class="font-medium truncate max-w-xs">{{ file.name }}</span>
                    </div>

                    <div class="flex justify-center gap-4">
                        <Button :label="t('import.upload')" icon="pi pi-cloud-upload" @click="uploadFile" :loading="isUploading" />
                        <Button :label="t('import.clear')" icon="pi pi-times" severity="danger" @click="clearFile" />
                    </div>

                    <!-- Progress bar shown during upload -->
                    <ProgressBar :value="uploadProgress" :showValue="false" class="mt-4" />
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import Button from 'primevue/button';
import ProgressBar from 'primevue/progressbar';
import SelectButton from 'primevue/selectbutton';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

// Emit the selected File[] and importType up to the parent
const emit = defineEmits<{
    (e: 'file-selected', files: File[], type: 'transactions' | 'events'): void;
}>();

// 1) Import type selector
const importType = ref<'transactions' | 'events'>('transactions');
const importOptions = computed(() => [
    { name: t('import.trades'), value: 'transactions' },
    { name: t('import.movements'), value: 'events' }
]);

// 2) File pick state
const input = ref<HTMLInputElement>();
const file = ref<File | null>(null);
const dragging = ref(false);

// 3) Upload progress and loading state
const isUploading = ref(false);
const uploadProgress = ref(0);

function triggerSelect() {
    input.value?.click();
}

function onFileChange(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0] || null;
    file.value = f;
}

function onDrop(e: DragEvent) {
    const f = e.dataTransfer?.files[0] || null;
    file.value = f;
    dragging.value = false;
}

function uploadFile() {
    if (!file.value) return;

    // Set the loading state and reset progress.
    isUploading.value = true;
    uploadProgress.value = 0;

    // Simulate upload progress.
    const interval = setInterval(() => {
        uploadProgress.value += 10; // Increase progress (simulated)
        if (uploadProgress.value >= 100) {
            clearInterval(interval);
            isUploading.value = false;
            // Emit event that the file has been "uploaded"
            emit('file-selected', [file.value], importType.value);
        }
    }, 300);
}

function clearFile() {
    file.value = null;
    if (input.value) input.value.value = '';
}

// Expose clearFile() so parent components can call it
defineExpose({
    clearFile
});
</script>

<style scoped>
.asset-import {
    transition: background-color 0.2s, border-color 0.2s;
}

.asset-import .truncate {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
</style>
