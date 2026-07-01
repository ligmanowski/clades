// src/services/RebalanceService.ts
import AxiosInstance from './AxiosInstance'
import UserService from '@/services/UserService'
import { apiUrls } from '@/config/apiBase'
import type { RebalanceSuggestion } from './AllocationService'

const urls = apiUrls('portfolio')
const ROOT = urls.serviceRoot // .../api/v1/portfolio

const GUID_RE = /^[0-9a-fA-F-]{36}$/
const ensureGuid = (id: string, label: string) => {
  if (!id || !GUID_RE.test(id)) throw new Error(`${label} is missing or not a GUID`)
}

// Keep only one in-flight call; cancel the previous if user clicks again
let inflight: AbortController | null = null

export const RebalanceService = {
  /**
   * GET .../portfolio/rebalance?OwnerId=&PortfolioId=&AllocationValue=&ShouldSaveCosts=&UsdBrlRate=
   * - allocationValue: number (sent culture-safe "en-US" to avoid decimal binder issues)
   * - usdBrlRate: pass if available (> 0); omit otherwise
   * - cancels any previous in-flight request to avoid duplicates/pending hangs
   */
  async getRebalanceSuggestion(params: {
    portfolioId: string
    allocationValue: number
    shouldSaveCosts?: boolean
    usdBrlRate?: number | null
  }): Promise<RebalanceSuggestion[]> {
    const { portfolioId, allocationValue, shouldSaveCosts = true, usdBrlRate } = params

    ensureGuid(portfolioId, 'PortfolioId')
    const ownerId = UserService.ownerId
    ensureGuid(ownerId, 'OwnerId')

    // Culture-safe number for querystring (e.g., "1234.56")
    const allocStr = Number(allocationValue || 0).toLocaleString('en-US', {
      useGrouping: false,
      maximumFractionDigits: 6,
    })

    const query: Record<string, any> = {
      OwnerId: ownerId,
      PortfolioId: portfolioId,
      AllocationValue: allocStr,
      ShouldSaveCosts: !!shouldSaveCosts,
    }
    if (typeof usdBrlRate === 'number' && isFinite(usdBrlRate) && usdBrlRate > 0) {
      // also culture-safe
      query.UsdBrlRate = Number(usdBrlRate).toLocaleString('en-US', {
        useGrouping: false,
        maximumFractionDigits: 6,
      })
    }

    // Abort previous request if still running
    if (inflight) inflight.abort()
    inflight = new AbortController()

    try {
      const res = await AxiosInstance.get<RebalanceSuggestion[]>(`${ROOT}/rebalance`, {
        params: query,
        signal: inflight.signal,
        timeout: 20000, // defend against slow upstream / 504 paths
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'en-US,en;q=0.9',
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
        },
        // keep axios default validateStatus; server returns 4xx/5xx and we'll surface it in catch
      })

      return Array.isArray(res.data) ? res.data : []
    } catch (err: any) {
      // Surface a clean message for the caller/toast while preserving backend detail if present
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
        // Re-throw so caller can choose to ignore cancels
        throw err
      }

      const detail =
        err?.response?.data?.detail ??
        err?.response?.data?.message ??
        err?.message ??
        'Rebalance failed'

      const e = new Error(String(detail))
      ;(e as any).status = err?.response?.status
      throw e
    } finally {
      inflight = null
    }
  },
}
