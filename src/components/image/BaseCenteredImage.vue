<script setup lang="ts">
import Image from 'primevue/image'

interface Props {
  /** required image source (URL or imported asset) */
  src: string
  alt?: string
  maxWidth?: string
}
const props = withDefaults(defineProps<Props>(), {
  alt: 'Image',
  maxWidth: '420px'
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
