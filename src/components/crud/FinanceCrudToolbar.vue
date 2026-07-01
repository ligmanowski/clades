<template>
    <Toolbar class="mb-6">
      <template #start>
        <Button label="New" icon="pi pi-plus" class="mr-2" @click="$emit('New')" />
        <Button
          label="Delete"
          icon="pi pi-trash"
          severity="danger"
          outlined
          @click="$emit('Delete')"
          :disabled="deleteDisabled"
        />
      </template>
      <template #end>
        <FileUpload
          mode="basic"
          accept="*/*"
          :maxFileSize="maxFileSize"
          label="Import"
          customUpload
          @upload="$emit('Import', $event)"
          chooseLabel="Import"
          auto
          :chooseButtonProps="{ severity: 'secondary' }"
          class="mr-2"
        />
        <Button label="Export" icon="pi pi-upload" severity="secondary" @click="$emit('Export')" />
      </template>
    </Toolbar>
  </template>

  <script setup lang="ts">
  const props = defineProps<{
    deleteDisabled: boolean;
    maxFileSize?: number;
  }>();

  // default maxFileSize to 1MB
  const maxFileSize = props.maxFileSize ?? 1000000;
  </script>
