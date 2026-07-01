<template>
    <FileUpload :name="name" :url="uploadPath" :multiple="multiple" :auto="auto" :dragDrop="dragDrop" :accept="accept"
        :mode="mode" :showUploadButton="showUploadButton" :showCancelButton="showCancelButton"
        :chooseLabel="chooseLabel" :uploadLabel="uploadLabel" :cancelLabel="cancelLabel" class="w-full"
        @before-send="onBeforeSend" @upload="onUpload" @error="onError" v-bind="$attrs" />
</template>

<script setup lang="ts">
import FileUpload from 'primevue/fileupload'
import { defineEmits, defineProps } from 'vue'

// Define props for the wrapper component.
const props = defineProps({
    uploadPath: {
        type: String,
        required: true,
    },
    name: {
        type: String,
        default: 'file',
    },
    multiple: {
        type: Boolean,
        default: false,
    },
    auto: {
        type: Boolean,
        default: false,
    },
    dragDrop: {
        type: Boolean,
        default: true,
    },
    accept: {
        type: String,
        default: '.xlsx',
    },
    mode: {
        type: String as () => 'advanced' | 'basic',
        default: 'advanced',
    },
    showUploadButton: {
        type: Boolean,
        default: true,
    },
    showCancelButton: {
        type: Boolean,
        default: true,
    },
    chooseLabel: {
        type: String,
        default: 'Choose File',
    },
    uploadLabel: {
        type: String,
        default: 'Upload File',
    },
    cancelLabel: {
        type: String,
        default: 'Cancel',
    },
})

// Re-emit events from the underlying FileUpload.
const emits = defineEmits(['before-send', 'upload', 'error'])

function onBeforeSend(event: any) {
    emits('before-send', event)
}

function onUpload(event: any) {
    emits('upload', event)
}

function onError(event: any) {
    emits('error', event)
}
</script>
