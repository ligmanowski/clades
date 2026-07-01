<script setup lang="ts">
import FinanceToast from '@/components/toast/FinanceToast.vue'
import Current from './Current.vue'
import New from './New.vue'

import { onMounted, ref, inject, provide } from 'vue'
import { PortfolioInformation, PortfolioService } from '@/services/PortfolioService'
import UserService, { UserServiceKey } from '@/services/UserService'

const user = inject<typeof UserService>(UserServiceKey)

const financeToastRef = ref<any>(null)
const portfolios = ref<PortfolioInformation[]>([])

function showToast(severity: string, summary: string, detail?: string) {
  financeToastRef.value?.add({
    severity,
    summary,
    detail: detail ?? '',
    life: 4000
  })
}

async function loadPortfolios() {
  try {
    const ownerId = user?.ownerId
    if (!ownerId) {
      showToast('warn', 'No user', 'Please sign in to view portfolios.')
      portfolios.value = []
      return
    }

    const result = await PortfolioService.getPortfolioInformation(ownerId)
    console.log('Portfolio Information:', result)

    if (!result || result.length === 0) {
      showToast('info', 'No portfolios found', "You don't have any portfolio, please add one.")
    }

    portfolios.value = result ?? []
  } catch (error) {
    showToast('error', 'API Error', 'Unable to fetch your portfolio information.')
  }
}

// Provide reload function for child components
provide('reloadPortfolios', loadPortfolios)

onMounted(loadPortfolios)
</script>

<template>
  <div class="p-4">
    <!-- Toast Handler -->
    <FinanceToast ref="financeToastRef" />

    <!-- Section to create new portfolio -->
    <New :toastRef="financeToastRef" @portfolio-created="loadPortfolios" />

    <!-- Show existing portfolios -->
    <Current v-if="portfolios.length > 0" :portfolios="portfolios" />
  </div>
</template>
