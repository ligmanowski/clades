// src/services/QuoteService.ts
// Service to fetch current stock prices for assets not yet in the portfolio
import AxiosInstance from './AxiosInstance'
import { apiUrls } from '@/config/apiBase'

const urls = apiUrls('portfolio')

// Cache to avoid repeated fetches for the same ticker
const priceCache = new Map<string, { price: number; timestamp: number }>()
const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

export interface QuoteResponse {
  ticker: string
  price: number
}

/**
 * Determine exchange from asset type
 */
function getExchangeForAssetType(assetType: string): string {
  const lower = (assetType || '').toLowerCase()
  if (lower === 'fii' || lower === 'stock' || lower === 'brazilian stock' || lower === 'homestocks') {
    return 'BVMF'
  }
  if (lower === 'reit' || lower === 'american stock' || lower === 'internationalstocks') {
    return 'NASDAQ'
  }
  return 'BVMF' // default
}

export const QuoteService = {
  /**
   * Get current price for a ticker
   * Returns 0 if price cannot be fetched
   */
  async getPrice(ticker: string, assetType: string): Promise<number> {
    if (!ticker) return 0

    const cacheKey = `${ticker.toUpperCase()}`
    const cached = priceCache.get(cacheKey)
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.price
    }

    const exchange = getExchangeForAssetType(assetType)

    try {
      // Call the portfolio service's asset/price endpoint
      const res = await AxiosInstance.get<QuoteResponse>(
        `${urls.serviceRoot}/asset/price`,
        {
          params: { Ticker: ticker.toUpperCase(), Exchange: exchange },
          timeout: 3000, // short timeout to avoid blocking UI
          headers: { Accept: 'application/json' }
        }
      )

      const price = res.data?.price || 0
      if (price > 0) {
        priceCache.set(cacheKey, { price, timestamp: Date.now() })
      }
      return price
    } catch (e) {
      console.warn(`[QuoteService] Failed to fetch price for ${ticker}@${exchange}:`, e)
      return 0
    }
  },

  /**
   * Batch fetch prices for multiple tickers
   * Returns a map of ticker -> price
   */
  async getPrices(assets: Array<{ ticker: string; assetType: string }>): Promise<Map<string, number>> {
    const results = new Map<string, number>()

    // Fetch in parallel with limited concurrency
    const BATCH_SIZE = 5
    for (let i = 0; i < assets.length; i += BATCH_SIZE) {
      const batch = assets.slice(i, i + BATCH_SIZE)
      const prices = await Promise.all(
        batch.map(async a => {
          const price = await this.getPrice(a.ticker, a.assetType)
          return { ticker: a.ticker.toUpperCase(), price }
        })
      )
      prices.forEach(p => results.set(p.ticker, p.price))
    }

    return results
  },

  /**
   * Clear the price cache
   */
  clearCache() {
    priceCache.clear()
  }
}
