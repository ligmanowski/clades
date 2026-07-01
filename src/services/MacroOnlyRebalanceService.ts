// src/services/MacroOnlyRebalanceService.ts
/**
 * Macro-Only Rebalance Service
 *
 * This service implements rebalancing using ONLY macro allocation percentages.
 * When allocating money within an asset type, it distributes EVENLY among all assets
 * of that type (no individual asset targets or sector targets are used).
 *
 * Example:
 * - Macro says: 20% to Brazilian Stocks
 * - You have 5 BR stocks in portfolio
 * - Each stock gets 20% / 5 = 4% of the allocated amount
 *
 * For assets not yet in portfolio but with 0% target ratio,
 * they are NOT included in the distribution.
 */

import type { AssetLedgerResponse } from './PortfolioService'
import type { FixedIncomeAsset } from './FixedIncomeService'

/* ===== Types ===== */
export interface MacroAllocationInput {
  brazil: number // Percentage target for BR stocks (0-100)
  fii: number // Percentage target for FIIs (0-100)
  fixed: number // Percentage target for Fixed Income (0-100)
  american: number // Percentage target for US stocks (0-100)
  reit: number // Percentage target for REITs (0-100)
  crypto?: number // Percentage target for Crypto (0-100)
}

export type AssetTypeCode = 'br-stocks' | 'fii' | 'fixed-income' | 'us-stocks' | 'reit' | 'crypto'

export interface AssetTypeData {
  name: string
  type: AssetTypeCode
  total: number // Current value in BRL
  target: number // Target percentage (0-100)
  currency: 'BRL' | 'USD'
  rows: any[] // AssetLedgerResponse[] or FixedIncomeAsset[]
}

export interface RebalanceSuggestion {
  assetType: string
  assetTypeCode: string
  assetName: string
  ticker: string
  action: 'BUY' | 'SELL'
  amountBRL: number
  shares: number | null
  currentPrice: number
  currency: string
  usdBrlRate: number
  currentAllocation: number
  newAllocation: number
  rating?: number
}

export interface MacroAllocationTableRow {
  assetType: string
  currentValue: number
  currentPct: number
  targetPct: number
  afterEventPct: number
  adjustment: number
  currency: 'BRL' | 'USD'
  usdBrlRate: number
}

export interface DebugStep {
  step: number
  description: string
  details: string
}

export interface RebalanceResult {
  suggestions: RebalanceSuggestion[]
  macroData: MacroAllocationTableRow[]
  totalAfterEvent: number
  isDeposit: boolean
  debugSteps: DebugStep[]
}

/* ===== Helper Functions ===== */
const num = (v: unknown, d = 0): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : d
}

const stockRowCurrentValue = (s: AssetLedgerResponse): number => {
  const backend = num((s as any)?.totalCurrentValue)
  if (backend !== 0) return backend
  return num(s?.quantity) * num(s?.currentPrice)
}

/**
 * Build crypto rebalance suggestions. Crypto mirrors stocks (even split among holdings)
 * BUT allows FRACTIONAL quantities — coins are expensive (e.g. BTC), so we suggest partial
 * coins (e.g. 0.00023 BTC) instead of whole shares. Prices are in USD.
 * Shared by all rebalance modes (MacroOnly, Sector, AssetAllocation).
 */
export function buildCryptoSuggestions(opts: {
  assetTypeName: string
  assetTypeCode: string
  allocated: number
  rows: any[]
  usdBrlRate: number
  isAddingMoney: boolean
  currentTotalValue: number
  newTotalValue: number
}): RebalanceSuggestion[] {
  const { assetTypeName, assetTypeCode, allocated, rows, usdBrlRate, isAddingMoney, currentTotalValue, newTotalValue } = opts
  const out: RebalanceSuggestion[] = []

  const cryptoRows = (rows || []).filter((r: any) => num(r.quantity) > 0 && num(r.currentPrice) > 0)

  // No holdings yet: show a placeholder so the user knows how much to allocate
  if (cryptoRows.length === 0) {
    out.push({
      assetType: assetTypeName,
      assetTypeCode,
      assetName: `[Select ${assetTypeName}]`,
      ticker: '[MANUAL]',
      action: isAddingMoney ? 'BUY' : 'SELL',
      amountBRL: allocated,
      shares: null,
      currentPrice: 0,
      currency: 'USD',
      usdBrlRate,
      currentAllocation: 0,
      newAllocation: newTotalValue > 0 ? (allocated / newTotalValue) * 100 : 0,
    })
    return out
  }

  const perAssetAmount = allocated / cryptoRows.length

  for (const r of cryptoRows) {
    const ticker = r.assetTicker || r.assetName || ''
    const priceUSD = num(r.currentPrice)
    const priceBRL = priceUSD * usdBrlRate
    if (priceBRL <= 0) continue

    const ownedCoins = num(r.quantity)
    const currentValueBRL = (num(r.totalCurrentValue) || ownedCoins * priceUSD) * usdBrlRate

    // FRACTIONAL: no Math.floor — coins can be partial
    let coinsToTrade: number
    if (isAddingMoney) {
      coinsToTrade = perAssetAmount / priceBRL
    } else {
      coinsToTrade = Math.min(perAssetAmount / priceBRL, ownedCoins)
    }

    const actualAmount = coinsToTrade * priceBRL
    if (Math.abs(coinsToTrade) < 1e-9 || actualAmount < 0.01) continue

    const valueChange = isAddingMoney ? actualAmount : -actualAmount
    const newValue = Math.max(0, currentValueBRL + valueChange)

    out.push({
      assetType: assetTypeName,
      assetTypeCode,
      assetName: ticker,
      ticker,
      action: isAddingMoney ? 'BUY' : 'SELL',
      amountBRL: actualAmount,
      shares: coinsToTrade,
      currentPrice: priceUSD,
      currency: 'USD',
      usdBrlRate,
      currentAllocation: currentTotalValue > 0 ? (currentValueBRL / currentTotalValue) * 100 : 0,
      newAllocation: newTotalValue > 0 ? (newValue / newTotalValue) * 100 : 0,
    })
  }

  return out
}

/**
 * Water-fill allocation for BUY: pour `amount` into the items with the LARGEST shortfall
 * (need-to-reach-target) FIRST, bringing the most-behind item down to the next item's level
 * before sharing between them, and so on. This CLOSES gaps in priority order (most-behind first)
 * instead of distributing proportionally — e.g. if BR is 8% behind and US 6% behind, BR is filled
 * until it ties US (US gets nothing), then both are filled together.
 *
 * `need` is the BRL amount each item needs to reach its target (target value − current value).
 * `amount` is the budget to distribute (caller passes min(input, sum-of-needs); surplus beyond
 * total need is handled separately). Each item is implicitly capped at its own need.
 * Returns a name→allocated map.
 */
export function waterFillByNeed(items: { name: string; need: number }[], amount: number): Record<string, number> {
  const EPS = 0.01
  const active = items
    .filter(i => i.need > EPS)
    .map(i => ({ name: i.name, remaining: i.need, alloc: 0 }))

  let budget = amount
  let guard = 0
  while (budget > EPS && active.some(i => i.remaining > EPS) && guard++ < 10000) {
    const pool = active.filter(i => i.remaining > EPS)
    const maxShort = Math.max(...pool.map(i => i.remaining))
    const top = pool.filter(i => i.remaining >= maxShort - EPS)
    const rest = pool.filter(i => i.remaining < maxShort - EPS)
    const nextShort = rest.length ? Math.max(...rest.map(i => i.remaining)) : 0

    const stepPer = maxShort - nextShort
    const stepTotal = stepPer * top.length

    if (stepPer > EPS && stepTotal <= budget) {
      // Bring the top tier down to the next level
      top.forEach(i => { i.alloc += stepPer; i.remaining -= stepPer })
      budget -= stepTotal
    } else {
      // Not enough to fully equalize — share the remaining budget across the top tier
      const per = budget / top.length
      top.forEach(i => { i.alloc += per; i.remaining -= per })
      budget = 0
    }
  }

  const result: Record<string, number> = {}
  for (const i of active) if (i.alloc > EPS) result[i.name] = i.alloc
  return result
}

/* ===== Service ===== */
export const MacroOnlyRebalanceService = {
  /**
   * Calculate rebalance suggestions using Macro-Only mode.
   * Distributes money EVENLY among all assets within each asset type.
   */
  calculate(params: {
    assetTypes: AssetTypeData[]
    idealAlloc: MacroAllocationInput
    currentTotalValue: number
    inputAmountBRL: number
    usdBrlRate: number
  }): RebalanceResult {
    const { assetTypes, currentTotalValue, inputAmountBRL, usdBrlRate } = params

    const isAddingMoney = inputAmountBRL > 0
    const absoluteAmount = Math.abs(inputAmountBRL)
    const newTotalValue = currentTotalValue + inputAmountBRL

    const suggestions: RebalanceSuggestion[] = []
    const macroData: MacroAllocationTableRow[] = []
    const debugSteps: DebugStep[] = []

    debugSteps.push({
      step: 1,
      description: 'Input Parameters',
      details: `currentTotal=${currentTotalValue.toFixed(2)}, input=${inputAmountBRL.toFixed(2)}, newTotal=${newTotalValue.toFixed(2)}, isAdding=${isAddingMoney}`
    })

    debugSteps.push({
      step: 2,
      description: 'Asset Types Received',
      details: assetTypes.map(a => `${a.name}: total=${a.total.toFixed(2)}, target=${a.target}%`).join(' | ')
    })

    // Step 1: Calculate how much each asset type needs based on macro targets
    const assetTypeNeeds = assetTypes.map((asset) => {
      const currentPct = currentTotalValue > 0 ? (asset.total / currentTotalValue) * 100 : 0
      const referenceTotal = isAddingMoney ? newTotalValue : currentTotalValue
      const targetValue = (referenceTotal * asset.target) / 100
      const needToReachTarget = targetValue - asset.total
      return { ...asset, currentPct, targetValue, needToReachTarget }
    })

    debugSteps.push({
      step: 3,
      description: 'Asset Type Needs',
      details: assetTypeNeeds.map(a => `${a.name}: need=${a.needToReachTarget.toFixed(2)}`).join(' | ')
    })

    // Sort by need: for BUY, most underweight first; for SELL, most overweight first
    assetTypeNeeds.sort((a, b) => {
      if (isAddingMoney) {
        return b.needToReachTarget - a.needToReachTarget
      } else {
        return a.needToReachTarget - b.needToReachTarget
      }
    })

    // Step 2: Allocate input amount to asset types
    const allocations: { asset: (typeof assetTypeNeeds)[0]; allocated: number }[] = []

    if (isAddingMoney) {
      // BUY: First fill underweight types, then distribute remainder to ALL types by target
      const underweightTypes = assetTypeNeeds.filter((asset) => asset.needToReachTarget > 0 && asset.target > 0)
      const totalNeed = underweightTypes.reduce((sum, asset) => sum + asset.needToReachTarget, 0)

      debugSteps.push({
        step: 4,
        description: 'Underweight Types (BUY)',
        details: underweightTypes.length > 0
          ? underweightTypes.map(a => `${a.name}(need=${a.needToReachTarget.toFixed(2)})`).join(', ')
          : 'NONE - all types at or above target'
      })

      debugSteps.push({
        step: 5,
        description: 'Allocation Budget',
        details: `totalNeed=${totalNeed.toFixed(2)}, inputAmount=${absoluteAmount.toFixed(2)}`
      })

      let remainingToAllocate = absoluteAmount

      // Phase 1: WATER-FILL underweight types — close the largest gaps first (most-behind
      // gets filled until it ties the next-behind), instead of distributing proportionally.
      if (underweightTypes.length > 0 && totalNeed > 0) {
        const amountForUnderweight = Math.min(absoluteAmount, totalNeed)
        const filled = waterFillByNeed(
          underweightTypes.map(a => ({ name: a.name, need: a.needToReachTarget })),
          amountForUnderweight
        )

        for (const asset of underweightTypes) {
          const allocatable = filled[asset.name] || 0
          if (allocatable > 0.01) {
            allocations.push({ asset, allocated: allocatable })
            remainingToAllocate -= allocatable
            debugSteps.push({
              step: 5.1,
              description: `Phase1 WaterFill: ${asset.name}`,
              details: `need=${asset.needToReachTarget.toFixed(2)}, allocated=${allocatable.toFixed(2)}`
            })
          }
        }
      }

      // Phase 2: If there's remaining money, distribute to ALL types by target
      if (remainingToAllocate > 0.01) {
        debugSteps.push({
          step: 6,
          description: 'Phase2: Remaining Distribution',
          details: `remaining=${remainingToAllocate.toFixed(2)} to distribute by target %`
        })

        const totalTargetPct = assetTypeNeeds.reduce((sum, asset) => sum + asset.target, 0)

        if (totalTargetPct > 0) {
          for (const asset of assetTypeNeeds) {
            if (asset.target <= 0) continue
            const proportion = asset.target / totalTargetPct
            const additional = remainingToAllocate * proportion
            if (additional > 0.01) {
              const existingAlloc = allocations.find((a) => a.asset.name === asset.name)
              if (existingAlloc) {
                existingAlloc.allocated += additional
              } else {
                allocations.push({ asset, allocated: additional })
              }
            }
          }
        }
      }
    } else {
      // SELL: distribute proportionally across ALL types based on their target percentages
      // This ensures we withdraw from all asset classes, not just overweight ones
      const totalTargetPct = assetTypeNeeds.reduce((sum, asset) => sum + asset.target, 0)
      let remainingToSell = absoluteAmount

      if (totalTargetPct > 0) {
        // First pass: calculate proportional amounts
        const proportionalAllocations: { asset: (typeof assetTypeNeeds)[0]; desired: number }[] = []

        for (const asset of assetTypeNeeds) {
          if (asset.target <= 0 || asset.total <= 0) continue
          const proportion = asset.target / totalTargetPct
          const desiredSell = absoluteAmount * proportion
          proportionalAllocations.push({ asset, desired: desiredSell })
        }

        // Second pass: allocate respecting max sellable per type
        for (const { asset, desired } of proportionalAllocations) {
          if (remainingToSell <= 0.01) break

          const maxSellable = asset.total
          const toSell = Math.min(desired, maxSellable, remainingToSell)

          if (toSell > 0.01) {
            allocations.push({ asset, allocated: toSell })
            remainingToSell -= toSell
          }
        }

        // Third pass: if we still have remaining (some types were capped), redistribute
        if (remainingToSell > 0.01) {
          const typesWithCapacity = assetTypeNeeds.filter(
            (asset) => asset.total > 0 && !allocations.find((a) => a.asset.name === asset.name && a.allocated >= asset.total)
          )

          for (const asset of typesWithCapacity) {
            if (remainingToSell <= 0.01) break

            const existingAlloc = allocations.find((a) => a.asset.name === asset.name)
            const alreadySelling = existingAlloc?.allocated || 0
            const maxAdditional = asset.total - alreadySelling
            const additional = Math.min(maxAdditional, remainingToSell)

            if (additional > 0.01) {
              if (existingAlloc) {
                existingAlloc.allocated += additional
              } else {
                allocations.push({ asset, allocated: additional })
              }
              remainingToSell -= additional
            }
          }
        }
      }
    }

    debugSteps.push({
      step: 7,
      description: 'Final Allocations',
      details: allocations.length > 0
        ? allocations.map(a => `${a.asset.name}=${a.allocated.toFixed(2)}`).join(', ')
        : 'NO ALLOCATIONS MADE'
    })

    // Step 3: Build macro allocation table
    for (const assetType of assetTypes) {
      const allocation = allocations.find((a) => a.asset.name === assetType.name)
      const allocatedAmount = allocation?.allocated ?? 0
      const currentPct = currentTotalValue > 0 ? (assetType.total / currentTotalValue) * 100 : 0

      const newValue = Math.max(0, isAddingMoney ? assetType.total + allocatedAmount : assetType.total - allocatedAmount)
      const afterEventPct = newTotalValue > 0 ? (newValue / newTotalValue) * 100 : 0

      macroData.push({
        assetType: assetType.name,
        currentValue: assetType.total,
        currentPct: currentPct,
        targetPct: assetType.target,
        afterEventPct: afterEventPct,
        adjustment: isAddingMoney ? allocatedAmount : -allocatedAmount,
        currency: assetType.currency as 'BRL' | 'USD',
        usdBrlRate: usdBrlRate,
      })
    }

    // Step 4: Generate asset-level suggestions
    // Process stocks/FIIs/REITs first (they round to whole shares),
    // then Fixed Income (absorbs exact amounts + stock rounding leftovers).
    let stockRoundingLeftover = 0
    const fiAllocations: { asset: (typeof allocations)[0]['asset']; allocated: number }[] = []

    for (const { asset, allocated } of allocations) {
      if (allocated < 0.01) continue

      const assetTypeConfig = assetTypes.find((at) => at.name === asset.name)
      if (!assetTypeConfig) continue

      // Defer Fixed Income to process after stocks
      if (assetTypeConfig.type === 'fixed-income') {
        fiAllocations.push({ asset, allocated })
        continue
      }

      // Crypto: even split among holdings, FRACTIONAL quantities (no whole-share rounding)
      if (assetTypeConfig.type === 'crypto') {
        suggestions.push(...buildCryptoSuggestions({
          assetTypeName: asset.name,
          assetTypeCode: assetTypeConfig.type,
          allocated,
          rows: assetTypeConfig.rows,
          usdBrlRate,
          isAddingMoney,
          currentTotalValue,
          newTotalValue,
        }))
        continue
      }

      // For stocks/FIIs/REITs: distribute EVENLY among all holdings
      const stockRows = (assetTypeConfig.rows as AssetLedgerResponse[]).filter((r: any) => {
        const qty = num(r.quantity)
        const price = num(r.currentPrice)
        return qty > 0 && price > 0
      })

      // If user has NO holdings in this asset type, add a placeholder suggestion
      if (stockRows.length === 0) {
        suggestions.push({
          assetType: asset.name,
          assetTypeCode: assetTypeConfig.type,
          assetName: `[Select ${asset.name}]`,
          ticker: `[MANUAL]`,
          action: isAddingMoney ? 'BUY' : 'SELL',
          amountBRL: allocated,
          shares: null,
          currentPrice: 0,
          currency: assetTypeConfig.currency,
          usdBrlRate: usdBrlRate,
          currentAllocation: 0,
          newAllocation: newTotalValue > 0 ? (allocated / newTotalValue) * 100 : 0,
        })
        continue
      }

      const perAssetAmount = allocated / stockRows.length
      let totalActualSpent = 0

      for (const row of stockRows) {
        const r = row as any
        const ticker = r.assetTicker || r.assetName || ''
        const currentPrice = num(r.currentPrice)
        const currentValue = stockRowCurrentValue(row)
        const ownedShares = num(r.quantity)

        const priceBRL = assetTypeConfig.currency === 'USD' ? currentPrice * usdBrlRate : currentPrice

        if (priceBRL <= 0) continue

        let sharesToTrade = 0
        let actualAmount = 0

        if (isAddingMoney) {
          sharesToTrade = Math.floor(perAssetAmount / priceBRL)
          actualAmount = sharesToTrade * priceBRL
        } else {
          const maxSellableShares = ownedShares
          const desiredShares = Math.floor(perAssetAmount / priceBRL)
          sharesToTrade = Math.min(desiredShares, maxSellableShares)
          actualAmount = sharesToTrade * priceBRL
        }

        if (sharesToTrade <= 0) continue

        totalActualSpent += actualAmount
        const valueChange = isAddingMoney ? actualAmount : -actualAmount
        const newValue = Math.max(0, currentValue + valueChange)

        suggestions.push({
          assetType: asset.name,
          assetTypeCode: assetTypeConfig.type,
          assetName: ticker,
          ticker: ticker,
          action: isAddingMoney ? 'BUY' : 'SELL',
          amountBRL: actualAmount,
          shares: sharesToTrade,
          currentPrice: currentPrice,
          currency: assetTypeConfig.currency,
          usdBrlRate: usdBrlRate,
          currentAllocation: currentTotalValue > 0 ? (currentValue / currentTotalValue) * 100 : 0,
          newAllocation: newTotalValue > 0 ? (newValue / newTotalValue) * 100 : 0,
        })
      }

      // Track rounding leftover from share-based allocation
      stockRoundingLeftover += allocated - totalActualSpent
    }

    // Now process Fixed Income: allocated amount + stock rounding leftovers
    for (const { asset, allocated } of fiAllocations) {
      const assetTypeConfig = assetTypes.find((at) => at.name === asset.name)
      if (!assetTypeConfig) continue

      // Add stock rounding leftovers to the first FI allocation
      const totalFiAmount = allocated + stockRoundingLeftover
      stockRoundingLeftover = 0 // Only add once

      const fiAssets = (assetTypeConfig.rows as FixedIncomeAsset[]).filter(
        (r) => num(r.quantity) > 0 && num(r.currentValue) > 0
      )

      if (fiAssets.length > 0) {
        // Group by index to avoid duplicate suggestions for the same index
        const groupedByIndex = new Map<string, number>()
        for (const fi of fiAssets) {
          const index = fi.index || fi.bondCode || 'Fixed Income'
          groupedByIndex.set(index, (groupedByIndex.get(index) || 0) + num(fi.currentValue))
        }

        const uniqueIndices = Array.from(groupedByIndex.entries())
        const perIndexAmount = totalFiAmount / uniqueIndices.length

        for (const [index, currentValue] of uniqueIndices) {
          const valueChange = isAddingMoney ? perIndexAmount : -Math.min(perIndexAmount, currentValue)
          const newValue = Math.max(0, currentValue + valueChange)

          suggestions.push({
            assetType: asset.name,
            assetTypeCode: assetTypeConfig.type,
            assetName: index,
            ticker: index,
            action: isAddingMoney ? 'BUY' : 'SELL',
            amountBRL: Math.abs(valueChange),
            shares: null,
            currentPrice: 1,
            currency: assetTypeConfig.currency,
            usdBrlRate: usdBrlRate,
            currentAllocation: currentTotalValue > 0 ? (currentValue / currentTotalValue) * 100 : 0,
            newAllocation: newTotalValue > 0 ? (newValue / newTotalValue) * 100 : 0,
          })
        }
      }
    }

    // Step 5: Recalculate macro data based on actual traded amounts (after share rounding)
    if (suggestions.length > 0) {
      const actualByType = new Map<string, number>()
      for (const sug of suggestions) {
        const typeName = sug.assetType
        const currentAmount = actualByType.get(typeName) || 0
        const sugAmount = sug.action === 'BUY' ? sug.amountBRL : -sug.amountBRL
        actualByType.set(typeName, currentAmount + sugAmount)
      }

      const totalActualAdjustment = Array.from(actualByType.values()).reduce((sum, v) => sum + v, 0)
      const actualNewTotalValue = currentTotalValue + totalActualAdjustment

      for (const macro of macroData) {
        const actualAdjustment = actualByType.get(macro.assetType) || 0
        macro.adjustment = actualAdjustment
        const newValue = Math.max(0, macro.currentValue + actualAdjustment)
        macro.afterEventPct = actualNewTotalValue > 0 ? (newValue / actualNewTotalValue) * 100 : 0
      }
    }

    return {
      suggestions,
      macroData,
      totalAfterEvent: newTotalValue,
      isDeposit: isAddingMoney,
      debugSteps,
    }
  },
}

export default MacroOnlyRebalanceService
