// src/composables/useBudgetIntegration.ts
// Fire-and-forget integration: syncs portfolio operations to HomeBudget entries

import { BudgetService, type Category, type CreateCategoryRequest } from '@/services/BudgetService'
import { UseBudgetSelection } from './UseBudgetSelection'
import { ExchangeRateService } from '@/services/ExchangeRateService'

/* ---------- Constants ---------- */
const ASSET_BUILDING_CATEGORY = 'Asset Building'
const INVESTMENT_INCOME_CATEGORY = 'Investment Income'
const ASSET_BUILDING_GROUP: CreateCategoryRequest['categoryGroup'] = 'Saving'
const INVESTMENT_INCOME_GROUP: CreateCategoryRequest['categoryGroup'] = 'Income'

/* ---------- Module-level category cache ---------- */
let _assetBuildingCategoryId: string | null = null
let _investmentIncomeCategoryId: string | null = null
let _cachedLedgerId: string | null = null

/* ---------- Internal helpers ---------- */

async function ensureCategory(
  ledgerId: string,
  name: string,
  group: CreateCategoryRequest['categoryGroup'],
): Promise<Category | null> {
  // Invalidate cache when ledger changes
  if (_cachedLedgerId !== ledgerId) {
    _assetBuildingCategoryId = null
    _investmentIncomeCategoryId = null
    _cachedLedgerId = ledgerId
  }

  // Check cache
  const cachedId = name === ASSET_BUILDING_CATEGORY
    ? _assetBuildingCategoryId
    : _investmentIncomeCategoryId
  if (cachedId) return { id: cachedId, name, targetAllocation: 0, groupName: group }

  // Fetch categories and look for existing
  const categories = await BudgetService.getCategories(ledgerId)
  const existing = categories.find(
    c => c.name.toLowerCase() === name.toLowerCase() && c.groupName === group,
  )
  if (existing) {
    if (name === ASSET_BUILDING_CATEGORY) _assetBuildingCategoryId = existing.id
    else _investmentIncomeCategoryId = existing.id
    return existing
  }

  // Auto-create
  const created = await BudgetService.createCategory({
    name,
    targetAllocation: 0,
    categoryGroup: group,
    ledgerId,
  })
  if (name === ASSET_BUILDING_CATEGORY) _assetBuildingCategoryId = created.id
  else _investmentIncomeCategoryId = created.id
  return created
}

/* ---------- Public composable ---------- */

export function useBudgetIntegration() {
  const { selectedId, whenReady } = UseBudgetSelection()

  /**
   * Record an asset purchase as a Saving / Asset Building budget entry.
   * Fire-and-forget: catches all errors internally.
   */
  async function recordAssetPurchase(params: {
    amountBrl: number
    date: Date | string
    description: string
  }): Promise<void> {
    try {
      await whenReady()
      const ledgerId = selectedId.value
      if (!ledgerId) return

      if (params.amountBrl <= 0) return

      const category = await ensureCategory(ledgerId, ASSET_BUILDING_CATEGORY, ASSET_BUILDING_GROUP)
      if (!category) return

      const d = params.date instanceof Date ? params.date : new Date(params.date)

      await BudgetService.createEntry({
        name: params.description,
        amount: Math.round(params.amountBrl * 100) / 100,
        ledgerId,
        categoryId: category.id,
        monthBase12: d.getMonth() + 1,
        year: d.getFullYear(),
        dayOfMonth: d.getDate(),
        category,
        tags: ['auto:portfolio'],
      })
      console.info('[BudgetIntegration] Asset purchase recorded:', params.description, params.amountBrl)
    } catch (e) {
      console.warn('[BudgetIntegration] Failed to record asset purchase:', e)
    }
  }

  /**
   * Record a dividend/income as an Income / Investment Income budget entry.
   * Fire-and-forget. For USD amounts, converts to BRL using the dividend date.
   */
  async function recordDividendIncome(params: {
    amountBrl?: number
    amountUsd?: number
    date: Date | string
    description: string
  }): Promise<void> {
    try {
      await whenReady()
      const ledgerId = selectedId.value
      if (!ledgerId) return

      let amount = params.amountBrl ?? 0
      if (!amount && params.amountUsd) {
        const d = params.date instanceof Date ? params.date : new Date(params.date)
        const rate = await ExchangeRateService.usdToBrlOn(d)
        if (rate) {
          amount = params.amountUsd * rate
        } else {
          console.warn('[BudgetIntegration] No exchange rate for dividend, skipping')
          return
        }
      }
      if (amount <= 0) return

      const category = await ensureCategory(ledgerId, INVESTMENT_INCOME_CATEGORY, INVESTMENT_INCOME_GROUP)
      if (!category) return

      const d = params.date instanceof Date ? params.date : new Date(params.date)

      await BudgetService.createEntry({
        name: params.description,
        amount: Math.round(amount * 100) / 100,
        ledgerId,
        categoryId: category.id,
        monthBase12: d.getMonth() + 1,
        year: d.getFullYear(),
        dayOfMonth: d.getDate(),
        category,
        tags: ['auto:portfolio'],
      })
      console.info('[BudgetIntegration] Dividend income recorded:', params.description, amount)
    } catch (e) {
      console.warn('[BudgetIntegration] Failed to record dividend income:', e)
    }
  }

  /**
   * Bulk record with bounded concurrency. Fire-and-forget.
   */
  async function recordBulk(
    items: Array<{
      type: 'purchase' | 'dividend'
      amountBrl?: number
      amountUsd?: number
      date: Date | string
      description: string
    }>,
    concurrency = 3,
  ): Promise<void> {
    if (!items.length) return
    let index = 0
    async function worker() {
      while (index < items.length) {
        const i = index++
        const item = items[i]
        if (item.type === 'purchase') {
          await recordAssetPurchase({ amountBrl: item.amountBrl ?? 0, date: item.date, description: item.description })
        } else {
          await recordDividendIncome({ amountBrl: item.amountBrl, amountUsd: item.amountUsd, date: item.date, description: item.description })
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()))
  }

  return { recordAssetPurchase, recordDividendIncome, recordBulk }
}
