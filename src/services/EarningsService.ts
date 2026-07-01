// src/services/EarningsService.ts
import AxiosInstance from './AxiosInstance'
import { apiUrls } from '@/config/apiBase'

const urls = apiUrls('portfolio')
const ROOT = urls.serviceRoot // .../api/v1/portfolio

const GUID_RE = /^[0-9a-fA-F-]{36}$/
const ensureGuid = (id: string, label: string) => {
  if (!id || !GUID_RE.test(id)) throw new Error(`${label} is missing or not a GUID`)
}

/* ===== Response Types ===== */
export interface EarningEntry {
  id: string
  assetTicker: string
  eventType: string
  eventDate: string
  quantity: number
  valuePerUnit: number
  totalValue: number
  taxes: number
  netValue: number
  currency: string
  description: string
}

export interface EarningsDetailedResponse {
  earnings: EarningEntry[]
  totalValueBRL: number
  totalValueUSD: number
  totalCount: number
}

export interface MonthlyEarnings {
  year: number
  month: number
  totalBRL: number
  totalUSD: number
  count: number
}

export interface EarningsByAsset {
  assetTicker: string
  totalBRL: number
  totalUSD: number
  count: number
  percentage: number
}

/* ===== Service ===== */
export const EarningsService = {
  /**
   * GET .../portfolio/earnings/{portfolioId}?startDate=&endDate=&eventType=
   * Returns detailed earnings entries for a portfolio
   */
  async getEarningsDetailed(
    portfolioId: string,
    options?: {
      startDate?: Date
      endDate?: Date
      eventType?: string
    }
  ): Promise<EarningsDetailedResponse> {
    ensureGuid(portfolioId, 'PortfolioId')

    const params: Record<string, string> = {}
    if (options?.startDate) params.startDate = options.startDate.toISOString()
    if (options?.endDate) params.endDate = options.endDate.toISOString()
    if (options?.eventType) params.eventType = options.eventType

    try {
      const res = await AxiosInstance.get(`${ROOT}/earnings/${portfolioId}`, {
        params,
        headers: { Accept: 'application/json' }
      })

      const data = res.data ?? {}
      return {
        earnings: (data.earnings || []).map((e: any) => ({
          id: e.id || '',
          assetTicker: e.assetTicker || '',
          eventType: e.eventType || '',
          eventDate: e.eventDate || '',
          quantity: Number(e.quantity) || 0,
          valuePerUnit: Number(e.valuePerUnit) || 0,
          totalValue: Number(e.totalValue) || 0,
          taxes: Number(e.taxes) || 0,
          netValue: Number(e.netValue) || 0,
          currency: e.currency || 'BRL',
          description: e.description || ''
        })),
        totalValueBRL: Number(data.totalValueBRL) || 0,
        totalValueUSD: Number(data.totalValueUSD) || 0,
        totalCount: Number(data.totalCount) || 0
      }
    } catch (err: any) {
      if (err?.response?.status === 404) {
        return { earnings: [], totalValueBRL: 0, totalValueUSD: 0, totalCount: 0 }
      }
      console.error('Error fetching earnings:', err)
      return { earnings: [], totalValueBRL: 0, totalValueUSD: 0, totalCount: 0 }
    }
  },

  /**
   * Helper to compute monthly earnings breakdown from detailed data
   */
  computeMonthlyBreakdown(earnings: EarningEntry[]): MonthlyEarnings[] {
    const byMonth = new Map<string, MonthlyEarnings>()

    for (const e of earnings) {
      const date = new Date(e.eventDate)
      const year = date.getFullYear()
      const month = date.getMonth() + 1
      const key = `${year}-${month.toString().padStart(2, '0')}`

      const existing = byMonth.get(key) || {
        year,
        month,
        totalBRL: 0,
        totalUSD: 0,
        count: 0
      }

      if (e.currency === 'BRL') {
        existing.totalBRL += e.netValue
      } else if (e.currency === 'USD') {
        existing.totalUSD += e.netValue
      }
      existing.count++
      byMonth.set(key, existing)
    }

    return Array.from(byMonth.values()).sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year
      return b.month - a.month
    })
  },

  /**
   * Helper to compute earnings by asset from detailed data
   */
  computeByAsset(earnings: EarningEntry[], usdToBrl: number = 5.0): EarningsByAsset[] {
    const byAsset = new Map<string, EarningsByAsset>()

    let grandTotal = 0
    for (const e of earnings) {
      const ticker = e.assetTicker
      const existing = byAsset.get(ticker) || {
        assetTicker: ticker,
        totalBRL: 0,
        totalUSD: 0,
        count: 0,
        percentage: 0
      }

      if (e.currency === 'BRL') {
        existing.totalBRL += e.netValue
        grandTotal += e.netValue
      } else if (e.currency === 'USD') {
        existing.totalUSD += e.netValue
        grandTotal += e.netValue * usdToBrl
      }
      existing.count++
      byAsset.set(ticker, existing)
    }

    // Calculate percentages
    const result = Array.from(byAsset.values())
    for (const a of result) {
      const totalInBRL = a.totalBRL + a.totalUSD * usdToBrl
      a.percentage = grandTotal > 0 ? (totalInBRL / grandTotal) * 100 : 0
    }

    return result.sort((a, b) => {
      const aTotal = a.totalBRL + a.totalUSD * usdToBrl
      const bTotal = b.totalBRL + b.totalUSD * usdToBrl
      return bTotal - aTotal
    })
  },

  /**
   * Helper to get yearly breakdown with months for achievement stars
   */
  computeYearlyMonthlyBreakdown(
    earnings: EarningEntry[],
    usdToBrl: number = 5.0
  ): {
    year: number
    months: { month: number; total: number; isRecordMonth: boolean; isOverallRecord: boolean; isFirstEver: boolean }[]
    yearTotal: number
  }[] {
    // First compute monthly totals in BRL
    const monthlyTotals = new Map<string, number>()
    let firstEverKey: string | null = null
    let firstEverDate: Date | null = null

    for (const e of earnings) {
      const date = new Date(e.eventDate)
      const year = date.getFullYear()
      const month = date.getMonth() + 1
      const key = `${year}-${month.toString().padStart(2, '0')}`

      const value = e.currency === 'USD' ? e.netValue * usdToBrl : e.netValue
      monthlyTotals.set(key, (monthlyTotals.get(key) || 0) + value)

      // Track first dividend ever
      if (!firstEverDate || date < firstEverDate) {
        firstEverDate = date
        firstEverKey = key
      }
    }

    // Find overall record
    let overallRecordKey = ''
    let overallRecordValue = 0
    for (const [key, value] of monthlyTotals) {
      if (value > overallRecordValue) {
        overallRecordValue = value
        overallRecordKey = key
      }
    }

    // Group by year
    const byYear = new Map<number, Map<number, number>>()
    for (const [key, value] of monthlyTotals) {
      const [yearStr, monthStr] = key.split('-')
      const year = parseInt(yearStr)
      const month = parseInt(monthStr)

      if (!byYear.has(year)) byYear.set(year, new Map())
      byYear.get(year)!.set(month, value)
    }

    // Build result with records
    const result: {
      year: number
      months: { month: number; total: number; isRecordMonth: boolean; isOverallRecord: boolean; isFirstEver: boolean }[]
      yearTotal: number
    }[] = []

    for (const [year, months] of byYear) {
      // Find record for this year
      let yearRecord = 0
      let yearRecordMonth = 0
      for (const [month, value] of months) {
        if (value > yearRecord) {
          yearRecord = value
          yearRecordMonth = month
        }
      }

      const monthsData: { month: number; total: number; isRecordMonth: boolean; isOverallRecord: boolean; isFirstEver: boolean }[] = []
      let yearTotal = 0

      for (let m = 1; m <= 12; m++) {
        const value = months.get(m) || 0
        yearTotal += value
        const key = `${year}-${m.toString().padStart(2, '0')}`

        monthsData.push({
          month: m,
          total: value,
          isRecordMonth: value > 0 && m === yearRecordMonth,
          isOverallRecord: key === overallRecordKey,
          isFirstEver: key === firstEverKey
        })
      }

      result.push({ year, months: monthsData, yearTotal })
    }

    return result.sort((a, b) => b.year - a.year)
  }
}

export default EarningsService
