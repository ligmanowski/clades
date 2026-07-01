<script setup lang="ts">
import AssetImport from '@/components/asset/AssetImport.vue';
import AssetSuggestionsTable from '@/components/asset/AssetSuggestionsTable.vue';
import { AllocationService } from '@/services/AllocationService';
import { ref } from 'vue';

interface ImportedAsset {
    name: string;
    quantity: number;
    eventType: string;
    country: { code: string; name: string };
}

// Holds the API response, mapped into table rows
const importedAssets = ref<ImportedAsset[]>([]);

/**
 * Called when the user drops/selects a file in the AssetImport component.
 * Uploads the file, then maps the `assetResponses` into `importedAssets`.
 */
const onFileSelected = async (files: File[]) => {
    if (!files.length) return;

    try {
        const resp = await AllocationService.uploadAssetFile(files[0]);
        const data = resp.data.assetResponses as Array<{
            name: string;
            quantity: number;
            eventType: string;
        }>;

        importedAssets.value = data.map(item => ({
            name: item.name,
            quantity: item.quantity,
            eventType: item.eventType,
            country: { code: 'br', name: 'Brazil' }
        }));
    } catch (error) {
        console.error('Import failed', error);
    }
};
</script>

<template>
    <div class="asset-selection p-6 rounded-xl mt-8"
        :style="{ backgroundColor: 'var(--surface-card)', color: 'var(--text-color)' }">
        <h3 class="text-xl font-semibold mb-6">Asset Selection</h3>

        <!-- 1) File Import -->
        <div class="mb-6">
            <h4 class="text-lg font-medium mb-2">Import Assets File</h4>
            <AssetImport @file-selected="onFileSelected" />
        </div>

        <!-- 2) Imported Assets Table -->
        <div>
            <h4 class="text-lg font-medium mb-2">Imported Assets</h4>
            <AssetSuggestionsTable :assets="importedAssets" />
        </div>
    </div>
</template>

<style scoped>
/* Follows your existing theming; no fixed colors here */
</style>
