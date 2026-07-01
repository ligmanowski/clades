<script setup>
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { configureAllocationPortfolio } from '@/services/AllocationService'

const { selectedId } = UsePortfolioSelection()
configureAllocationPortfolio(() => selectedId.value)
</script>

<template>
    <router-view />
</template>

<style scoped></style>
