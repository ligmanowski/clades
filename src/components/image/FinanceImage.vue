<script setup lang="ts">
import Image from 'primevue/image'

const props = withDefaults(defineProps<{
  src: string
  alt?: string
  maxWidth?: string
}>(), {
  alt: 'Image',
  maxWidth: '520px'
})
</script>

<template>
  <div class="w-full flex justify-content-center">
    <Image
      :src="props.src"
      :alt="props.alt"
      :imageStyle="{ width: '100%', height: 'auto', maxWidth: props.maxWidth, borderRadius: '12px' }"
    />
  </div>
</template>
