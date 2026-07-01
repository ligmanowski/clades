// src/services/SectorAllocationService.ts
import AxiosInstance from './AxiosInstance'
import { apiUrls } from '@/config/apiBase'

const urls = apiUrls('portfolio')
const ROOT = urls.serviceRoot // .../api/v1/portfolio
const V1 = urls.v1 // .../api/v1 (for ETF endpoints which are under /etf not /portfolio)

const GUID_RE = /^[0-9a-fA-F-]{36}$/
const ensureGuid = (id: string, label: string) => {
  if (!id || !GUID_RE.test(id)) throw new Error(`${label} is missing or not a GUID`)
}

/* ===== Backend shapes ===== */
export interface SectorAllocation {
  id: string
  assetType: string
  sector: string
  targetPercentage: number
  priority: number
}

export interface SectorCompositionAsset {
  assetId: string
  identifier: string
  companyName: string
  value: number
  percentage: number
  quantity: number
  currentPrice: number
  // ETF support fields
  isEtf: boolean
  isEtfContribution: boolean
  etfSectorWeight: number | null
  etfTotalValue: number | null
  hasSectorData: boolean
}

export interface SectorComposition {
  assetType: string
  sector: string
  totalValue: number
  percentage: number
  assetCount: number
  assets: SectorCompositionAsset[]
}

export interface SaveSectorAllocationItem {
  id?: string
  assetType: string
  sector: string
  targetPercentage: number
  priority?: number
}

export interface EtfHoldingInfo {
  ticker: string
  name: string | null
  weight: number
  sector: string | null
}

export interface EtfSectorHoldingsResponse {
  etfTicker: string
  etfName: string
  sector: string
  sectorWeight: number
  holdings: EtfHoldingInfo[]
}

/* ===== Standard GICS Sectors (for stocks) ===== */
export const GICS_SECTORS = [
  'Technology',
  'Financials',
  'Health Care',
  'Energy',
  'Utilities',
  'Materials',
  'Industrials',
  'Consumer Discretionary',
  'Consumer Staples',
  'Real Estate',
  'Communication Services'
] as const

export type GicsSector = typeof GICS_SECTORS[number]

/* ===== FII Sectors (Brazilian Real Estate Funds) ===== */
export const FII_SECTORS = [
  'Shoppings',
  'Logística',
  'Lajes Corporativas',
  'Híbrido',
  'Papéis',
  'Residencial',
  'Agro',
  'Hospitais',
  'Hotéis',
  'Educacional',
  'Outros'
] as const

export type FiiSector = typeof FII_SECTORS[number]

/* ===== REIT Sectors (American Real Estate Investment Trusts) ===== */
export const REIT_SECTORS = [
  'Retail',
  'Industrial',
  'Office',
  'Residential',
  'Data Centers',
  'Healthcare',
  'Hospitality',
  'Diversified',
  'Self Storage',
  'Infrastructure',
  'Specialty'
] as const

export type ReitSector = typeof REIT_SECTORS[number]

/* ===== Service ===== */
export const SectorAllocationService = {
  /**
   * GET .../portfolio/sector-allocation/{portfolioId}?assetType=
   * Returns all sector allocations for a portfolio, optionally filtered by asset type
   */
  async getSectorAllocation(portfolioId: string, assetType?: string): Promise<SectorAllocation[]> {
    ensureGuid(portfolioId, 'PortfolioId')
    try {
      const params: Record<string, string> = {}
      if (assetType) params.assetType = assetType

      const res = await AxiosInstance.get(`${ROOT}/sector-allocation/${portfolioId}`, {
        params,
        headers: { Accept: 'application/json' }
      })
      return res.data as SectorAllocation[]
    } catch (err: any) {
      if (err?.response?.status === 404) return []
      console.error('Error fetching sector allocation:', err)
      return []
    }
  },

  /**
   * POST .../portfolio/sector-allocation
   * Save/update sector allocations for a portfolio
   */
  async saveSectorAllocation(portfolioId: string, allocations: SaveSectorAllocationItem[]): Promise<{ message: string; created: number; updated: number }> {
    ensureGuid(portfolioId, 'PortfolioId')

    const res = await AxiosInstance.post(
      `${ROOT}/sector-allocation`,
      {
        portfolioId,
        allocations: allocations.map(a => ({
          id: a.id || null,
          assetType: a.assetType,
          sector: a.sector,
          targetPercentage: a.targetPercentage,
          priority: a.priority || 0
        }))
      },
      { headers: { 'Content-Type': 'application/json', Accept: 'application/json' } }
    )

    return res.data
  },

  /**
   * DELETE .../portfolio/sector-allocation/{id}
   * Delete a sector allocation by ID
   */
  async deleteSectorAllocation(id: string): Promise<void> {
    ensureGuid(id, 'SectorAllocationId')
    await AxiosInstance.delete(`${ROOT}/sector-allocation/${id}`)
  },

  /**
   * GET .../portfolio/sector-composition/{portfolioId}?assetType=
   * Returns actual sector breakdown of current holdings
   */
  async getSectorComposition(portfolioId: string, assetType?: string): Promise<SectorComposition[]> {
    ensureGuid(portfolioId, 'PortfolioId')
    try {
      const params: Record<string, string> = {}
      if (assetType) params.assetType = assetType

      const res = await AxiosInstance.get(`${ROOT}/sector-composition/${portfolioId}`, {
        params,
        headers: { Accept: 'application/json' }
      })
      return res.data as SectorComposition[]
    } catch (err: any) {
      if (err?.response?.status === 404) return []
      console.error('Error fetching sector composition:', err)
      return []
    }
  },

  /**
   * Helper to get allocation grouped by asset type
   */
  async getAllocationByAssetType(portfolioId: string): Promise<Map<string, SectorAllocation[]>> {
    const allocations = await this.getSectorAllocation(portfolioId)
    const byType = new Map<string, SectorAllocation[]>()

    for (const alloc of allocations) {
      const existing = byType.get(alloc.assetType) || []
      existing.push(alloc)
      byType.set(alloc.assetType, existing)
    }

    return byType
  },

  /**
   * Check if sector allocations exist for a portfolio
   */
  async hasSectorAllocations(portfolioId: string): Promise<boolean> {
    const allocations = await this.getSectorAllocation(portfolioId)
    return allocations.length > 0
  },

  /**
   * GET .../api/v1/etf/sector-holdings/{assetId}?sector=
   * Returns ETF holdings filtered by sector (for popup display)
   */
  async getEtfSectorHoldings(assetId: string, sector: string): Promise<EtfSectorHoldingsResponse | null> {
    ensureGuid(assetId, 'AssetId')
    if (!sector) throw new Error('Sector is required')

    try {
      // ETF endpoints are under /api/v1/etf (same service, different endpoint group)
      const res = await AxiosInstance.get(`${V1}/etf/sector-holdings/${assetId}`, {
        params: { sector },
        headers: { Accept: 'application/json' }
      })
      return res.data as EtfSectorHoldingsResponse
    } catch (err: any) {
      console.error('Error fetching ETF sector holdings:', err)
      return null
    }
  }
}

export default SectorAllocationService
