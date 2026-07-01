// src/services/BenchmarkService.ts
// Service to fetch benchmark returns (CDI, IBOV) for portfolio comparison
import AxiosInstance from './AxiosInstance'
import { apiUrls } from '@/config/apiBase'

const urls = apiUrls('backtest')

export interface BenchmarkReturnsResponse {
  /** Cumulative CDI return for the period as percentage (e.g., 12.5 means 12.5%) */
  cdiReturnPct: number | null
  /** Cumulative IBOV return for the period as percentage (e.g., 15.0 means 15.0%) */
  ibovReturnPct: number | null
  /** First date with CDI data in the period */
  cdiFirstDate: string | null
  /** Last date with CDI data in the period */
  cdiLastDate: string | null
  /** First date with IBOV data in the period */
  ibovFirstDate: string | null
  /** Last date with IBOV data in the period */
  ibovLastDate: string | null
  /** Number of trading days with CDI data */
  cdiDaysCount: number
  /** Number of trading days with IBOV data */
  ibovDaysCount: number
}

// In-memory cache with TTL
interface CacheEntry {
  data: BenchmarkReturnsResponse
  timestamp: number
}

const cache = new Map<string, CacheEntry>()
const CACHE_TTL_MS = 60 * 60 * 1000 // 1 hour - benchmark data doesn't change frequently

function formatDate(date: Date): string {
  // Format as yyyy-MM-dd for the API
  return date.toISOString().slice(0, 10)
}

function getCacheKey(fromDate: Date, toDate: Date): string {
  return `${formatDate(fromDate)}_${formatDate(toDate)}`
}

export const BenchmarkService = {
  /**
   * Get cumulative benchmark returns (CDI and IBOV) for a given investment period.
   *
   * @param fromDate - Start date of the investment period (e.g., first purchase date)
   * @param toDate - End date of the investment period (typically today)
   * @returns BenchmarkReturnsResponse with CDI and IBOV percentage returns
   */
  async getBenchmarkReturns(fromDate: Date, toDate: Date): Promise<BenchmarkReturnsResponse | null> {
    const cacheKey = getCacheKey(fromDate, toDate)

    // Check cache
    const cached = cache.get(cacheKey)
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      console.log('[BenchmarkService] Returning cached benchmark returns')
      return cached.data
    }

    try {
      // The endpoint is at /backtest/api/v1/backtest/index/benchmark-returns
      const res = await AxiosInstance.get<BenchmarkReturnsResponse>(
        `${urls.serviceRoot}/index/benchmark-returns`,
        {
          params: {
            FromDate: formatDate(fromDate),
            ToDate: formatDate(toDate)
          },
          timeout: 30000, // benchmark calculation can take time
          headers: { Accept: 'application/json' }
        }
      )

      if (res.data) {
        cache.set(cacheKey, { data: res.data, timestamp: Date.now() })
        console.log('[BenchmarkService] Fetched benchmark returns:', res.data)
        return res.data
      }

      return null
    } catch (error: any) {
      console.warn('[BenchmarkService] Failed to fetch benchmark returns:', error?.message)
      return null
    }
  },

  /**
   * Clear the benchmark cache
   */
  clearCache(): void {
    cache.clear()
  }
}
