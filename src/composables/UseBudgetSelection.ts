// src/composables/UseBudgetSelection.ts
// Singleton composable for global budget selection (same pattern as UsePortfolioSelection)

import { ref, watch } from 'vue'
import { BudgetService, type Budget } from '@/services/BudgetService'

const loading = ref(false)
const error = ref<string | null>(null)
const budgets = ref<Budget[]>([])
const selectedId = ref<string | null>(null)
const ready = ref(false)

let _loadOnce: Promise<void> | null = null

async function loadBudgets() {
  if (_loadOnce) return _loadOnce
  _loadOnce = (async () => {
    loading.value = true
    error.value = null
    ready.value = false
    try {
      const list = await BudgetService.listBudgets()
      budgets.value = Array.isArray(list) ? list : []

      // Restore persisted id if still valid
      const persisted = localStorage.getItem('budget:selectedId') || ''
      const exists = budgets.value.some(b => b.id === persisted)
      if (exists) {
        selectedId.value = persisted
      } else if (!selectedId.value && budgets.value.length === 1) {
        selectedId.value = budgets.value[0].id
      }
    } catch (e) {
      console.error('[UseBudgetSelection] load error:', e)
      error.value = 'Unable to load budgets.'
    } finally {
      loading.value = false
      ready.value = true
    }
  })()
  return _loadOnce
}

export function UseBudgetSelection() {
  void loadBudgets()

  function whenReady(): Promise<void> {
    if (ready.value) return Promise.resolve()
    return new Promise(resolve => {
      const stop = watch(ready, v => {
        if (v) { stop(); resolve() }
      })
    })
  }

  watch(selectedId, id => {
    if (id) localStorage.setItem('budget:selectedId', id)
  }, { flush: 'post' })

  return {
    loading,
    error,
    budgets,
    selectedId,
    ready,
    whenReady,
    refresh: async () => { _loadOnce = null; await loadBudgets() },
  }
}
