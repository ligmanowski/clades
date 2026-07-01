<script setup lang="ts">
import Image from 'primevue/image'

// Public asset
const imgUrl = '/assets/not-found-cow.png'
const MAX_W = '520px'
</script>

<template>
  <!-- full-width row, then center the inner block -->
  <div class="p-4 w-full flex justify-center">
    <div class="nf-inner">
      <Image
        :src="imgUrl"
        alt="404 — Not Found"
        :imageStyle="{ width: '100%', height: 'auto', maxWidth: MAX_W, borderRadius: '12px' }"
      />

      <h1 class="mt-3 text-3xl font-semibold">Looks like this page got abducted 👽🐄</h1>

      <div class="mt-3 flex justify-center">
        <RouterLink to="/">
          <Button label="Go Home" icon="pi pi-home" />
        </RouterLink>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* center the column and keep text aligned with the image */
.nf-inner {
  max-width: 520px;   /* match MAX_W */
  width: 100%;
  margin-left: auto;
  margin-right: auto;
  text-align: center;
}
</style>
