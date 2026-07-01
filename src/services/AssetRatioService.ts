// src/services/AssetRatioService.ts
import AxiosInstance from './AxiosInstance'
import { apiUrls } from '@/config/apiBase'

const urls = apiUrls('portfolio')
const ROOT = urls.serviceRoot // .../api/v1/portfolio

/* ===== Backend shapes ===== */
export interface AssetTargetRatio {
  id: string
  assetId: string
  assetName: string
  assetType: string
  totalInvestedValue: number
  currentMarketValue: number
  currentRatio: number
  targetRatio: number
  quantity: number
  lastUpdated: string
  notes?: string | null
  rating: number
}

export interface QueryAssetTargetRatiosRequest {
  portfolioId: string
}

export interface UpdateAssetTargetRatioRequest {
  id: string
  targetRatio: number
  notes?: string | null
  rating?: number
}

/* ===== Request types for batch operations ===== */
export interface BatchAssetRatioItem {
  assetName: string
  targetRatio: number
  totalInvestedValue?: number
  currentMarketValue?: number
  currentRatio?: number
  notes?: string
  rating?: number
}

export interface BatchCreateAssetRatiosRequest {
  portfolioId: string
  assetsRatios: BatchAssetRatioItem[]
}

export interface BatchCreateAssetRatiosResponse {
  assetRatios: AssetTargetRatio[]
}

const AssetRatioService = {
  /**
   * Batch create/update asset target ratios for a portfolio
   * Uses existing backend endpoint: POST /api/v1/portfolio/asset/ratio
   */
  async batchCreateAssetTargetRatios(
    portfolioId: string,
    assetsRatios: BatchAssetRatioItem[]
  ): Promise<BatchCreateAssetRatiosResponse> {
    const response = await AxiosInstance.post<BatchCreateAssetRatiosResponse>(
      `${ROOT}/asset/ratio`,
      { portfolioId, assetsRatios } as BatchCreateAssetRatiosRequest
    )
    return response.data
  },

  /**
   * Query all asset target ratios for a portfolio
   * GET /api/v1/portfolio/asset/ratio/{portfolioId}
   */
  async queryAssetTargetRatios(portfolioId: string): Promise<AssetTargetRatio[]> {
    const response = await AxiosInstance.get<AssetTargetRatio[]>(`${ROOT}/asset/ratio/${portfolioId}`)
    return response.data ?? []
  },

  /**
   * Update target ratio for a specific asset
   */
  async updateAssetTargetRatio(
    id: string,
    targetRatio: number,
    notes?: string | null,
    rating?: number
  ): Promise<{ id: string; updated: string }> {
    const response = await AxiosInstance.put(
      `${ROOT}/asset/ratio`,
      {
        id,
        targetRatio,
        notes,
        rating
      } as UpdateAssetTargetRatioRequest
    )
    return response.data
  },

  /**
   * Delete an asset target ratio by ID
   * DELETE /api/v1/portfolio/asset/ratio/{id}
   */
  async deleteAssetTargetRatio(id: string): Promise<void> {
    await AxiosInstance.delete(`${ROOT}/asset/ratio/${id}`)
  }
}

export default AssetRatioService
