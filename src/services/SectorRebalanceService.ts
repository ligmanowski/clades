// src/services/SectorRebalanceService.ts
/**
 * Sector-Based Rebalance Service
 *
 * This service implements rebalancing using sector allocation targets.
 * The flow is: Macro Allocation → Sector Targets → Even distribution within sector
 *
 * Example:
 * - Macro says: 20% to Brazilian Stocks
 * - Sector allocation says: 40% Technology, 30% Financials, 30% Health
 * - Of the BR stocks allocation:
 *   - Technology sector gets 40% → distributed evenly among tech stocks
 *   - Financials sector gets 30% → distributed evenly among financial stocks
 *   - Health sector gets 30% → distributed evenly among health stocks
 *
 * If an asset's sector is not defined in sector allocation, it falls into "Other".
 */

import type { AssetLedgerResponse } from './PortfolioService'
import type { FixedIncomeAsset } from './FixedIncomeService'
import type { SectorAllocation, SectorComposition } from './SectorAllocationService'
import type { AssetTargetRatio } from './AssetRatioService'
import { AmericanStockService } from './AmericanStockService'
import { QuoteService } from './QuoteService'
import { buildCryptoSuggestions, waterFillByNeed } from './MacroOnlyRebalanceService'

/* ===== Types ===== */
export interface MacroAllocationInput {
  brazil: number
  fii: number
  fixed: number
  american: number
  reit: number
  crypto?: number
}

export interface AssetTypeData {
  name: string
  type: 'br-stocks' | 'fii' | 'fixed-income' | 'us-stocks' | 'reit' | 'crypto'
  total: number
  target: number
  currency: 'BRL' | 'USD'
  rows: any[]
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
  sector?: string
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
 * Maps frontend asset type codes to backend SectorAllocation.assetType values
 */
const mapAssetTypeToBackend = (type: string): string => {
  switch (type) {
    case 'br-stocks':
      return 'HomeStocks'
    case 'us-stocks':
      return 'InternationalStocks'
    case 'fii':
      return 'FII'
    case 'reit':
      return 'REIT'
    case 'fixed-income':
      return 'FixedIncome'
    default:
      return type
  }
}

/* ===== ETF Sector Distribution Helper ===== */

interface EtfSectorInfo {
  ticker: string
  totalValue: number
  currentPrice: number
  quantity: number
  /** Map of sector -> weight (0-1) from ETF composition */
  sectorWeights: Map<string, number>
}

/**
 * Extracts ETF sector weights from sector compositions.
 * Returns a map of ticker -> sector weights for all ETFs in the given asset type.
 */
function getEtfSectorWeights(
  sectorCompositions: SectorComposition[],
  assetType: string
): Map<string, Map<string, number>> {
  const etfWeights = new Map<string, Map<string, number>>()

  // Filter compositions for this asset type
  const typeCompositions = sectorCompositions.filter(c => c.assetType === assetType)

  // Build ETF weights from ETF contributions in each sector
  for (const comp of typeCompositions) {
    for (const asset of comp.assets) {
      if (asset.isEtf && asset.etfSectorWeight != null) {
        const ticker = asset.identifier.toUpperCase()
        if (!etfWeights.has(ticker)) {
          etfWeights.set(ticker, new Map())
        }
        // etfSectorWeight is already a decimal (0-1)
        etfWeights.get(ticker)!.set(comp.sector, asset.etfSectorWeight)
      }
    }
  }

  return etfWeights
}

/**
 * Calculates optimal ETF distribution based on sector targets.
 *
 * The algorithm calculates an "efficiency score" for each ETF:
 * - For each dollar invested in an ETF, how much goes to targeted sectors?
 * - Weight this by the target percentages (higher target = more important)
 *
 * Example: If Energy target is 7% and Tech target is 1%:
 * - SCHD (20% Energy, 8% Tech): contributes 0.20*7 + 0.08*1 = 1.48 per dollar
 * - IVVB11 (3% Energy, 34% Tech): contributes 0.03*7 + 0.34*1 = 0.55 per dollar
 * - SCHD is ~2.7x more efficient for these targets
 *
 * We then normalize by total allocation to targeted sectors to penalize
 * ETFs that have lots of "wasted" allocation to untargeted sectors.
 */
function calculateEtfDistribution(
  etfs: EtfSectorInfo[],
  sectorTargets: Map<string, number>,
  totalToAllocate: number,
  isAddingMoney: boolean
): Map<string, number> {
  const distribution = new Map<string, number>()

  if (etfs.length === 0 || totalToAllocate <= 0) {
    return distribution
  }

  // Normalize sector targets to sum to 100 for fair comparison
  const sectorTargetEntries = Array.from(sectorTargets.entries())
  const totalTargetPct = sectorTargetEntries.reduce((sum, [, pct]) => sum + pct, 0)

  // If no targets defined with actual percentages, fall back to even distribution
  if (totalTargetPct <= 0) {
    const perEtf = totalToAllocate / etfs.length
    for (const etf of etfs) {
      distribution.set(etf.ticker, perEtf)
    }
    return distribution
  }

  // Calculate efficiency score for each ETF
  const scores: { ticker: string; score: number; etf: EtfSectorInfo }[] = []

  for (const etf of etfs) {
    // Calculate weighted contribution to target sectors
    // Each sector's contribution is: (ETF weight in sector) * (normalized target weight)
    let weightedContribution = 0
    let totalEtfWeightInTargets = 0

    for (let i = 0; i < sectorTargetEntries.length; i++) {
      const [sector, targetPct] = sectorTargetEntries[i]
      const etfWeight = etf.sectorWeights.get(sector) || 0

      // Normalize target percentage relative to total targets
      const normalizedTarget = targetPct / totalTargetPct

      if (isAddingMoney) {
        // BUY: Score by how well ETF serves high-target sectors
        // Higher ETF weight in high-target sector = better score
        weightedContribution += etfWeight * normalizedTarget
      } else {
        // SELL: Score by how well ETF serves low-target sectors
        // We want to sell ETFs that have exposure to sectors we want less of
        const inverseTarget = (totalTargetPct - targetPct) / totalTargetPct
        weightedContribution += etfWeight * inverseTarget
      }

      totalEtfWeightInTargets += etfWeight
    }

    // Calculate "efficiency" - what fraction of ETF goes to targeted sectors
    // An ETF with 50% in targeted sectors is less efficient than one with 80%
    const efficiency = totalEtfWeightInTargets > 0 ? totalEtfWeightInTargets : 0.01

    // Final score = weighted contribution * efficiency bonus
    // This rewards ETFs that both:
    // 1. Have high weights in high-target sectors (weightedContribution)
    // 2. Don't waste allocation on untargeted sectors (efficiency)
    const score = weightedContribution * (1 + efficiency)

    scores.push({ ticker: etf.ticker, score: Math.max(0.001, score), etf })
  }

  // Distribute proportionally based on scores
  const totalScore = scores.reduce((sum, s) => sum + s.score, 0)

  if (totalScore <= 0) {
    // Fallback: distribute evenly
    const perEtf = totalToAllocate / etfs.length
    for (const etf of etfs) {
      distribution.set(etf.ticker, perEtf)
    }
    return distribution
  }

  for (const { ticker, score } of scores) {
    const proportion = score / totalScore
    distribution.set(ticker, totalToAllocate * proportion)
  }

  return distribution
}

/* ===== Service ===== */
export const SectorRebalanceService = {
  /**
   * Calculate rebalance suggestions using Sector Allocation mode.
   * Distributes money based on sector targets, then evenly within each sector.
   *
   * When user has no holdings for an asset type but has defined target ratios,
   * we use the asset target ratios to find which tickers to suggest, lookup their
   * sectors from the Asset catalog, and fetch current prices.
   *
   * ETF Support: When ETFs are present, the algorithm considers their sector composition
   * to determine optimal allocation. ETFs that better match target sector weights receive
   * proportionally more allocation.
   */
  async calculate(params: {
    assetTypes: AssetTypeData[]
    idealAlloc: MacroAllocationInput
    currentTotalValue: number
    inputAmountBRL: number
    usdBrlRate: number
    sectorAllocations: SectorAllocation[]
    assetTargetRatios?: AssetTargetRatio[]
    sectorCompositions?: SectorComposition[]
  }): Promise<RebalanceResult> {
    const { assetTypes, currentTotalValue, inputAmountBRL, usdBrlRate, sectorAllocations, assetTargetRatios = [], sectorCompositions = [] } = params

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
      details: assetTypes.map(a => `${a.name}: total=${a.total.toFixed(2)}, target=${a.target}%, rows=${a.rows.length}`).join(' | ')
    })

    debugSteps.push({
      step: 3,
      description: 'Sector Allocations',
      details: sectorAllocations.length > 0
        ? sectorAllocations.map(sa => {
            // Normalize to percentage for display (handle decimal 0.04 vs percentage 4)
            const pct = sa.targetPercentage > 1 ? sa.targetPercentage : sa.targetPercentage * 100
            return `${sa.assetType}/${sa.sector}: ${pct}%`
          }).join(' | ')
        : 'NONE DEFINED'
    })

    // Build sector allocation lookup by asset type
    const sectorsByType = new Map<string, SectorAllocation[]>()
    for (const sa of sectorAllocations) {
      const existing = sectorsByType.get(sa.assetType) || []
      existing.push(sa)
      sectorsByType.set(sa.assetType, existing)
    }

    // Step 1: Calculate how much each asset type needs based on macro targets
    const assetTypeNeeds = assetTypes.map((asset) => {
      const currentPct = currentTotalValue > 0 ? (asset.total / currentTotalValue) * 100 : 0
      const referenceTotal = isAddingMoney ? newTotalValue : currentTotalValue
      const targetValue = (referenceTotal * asset.target) / 100
      const needToReachTarget = targetValue - asset.total
      return { ...asset, currentPct, targetValue, needToReachTarget }
    })

    debugSteps.push({
      step: 4,
      description: 'Asset Type Needs (before sort)',
      details: assetTypeNeeds.map(a => `${a.name}: curr=${a.currentPct.toFixed(1)}%, target=${a.target}%, need=${a.needToReachTarget.toFixed(2)}`).join(' | ')
    })

    // Sort by need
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
          }
        }
      }

      // Phase 2: If there's remaining money, distribute to ALL types by target
      if (remainingToAllocate > 0.01) {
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
      // SELL: Prioritize overweight → at-target → underweight (same logic as AssetAllocation mode)
      // Phase 1: Sell from overweight types (needToReachTarget < 0)
      // Phase 2: Sell from at-target types (needToReachTarget ~= 0)
      // Phase 3: Sell from underweight types (needToReachTarget > 0)

      const overweightTypes = assetTypeNeeds.filter(asset => asset.needToReachTarget < -0.01 && asset.total > 0)
      const atTargetTypes = assetTypeNeeds.filter(asset => Math.abs(asset.needToReachTarget) <= 0.01 && asset.total > 0)
      const underweightTypes = assetTypeNeeds.filter(asset => asset.needToReachTarget > 0.01 && asset.total > 0)

      const totalOverweight = overweightTypes.reduce((sum, asset) => sum + Math.abs(asset.needToReachTarget), 0)
      let remainingToSell = absoluteAmount

      debugSteps.push({
        step: 4.5,
        description: 'SELL Phase Classification',
        details: `Overweight: ${overweightTypes.map(a => a.name).join(', ') || 'none'} | At-target: ${atTargetTypes.map(a => a.name).join(', ') || 'none'} | Underweight: ${underweightTypes.map(a => a.name).join(', ') || 'none'}`
      })

      // Phase 1: Sell from overweight types proportionally to their excess
      if (overweightTypes.length > 0 && totalOverweight > 0 && remainingToSell > 0.01) {
        for (const asset of overweightTypes) {
          if (remainingToSell <= 0.01) break

          const proportion = Math.abs(asset.needToReachTarget) / totalOverweight
          const proportionalAmount = absoluteAmount * proportion
          const maxFromExcess = Math.abs(asset.needToReachTarget)
          const maxSellable = Math.min(asset.total, Math.max(maxFromExcess, proportionalAmount))
          const toSell = Math.min(proportionalAmount, remainingToSell, maxSellable)

          if (toSell > 0.01) {
            allocations.push({ asset, allocated: toSell })
            remainingToSell -= toSell
          }
        }
      }

      // Phase 2: If we still need more, sell from at-target types proportionally to their value
      if (remainingToSell > 0.01 && atTargetTypes.length > 0) {
        const totalAtTargetValue = atTargetTypes.reduce((sum, asset) => sum + asset.total, 0)

        if (totalAtTargetValue > 0) {
          for (const asset of atTargetTypes) {
            if (remainingToSell <= 0.01) break

            const existingAlloc = allocations.find(a => a.asset.name === asset.name)
            const alreadySelling = existingAlloc?.allocated || 0
            const availableToSell = asset.total - alreadySelling

            if (availableToSell <= 0.01) continue

            const proportion = asset.total / totalAtTargetValue
            const proportionalAmount = remainingToSell * proportion
            const toSell = Math.min(proportionalAmount, availableToSell)

            if (toSell > 0.01) {
              if (existingAlloc) {
                existingAlloc.allocated += toSell
              } else {
                allocations.push({ asset, allocated: toSell })
              }
              remainingToSell -= toSell
            }
          }
        }
      }

      // Phase 3: If we still need more, sell from underweight types proportionally to their value
      if (remainingToSell > 0.01 && underweightTypes.length > 0) {
        const totalUnderweightValue = underweightTypes.reduce((sum, asset) => sum + asset.total, 0)

        if (totalUnderweightValue > 0) {
          for (const asset of underweightTypes) {
            if (remainingToSell <= 0.01) break

            const existingAlloc = allocations.find(a => a.asset.name === asset.name)
            const alreadySelling = existingAlloc?.allocated || 0
            const availableToSell = asset.total - alreadySelling

            if (availableToSell <= 0.01) continue

            const proportion = asset.total / totalUnderweightValue
            const proportionalAmount = remainingToSell * proportion
            const toSell = Math.min(proportionalAmount, availableToSell)

            if (toSell > 0.01) {
              if (existingAlloc) {
                existingAlloc.allocated += toSell
              } else {
                allocations.push({ asset, allocated: toSell })
              }
              remainingToSell -= toSell
            }
          }
        }
      }
    }

    // Merge any duplicate allocations for the same asset type
    const mergedAllocations: typeof allocations = []
    for (const alloc of allocations) {
      const existing = mergedAllocations.find(a => a.asset.name === alloc.asset.name)
      if (existing) {
        existing.allocated += alloc.allocated
      } else {
        mergedAllocations.push({ ...alloc })
      }
    }
    allocations.length = 0
    allocations.push(...mergedAllocations)

    debugSteps.push({
      step: 5,
      description: 'Macro Allocations Result',
      details: allocations.length > 0
        ? allocations.map(a => `${a.asset.name}: ${a.allocated.toFixed(2)} BRL`).join(' | ')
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

    // Step 4: Generate asset-level suggestions with SECTOR-BASED distribution
    // Process stocks/FIIs/REITs first (they round to whole shares),
    // then Fixed Income (absorbs exact amounts + stock rounding leftovers).
    let stockRoundingLeftover = 0
    const fiAllocations: { asset: (typeof allocations)[0]['asset']; allocated: number }[] = []

    for (const { asset, allocated } of allocations) {
      if (allocated < 0.01) continue

      const assetTypeConfig = assetTypes.find((at) => at.name === asset.name)
      if (!assetTypeConfig) {
        debugSteps.push({
          step: 6,
          description: `Asset Distribution: ${asset.name}`,
          details: `SKIPPED - assetTypeConfig not found`
        })
        continue
      }

      // Get sector allocations for this asset type
      const backendAssetType = mapAssetTypeToBackend(assetTypeConfig.type)
      const typeSectorAllocations = sectorsByType.get(backendAssetType) || []

      // Defer Fixed Income to process after stocks (to absorb rounding leftovers)
      if (assetTypeConfig.type === 'fixed-income') {
        fiAllocations.push({ asset, allocated })
        continue
      }

      // Crypto has no sectors: even split among holdings with FRACTIONAL quantities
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

      // For stocks/FIIs/REITs: distribute by SECTOR then evenly within sector
      const stockRows = (assetTypeConfig.rows as AssetLedgerResponse[]).filter((r: any) => {
        const qty = num(r.quantity)
        const price = num(r.currentPrice)
        return qty > 0 && price > 0
      })

      // Check for ETFs - get ETF sector weights from compositions
      const etfSectorWeightsMap = getEtfSectorWeights(sectorCompositions, backendAssetType)
      const etfTickers = new Set(etfSectorWeightsMap.keys())

      // Separate ETFs from regular stocks
      const etfRows: AssetLedgerResponse[] = []
      const regularStockRows: AssetLedgerResponse[] = []

      for (const row of stockRows) {
        const ticker = ((row as any).assetTicker || (row as any).assetName || '').toUpperCase()
        if (etfTickers.has(ticker)) {
          etfRows.push(row)
        } else {
          regularStockRows.push(row)
        }
      }

      const hasEtfs = etfRows.length > 0
      const hasRegularStocks = regularStockRows.length > 0

      debugSteps.push({
        step: 6,
        description: `Asset Distribution: ${asset.name}`,
        details: `Stock path - ${stockRows.length} total (${etfRows.length} ETFs, ${regularStockRows.length} regular), allocated=${allocated.toFixed(2)}, sectorAllocations=${typeSectorAllocations.length}`
      })

      // ===== ETF-AWARE DISTRIBUTION =====
      // If we have ETFs, distribute based on how well each ETF's sector composition matches targets
      if (hasEtfs && typeSectorAllocations.length > 0) {
        // Build sector target map (normalized percentages)
        const sectorTargets = new Map<string, number>()
        let totalTargetPct = 0

        for (const sa of typeSectorAllocations) {
          const pct = sa.targetPercentage > 1 ? sa.targetPercentage : sa.targetPercentage * 100
          sectorTargets.set(sa.sector, pct)
          totalTargetPct += pct
        }

        // Build ETF info array
        const etfInfos: EtfSectorInfo[] = []
        for (const row of etfRows) {
          const r = row as any
          const ticker = (r.assetTicker || r.assetName || '').toUpperCase()
          const sectorWeights = etfSectorWeightsMap.get(ticker)
          if (!sectorWeights) continue

          etfInfos.push({
            ticker,
            totalValue: stockRowCurrentValue(row),
            currentPrice: num(r.currentPrice),
            quantity: num(r.quantity),
            sectorWeights
          })
        }

        debugSteps.push({
          step: 6.1,
          description: `ETF Sector Analysis: ${asset.name}`,
          details: etfInfos.map(e => {
            const weights = Array.from(e.sectorWeights.entries())
              .map(([s, w]) => `${s}:${(w * 100).toFixed(1)}%`)
              .join(', ')
            return `${e.ticker}=[${weights}]`
          }).join(' | ')
        })

        // Calculate how much to allocate to ETFs vs regular stocks
        // If only ETFs, give them all; if mixed, split based on asset count ratio
        let etfAllocation = allocated
        let regularAllocation = 0

        if (hasRegularStocks) {
          // Split allocation: ETFs get proportional share based on their current value
          const etfTotalValue = etfRows.reduce((sum, r) => sum + stockRowCurrentValue(r), 0)
          const regularTotalValue = regularStockRows.reduce((sum, r) => sum + stockRowCurrentValue(r), 0)
          const totalValue = etfTotalValue + regularTotalValue

          if (totalValue > 0) {
            etfAllocation = allocated * (etfTotalValue / totalValue)
            regularAllocation = allocated * (regularTotalValue / totalValue)
          } else {
            // No current value, split evenly
            etfAllocation = allocated / 2
            regularAllocation = allocated / 2
          }
        }

        // Calculate ETF distribution based on sector targets
        const etfDistribution = calculateEtfDistribution(etfInfos, sectorTargets, etfAllocation, isAddingMoney)

        debugSteps.push({
          step: 6.2,
          description: `ETF Distribution: ${asset.name}`,
          details: Array.from(etfDistribution.entries()).map(([t, a]) => `${t}=${a.toFixed(2)}`).join(' | ')
        })

        // Generate ETF suggestions
        for (const etfInfo of etfInfos) {
          const allocationForThisEtf = etfDistribution.get(etfInfo.ticker) || 0
          if (allocationForThisEtf < 0.01) continue

          const priceBRL = assetTypeConfig.currency === 'USD' ? etfInfo.currentPrice * usdBrlRate : etfInfo.currentPrice

          if (priceBRL <= 0) continue

          let sharesToTrade = 0
          let actualAmount = 0

          if (isAddingMoney) {
            sharesToTrade = Math.floor(allocationForThisEtf / priceBRL)
            actualAmount = sharesToTrade * priceBRL
          } else {
            const maxSellableShares = etfInfo.quantity
            const desiredShares = Math.floor(allocationForThisEtf / priceBRL)
            sharesToTrade = Math.min(desiredShares, maxSellableShares)
            actualAmount = sharesToTrade * priceBRL
          }

          if (sharesToTrade <= 0) continue

          const valueChange = isAddingMoney ? actualAmount : -actualAmount
          const newValue = Math.max(0, etfInfo.totalValue + valueChange)

          // Determine primary sector for ETF (highest weight)
          let primarySector = 'ETF'
          let maxWeight = 0
          const etfSectorEntries2 = Array.from(etfInfo.sectorWeights.entries())
          for (let i = 0; i < etfSectorEntries2.length; i++) {
            const [sector, weight] = etfSectorEntries2[i]
            if (weight > maxWeight) {
              maxWeight = weight
              primarySector = sector
            }
          }

          suggestions.push({
            assetType: asset.name,
            assetTypeCode: assetTypeConfig.type,
            assetName: etfInfo.ticker,
            ticker: etfInfo.ticker,
            action: isAddingMoney ? 'BUY' : 'SELL',
            amountBRL: actualAmount,
            shares: sharesToTrade,
            currentPrice: etfInfo.currentPrice,
            currency: assetTypeConfig.currency,
            usdBrlRate: usdBrlRate,
            currentAllocation: currentTotalValue > 0 ? (etfInfo.totalValue / currentTotalValue) * 100 : 0,
            newAllocation: newTotalValue > 0 ? (newValue / newTotalValue) * 100 : 0,
            sector: `ETF (${primarySector})`,
          })
        }

        // If no regular stocks, we're done with this asset type
        if (!hasRegularStocks) {
          continue
        }

        // Continue with regular stocks using remaining allocation
        // Update allocated amount for regular stocks
        const stockRowsForRegular = regularStockRows
        const allocatedForRegular = regularAllocation

        // Process regular stocks with the remaining allocation
        if (allocatedForRegular > 0.01 && stockRowsForRegular.length > 0) {
          // Group regular stocks by sector
          const regularAssetsBySector = new Map<string, any[]>()
          for (const row of stockRowsForRegular) {
            const r = row as any
            const sector = r.sector || r.gicsSector || 'Other'
            const existing = regularAssetsBySector.get(sector) || []
            existing.push(row)
            regularAssetsBySector.set(sector, existing)
          }

          // Distribute among regular stocks using sector allocation
          const regularSectorAmounts = new Map<string, number>()
          let regularTotalPct = 0

          for (const sa of typeSectorAllocations) {
            if (regularAssetsBySector.has(sa.sector) && regularAssetsBySector.get(sa.sector)!.length > 0) {
              const pct = sa.targetPercentage > 1 ? sa.targetPercentage : sa.targetPercentage * 100
              regularSectorAmounts.set(sa.sector, pct)
              regularTotalPct += pct
            }
          }

          // Normalize and apply allocation
          if (regularTotalPct > 0) {
            const regularSectorAmountEntries = Array.from(regularSectorAmounts.entries())
            for (let i = 0; i < regularSectorAmountEntries.length; i++) {
              const [sector, pct] = regularSectorAmountEntries[i]
              regularSectorAmounts.set(sector, allocatedForRegular * (pct / regularTotalPct))
            }
          } else {
            // Even distribution if no matching sectors
            const sectors = Array.from(regularAssetsBySector.keys())
            const perSector = allocatedForRegular / sectors.length
            for (const sector of sectors) {
              regularSectorAmounts.set(sector, perSector)
            }
          }

          // Generate suggestions for regular stocks
          const regularAssetsBySectorEntries = Array.from(regularAssetsBySector.entries())
          for (let sectorIdx = 0; sectorIdx < regularAssetsBySectorEntries.length; sectorIdx++) {
            const [sector, sectorAssets] = regularAssetsBySectorEntries[sectorIdx]
            const sectorAllocation = regularSectorAmounts.get(sector) || 0
            if (sectorAllocation < 0.01 || sectorAssets.length === 0) continue

            const perAssetAmount = sectorAllocation / sectorAssets.length

            for (const row of sectorAssets) {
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
                sector: sector,
              })
            }
          }
        }

        continue // Skip the legacy distribution code below
      }

      // ===== LEGACY DISTRIBUTION (no ETFs or no sector allocations) =====

      // If user has NO holdings in this asset type, use assetTargetRatios to find tickers
      if (stockRows.length === 0) {
        // Since assetType is not stored in AssetTargetRatio DB table, we need to lookup each ticker
        // from the Asset catalog to determine its type (BR vs US stock, FII, REIT)
        const tickersForType: AssetTargetRatio[] = []

        debugSteps.push({
          step: 7,
          description: `No holdings: ${asset.name}`,
          details: `Looking up ${assetTargetRatios.length} tickers from AssetTargetRatios to find ${assetTypeConfig.type}`
        })

        // Lookup each ticker from asset catalog to determine its type
        for (const ratio of assetTargetRatios) {
          try {
            const assetInfo = await AmericanStockService.lookup(ratio.assetName)
            if (!assetInfo) continue

            const assetType = (assetInfo.type || '').toLowerCase()
            const exchange = (assetInfo.exchange || '').toUpperCase()

            // Match based on type and exchange/country
            let matches = false
            if (assetTypeConfig.type === 'br-stocks') {
              // Brazilian stocks: type=stock and exchange is BR/B3/BVMF/Brazil
              matches = assetType === 'stock' && ['BR', 'B3', 'BVMF', 'BRAZIL', 'BOVESPA'].includes(exchange)
            } else if (assetTypeConfig.type === 'us-stocks') {
              // US stocks: type=stock and exchange is US/NASDAQ/NYSE/etc
              matches = assetType === 'stock' && ['US', 'USA', 'NASDAQ', 'NYSE', 'AMEX', 'ARCA'].includes(exchange)
            } else if (assetTypeConfig.type === 'fii') {
              matches = assetType === 'fii'
            } else if (assetTypeConfig.type === 'reit') {
              matches = assetType === 'reit'
            }

            if (matches) {
              tickersForType.push(ratio)
            }

            debugSteps.push({
              step: 7.1,
              description: `Lookup: ${ratio.assetName}`,
              details: `type=${assetType}, exchange=${exchange}, matches=${matches}`
            })
          } catch (e) {
            console.warn(`[SectorRebalance] Failed to lookup type for ${ratio.assetName}:`, e)
          }
        }

        debugSteps.push({
          step: 7.2,
          description: `Filtered tickers: ${asset.name}`,
          details: `Found ${tickersForType.length} matching tickers: ${tickersForType.map(t => t.assetName).join(', ') || 'none'}`
        })

        if (tickersForType.length === 0) {
          // No target ratios defined either - show placeholder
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
            sector: 'Manual Selection Required',
          })
          continue
        }

        // Lookup sector and price for each ticker
        const tickerInfos: Array<{
          ticker: string
          sector: string
          price: number
          rating: number
        }> = []

        for (const ratio of tickersForType) {
          try {
            // Lookup asset info (including sector)
            const assetInfo = await AmericanStockService.lookup(ratio.assetName)
            const sector = assetInfo?.sector || 'Other'

            // Fetch current price
            const price = await QuoteService.getPrice(ratio.assetName, assetTypeConfig.type)

            tickerInfos.push({
              ticker: ratio.assetName,
              sector,
              price: price > 0 ? price : 0,
              rating: ratio.rating || 0,
            })

            debugSteps.push({
              step: 7.5,
              description: `Ticker lookup: ${ratio.assetName}`,
              details: `sector=${sector}, price=${price.toFixed(2)}`
            })
          } catch (e) {
            console.warn(`[SectorRebalance] Failed to lookup ${ratio.assetName}:`, e)
            // Still include with unknown sector
            tickerInfos.push({
              ticker: ratio.assetName,
              sector: 'Other',
              price: 0,
              rating: ratio.rating || 0,
            })
          }
        }

        // Check if any of these tickers are ETFs with sector weight data
        const etfSectorWeightsMap = getEtfSectorWeights(sectorCompositions, backendAssetType)
        const etfTickers: typeof tickerInfos = []
        const regularTickers: typeof tickerInfos = []

        for (const info of tickerInfos) {
          if (etfSectorWeightsMap.has(info.ticker.toUpperCase())) {
            etfTickers.push(info)
          } else {
            regularTickers.push(info)
          }
        }

        debugSteps.push({
          step: 7.6,
          description: `No holdings ETF check: ${asset.name}`,
          details: `ETFs: ${etfTickers.map(t => t.ticker).join(', ') || 'none'} | Regular: ${regularTickers.map(t => t.ticker).join(', ') || 'none'}`
        })

        // If we have ETFs and sector allocations, use ETF-aware distribution
        if (etfTickers.length > 0 && typeSectorAllocations.length > 0) {
          // Build sector target map
          const sectorTargets = new Map<string, number>()
          for (const sa of typeSectorAllocations) {
            const pct = sa.targetPercentage > 1 ? sa.targetPercentage : sa.targetPercentage * 100
            if (pct > 0) {
              sectorTargets.set(sa.sector, pct)
            }
          }

          // Build ETF info for distribution
          const etfInfosForDist: EtfSectorInfo[] = []
          for (const info of etfTickers) {
            const sectorWeights = etfSectorWeightsMap.get(info.ticker.toUpperCase())
            if (!sectorWeights) continue

            etfInfosForDist.push({
              ticker: info.ticker,
              totalValue: 0, // No current holdings
              currentPrice: info.price,
              quantity: 0,
              sectorWeights
            })
          }

          debugSteps.push({
            step: 7.7,
            description: `No holdings ETF weights: ${asset.name}`,
            details: etfInfosForDist.map(e => {
              const weights = Array.from(e.sectorWeights.entries())
                .filter(([, w]) => w > 0.01) // Only show significant weights
                .map(([s, w]) => `${s}:${(w * 100).toFixed(1)}%`)
                .join(', ')
              return `${e.ticker}=[${weights}]`
            }).join(' | ')
          })

          // Calculate ETF allocation vs regular allocation
          let etfAllocation = allocated
          let regularAllocation = 0
          if (regularTickers.length > 0) {
            // Split by count since we have no values
            etfAllocation = allocated * (etfTickers.length / tickerInfos.length)
            regularAllocation = allocated * (regularTickers.length / tickerInfos.length)
          }

          // Use ETF-aware distribution
          const etfDistribution = calculateEtfDistribution(etfInfosForDist, sectorTargets, etfAllocation, isAddingMoney)

          debugSteps.push({
            step: 7.8,
            description: `No holdings ETF distribution: ${asset.name}`,
            details: Array.from(etfDistribution.entries()).map(([t, a]) => `${t}=${a.toFixed(2)}`).join(' | ')
          })

          // Generate suggestions for ETFs
          for (const info of etfTickers) {
            const allocationForThis = etfDistribution.get(info.ticker) || 0
            if (allocationForThis < 0.01) continue

            const priceBRL = assetTypeConfig.currency === 'USD' ? info.price * usdBrlRate : info.price

            let sharesToBuy = 0
            let actualAmount = 0

            if (info.price > 0 && priceBRL > 0) {
              sharesToBuy = Math.floor(allocationForThis / priceBRL)
              actualAmount = sharesToBuy * priceBRL
            } else {
              actualAmount = allocationForThis
            }

            if (actualAmount < 0.01 && sharesToBuy === 0) continue

            // Find primary sector for display
            const sectorWeights = etfSectorWeightsMap.get(info.ticker.toUpperCase())
            let primarySector = 'ETF'
            if (sectorWeights) {
              let maxWeight = 0
              const swEntries = Array.from(sectorWeights.entries())
              for (let i = 0; i < swEntries.length; i++) {
                const [sector, weight] = swEntries[i]
                if (weight > maxWeight) {
                  maxWeight = weight
                  primarySector = sector
                }
              }
            }

            suggestions.push({
              assetType: asset.name,
              assetTypeCode: assetTypeConfig.type,
              assetName: info.ticker,
              ticker: info.ticker,
              action: isAddingMoney ? 'BUY' : 'SELL',
              amountBRL: actualAmount,
              shares: sharesToBuy > 0 ? sharesToBuy : null,
              currentPrice: info.price,
              currency: assetTypeConfig.currency,
              usdBrlRate: usdBrlRate,
              currentAllocation: 0,
              newAllocation: newTotalValue > 0 ? (actualAmount / newTotalValue) * 100 : 0,
              sector: `ETF (${primarySector})`,
              rating: info.rating,
            })
          }

          // Handle regular tickers with sector-based distribution
          if (regularTickers.length > 0 && regularAllocation > 0.01) {
            // Group by sector and distribute
            const tickersBySector = new Map<string, typeof regularTickers>()
            for (const info of regularTickers) {
              const existing = tickersBySector.get(info.sector) || []
              existing.push(info)
              tickersBySector.set(info.sector, existing)
            }

            // Calculate sector amounts
            const sectorAmounts = new Map<string, number>()
            let totalSectorPct = 0
            for (const sa of typeSectorAllocations) {
              if (tickersBySector.has(sa.sector)) {
                const pct = sa.targetPercentage > 1 ? sa.targetPercentage : sa.targetPercentage * 100
                sectorAmounts.set(sa.sector, pct)
                totalSectorPct += pct
              }
            }

            // Normalize and apply
            if (totalSectorPct > 0) {
              const saEntries = Array.from(sectorAmounts.entries())
              for (let i = 0; i < saEntries.length; i++) {
                const [sector, pct] = saEntries[i]
                sectorAmounts.set(sector, regularAllocation * (pct / totalSectorPct))
              }
            } else {
              const sectors = Array.from(tickersBySector.keys())
              const perSector = regularAllocation / sectors.length
              for (const sector of sectors) {
                sectorAmounts.set(sector, perSector)
              }
            }

            // Generate suggestions for regular stocks
            for (const [sector, sectorTickers] of Array.from(tickersBySector.entries())) {
              const sectorAllocation = sectorAmounts.get(sector) || 0
              if (sectorAllocation < 0.01 || sectorTickers.length === 0) continue

              const perTickerAmount = sectorAllocation / sectorTickers.length

              for (const info of sectorTickers) {
                const priceBRL = assetTypeConfig.currency === 'USD' ? info.price * usdBrlRate : info.price

                let sharesToBuy = 0
                let actualAmount = 0

                if (info.price > 0 && priceBRL > 0) {
                  sharesToBuy = Math.floor(perTickerAmount / priceBRL)
                  actualAmount = sharesToBuy * priceBRL
                } else {
                  actualAmount = perTickerAmount
                }

                if (actualAmount < 0.01 && sharesToBuy === 0) continue

                suggestions.push({
                  assetType: asset.name,
                  assetTypeCode: assetTypeConfig.type,
                  assetName: info.ticker,
                  ticker: info.ticker,
                  action: isAddingMoney ? 'BUY' : 'SELL',
                  amountBRL: actualAmount,
                  shares: sharesToBuy > 0 ? sharesToBuy : null,
                  currentPrice: info.price,
                  currency: assetTypeConfig.currency,
                  usdBrlRate: usdBrlRate,
                  currentAllocation: 0,
                  newAllocation: newTotalValue > 0 ? (actualAmount / newTotalValue) * 100 : 0,
                  sector: sector,
                  rating: info.rating,
                })
              }
            }
          }

          continue
        }

        // Fallback: No ETFs or no sector allocations - use legacy distribution
        // Group tickers by sector
        const tickersBySector = new Map<string, typeof tickerInfos>()
        for (const info of tickerInfos) {
          const existing = tickersBySector.get(info.sector) || []
          existing.push(info)
          tickersBySector.set(info.sector, existing)
        }

        // Calculate sector amounts based on sector allocation targets
        const sectorAmounts = new Map<string, number>()
        const rawSectorPcts = new Map<string, number>()
        let totalSectorPct = 0

        if (typeSectorAllocations.length > 0) {
          for (const sa of typeSectorAllocations) {
            if (tickersBySector.has(sa.sector)) {
              const pct = sa.targetPercentage > 1 ? sa.targetPercentage : sa.targetPercentage * 100
              rawSectorPcts.set(sa.sector, pct)
              totalSectorPct += pct
            }
          }

          if (totalSectorPct > 0) {
            const rawSectorPctEntries = Array.from(rawSectorPcts.entries())
            for (let i = 0; i < rawSectorPctEntries.length; i++) {
              const [sector, rawPct] = rawSectorPctEntries[i]
              const normalizedPct = (rawPct / totalSectorPct) * 100
              sectorAmounts.set(sector, allocated * (normalizedPct / 100))
            }
          }
        }

        if (sectorAmounts.size === 0 || totalSectorPct < 1) {
          const sectors = Array.from(tickersBySector.keys())
          const perSectorAmount = allocated / sectors.length
          for (const sector of sectors) {
            sectorAmounts.set(sector, perSectorAmount)
          }
        }

        debugSteps.push({
          step: 7.9,
          description: `Legacy sector amounts: ${asset.name}`,
          details: Array.from(sectorAmounts.entries()).map(([s, a]) => `${s}=${a.toFixed(2)}`).join(' | ')
        })

        // Generate suggestions - distribute evenly within each sector
        for (const [sector, sectorTickers] of Array.from(tickersBySector.entries())) {
          const sectorAllocation = sectorAmounts.get(sector) || 0
          if (sectorAllocation < 0.01 || sectorTickers.length === 0) continue

          const perTickerAmount = sectorAllocation / sectorTickers.length

          for (const info of sectorTickers) {
            const priceBRL = assetTypeConfig.currency === 'USD' ? info.price * usdBrlRate : info.price

            let sharesToBuy = 0
            let actualAmount = 0

            if (info.price > 0 && priceBRL > 0) {
              sharesToBuy = Math.floor(perTickerAmount / priceBRL)
              actualAmount = sharesToBuy * priceBRL
            } else {
              actualAmount = perTickerAmount
            }

            if (actualAmount < 0.01 && sharesToBuy === 0) continue

            suggestions.push({
              assetType: asset.name,
              assetTypeCode: assetTypeConfig.type,
              assetName: info.ticker,
              ticker: info.ticker,
              action: isAddingMoney ? 'BUY' : 'SELL',
              amountBRL: actualAmount,
              shares: sharesToBuy > 0 ? sharesToBuy : null,
              currentPrice: info.price,
              currency: assetTypeConfig.currency,
              usdBrlRate: usdBrlRate,
              currentAllocation: 0,
              newAllocation: newTotalValue > 0 ? (actualAmount / newTotalValue) * 100 : 0,
              sector: sector,
              rating: info.rating,
            })
          }
        }
        continue
      }

      // Group assets by sector
      const assetsBySector = new Map<string, any[]>()
      for (const row of stockRows) {
        const r = row as any
        // Get sector from asset data (assuming it's available in the row)
        const sector = r.sector || r.gicsSector || 'Other'
        const existing = assetsBySector.get(sector) || []
        existing.push(row)
        assetsBySector.set(sector, existing)
      }

      // Check if assets actually have sectors assigned (not just "Other")
      const hasRealSectors = Array.from(assetsBySector.keys()).some(s => s !== 'Other')

      // Calculate how much each sector should receive based on sector allocation targets
      // First, collect raw percentages for sectors that have assets
      const sectorAmounts = new Map<string, number>()
      const rawSectorPcts = new Map<string, number>()
      let totalSectorPct = 0

      if (typeSectorAllocations.length > 0 && hasRealSectors) {
        // Use sector allocation targets only when assets have real sectors
        for (const sa of typeSectorAllocations) {
          // Only allocate to sectors that have assets
          if (assetsBySector.has(sa.sector) && assetsBySector.get(sa.sector)!.length > 0) {
            // Handle both percentage (4) and decimal (0.04) formats
            const pct = sa.targetPercentage > 1 ? sa.targetPercentage : sa.targetPercentage * 100
            rawSectorPcts.set(sa.sector, pct)
            totalSectorPct += pct
          }
        }

        // Include "Other" sector with any remaining allocation
        const otherAssets = assetsBySector.get('Other') || []
        if (otherAssets.length > 0 && totalSectorPct < 100) {
          const otherPct = 100 - totalSectorPct
          rawSectorPcts.set('Other', otherPct)
          totalSectorPct += otherPct
        }

        // Normalize percentages so they sum to 100% within this asset type
        // Then apply to the allocated amount
        if (totalSectorPct > 0) {
          const rawSectorPctEntries2 = Array.from(rawSectorPcts.entries())
          for (let i = 0; i < rawSectorPctEntries2.length; i++) {
            const [sector, rawPct] = rawSectorPctEntries2[i]
            const normalizedPct = (rawPct / totalSectorPct) * 100
            sectorAmounts.set(sector, allocated * (normalizedPct / 100))
          }
        }

        // If no sectors matched (all assets in "Other" or unmatched sectors),
        // redistribute ALL money to "Other" or evenly among all actual sectors
        if (sectorAmounts.size === 0 || (sectorAmounts.size === 1 && sectorAmounts.has('Other') && (sectorAmounts.get('Other') || 0) < allocated * 0.99)) {
          // Fall back to even distribution among all sectors with assets
          const sectors = Array.from(assetsBySector.keys())
          const perSectorAmount = allocated / sectors.length
          sectorAmounts.clear()
          for (const sector of sectors) {
            sectorAmounts.set(sector, perSectorAmount)
          }
        }
      } else {
        // No sector allocations defined OR all assets in "Other": distribute evenly among all sectors
        const sectors = Array.from(assetsBySector.keys())
        const perSectorAmount = allocated / sectors.length
        for (const sector of sectors) {
          sectorAmounts.set(sector, perSectorAmount)
        }
      }

      // Now distribute within each sector evenly
      const assetsBySectorEntries = Array.from(assetsBySector.entries())
      for (let sectorIdx = 0; sectorIdx < assetsBySectorEntries.length; sectorIdx++) {
        const [sector, sectorAssets] = assetsBySectorEntries[sectorIdx]
        const sectorAllocation = sectorAmounts.get(sector) || 0
        if (sectorAllocation < 0.01 || sectorAssets.length === 0) continue

        const perAssetAmount = sectorAllocation / sectorAssets.length

        for (const row of sectorAssets) {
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
            sector: sector,
          })
        }
      }

      // Track rounding leftover: allocated amount minus what was actually spent in suggestions
      const suggestionsForThisType = suggestions.filter(s => s.assetType === asset.name)
      const totalActualSpent = suggestionsForThisType.reduce((sum, s) => sum + s.amountBRL, 0)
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

      debugSteps.push({
        step: 6,
        description: `Asset Distribution: ${asset.name}`,
        details: `Fixed Income path - ${fiAssets.length} FI assets found, allocated=${allocated.toFixed(2)}, withLeftover=${totalFiAmount.toFixed(2)}`
      })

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

    // Step 5: Recalculate macro data based on actual traded amounts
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

    debugSteps.push({
      step: 8,
      description: 'Final Suggestions',
      details: suggestions.length > 0
        ? suggestions.map(s => `${s.ticker}: ${s.action} ${s.amountBRL.toFixed(2)}`).join(' | ')
        : 'NO SUGGESTIONS GENERATED'
    })

    return {
      suggestions,
      macroData,
      totalAfterEvent: newTotalValue,
      isDeposit: isAddingMoney,
      debugSteps,
    }
  },
}

export default SectorRebalanceService
