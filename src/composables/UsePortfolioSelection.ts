import { ref, watch, computed } from 'vue'
import { PortfolioService, type PortfolioInformation } from '@/services/PortfolioService'

/**
 * Global portfolio selection with readiness guarantees.
 * Use:
 *  const pf = UsePortfolioSelection()
 *  await pf.whenReady()
 *  if (pf.selectedId.value) { ... }
 *
 * Supports shared portfolios:
 *  - isShared: true if current portfolio is shared with the user
 *  - canEdit: true if user has write access (owned or shared with write permission)
 *  - accessLevel: 'read' | 'write' for the selected portfolio
 */
const loading = ref(false)
const error = ref<string | null>(null)
const portfolios = ref<PortfolioInformation[]>([])
const selectedId = ref<string | null>(null)
const ready = ref(false)

let _loadOnce: Promise<void> | null = null

async function loadPortfolios() {
  if (_loadOnce) return _loadOnce
  _loadOnce = (async () => {
    loading.value = true
    error.value = null
    ready.value = false
    try {
      const list = await PortfolioService.getPortfolioInformation()
      portfolios.value = Array.isArray(list) ? list : []

      // restore persisted id if still valid
      const persisted = localStorage.getItem('pf:selectedId') || ''
      const exists = portfolios.value.some(p => p.id === persisted)
      if (exists) {
        selectedId.value = persisted
      } else if (!selectedId.value && portfolios.value.length === 1) {
        selectedId.value = portfolios.value[0].id
      }
    } catch (e) {
      console.error('[UsePortfolioSelection] load error:', e)
      error.value = 'Unable to load portfolios.'
    } finally {
      loading.value = false
      ready.value = true
    }
  })()
  return _loadOnce
}

// Computed properties for the selected portfolio
const selectedPortfolio = computed(() =>
  portfolios.value.find(p => p.id === selectedId.value) ?? null
)

const isShared = computed(() => selectedPortfolio.value?.isShared ?? false)

const accessLevel = computed<'read' | 'write'>(() =>
  (selectedPortfolio.value?.accessLevel as 'read' | 'write') ?? 'write'
)

// canEdit is true if user owns the portfolio or has write access
const canEdit = computed(() => !isShared.value || accessLevel.value === 'write')

export function UsePortfolioSelection() {
  // kick off load once the composable is used anywhere
  void loadPortfolios()

  function whenReady(): Promise<void> {
    if (ready.value) return Promise.resolve()
    return new Promise(resolve => {
      const stop = watch(ready, v => {
        if (v) { stop(); resolve() }
      })
    })
  }

  watch(selectedId, id => {
    if (id) localStorage.setItem('pf:selectedId', id)
  }, { flush: 'post' })

  return {
    loading,
    error,
    portfolios,
    selectedId,
    selectedPortfolio,
    ready,
    whenReady,
    // Permission helpers for shared portfolios
    isShared,
    accessLevel,
    canEdit,
    refresh: async () => { _loadOnce = null; await loadPortfolios() }
  }
}
