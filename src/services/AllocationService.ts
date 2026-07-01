// src/services/AllocationService.ts
import type { AxiosProgressEvent, AxiosRequestConfig } from 'axios'
import AxiosInstance from './AxiosInstance'
import UserService from '@/services/UserService'
import { apiUrls } from '@/config/apiBase'

const urls = apiUrls('portfolio')
const ROOT = urls.serviceRoot // .../api/v1/portfolio

type FxResponse = { from: string; to: string; rate: number } | { Rate: number } | number

const GUID_RE = /^[0-9a-fA-F-]{36}$/
const ensureGuid = (id: string, label: string) => {
  if (!id || !GUID_RE.test(id)) throw new Error(`${label} is missing or not a GUID`)
}
const ownerParam = () => {
  const ownerId = UserService.ownerId
  ensureGuid(ownerId, 'OwnerId')
  return { OwnerId: ownerId }
}

/* ===== Backend shapes ===== */
export interface MacroAllocation {
  portfolioId: string
  alternativeAssetsAllocation: number
  cashAllocation: number
  cryptoAllocation: number
  directRealEstateAllocation: number
  fiiAllocation: number
  fixedIncomeAllocation: number
  homeETFAllocation: number
  homeStocksAllocation: number
  internationalETFAllocation: number
  internationalStocksAllocation: number
  reitAllocation: number
  privateEquityAllocation: number
  includesInternationalExposure?: boolean
  followsESGPrinciples?: boolean
  notes?: string | null
  /**
   * The rebalancing mode for this portfolio.
   * - "AssetAllocation": Uses individual asset-level allocation targets (most detailed)
   * - "SectorAllocation": Uses sector targets within each asset type, then distributes evenly within sectors
   * - "MacroOnly": Uses only macro allocation percentages, distributes evenly among all assets of each type
   */
  rebalanceMode?: 'AssetAllocation' | 'SectorAllocation' | 'MacroOnly'
}
export interface AllocationResponse {
  newestSnapshot?: {
    totalPortfolioValue: number
    totalInvestedValue: number
    totalProfitability: number
    snapshotDate: string
  }
  macroAllocation?: MacroAllocation
  assetRatios?: any[]
}
export interface SnapshotResponse {
  totalPortfolioValue: number
  totalInvestedValue: number
  currentMacroAllocationGaps: Record<string, number>
}
export interface RebalanceSuggestion {
  assetName: string
  operation: 'BUY' | 'SELL' | string
  quantity: number
  investmentValueEstimation: number
}

/* ===== Helpers ===== */
function emptyMacro(portfolioId: string): MacroAllocation {
  return {
    portfolioId,
    alternativeAssetsAllocation: 0,
    cashAllocation: 0,
    cryptoAllocation: 0,
    directRealEstateAllocation: 0,
    fiiAllocation: 0,
    fixedIncomeAllocation: 0,
    homeETFAllocation: 0,
    homeStocksAllocation: 0,
    internationalETFAllocation: 0,
    internationalStocksAllocation: 0,
    reitAllocation: 0,
    privateEquityAllocation: 0,
    includesInternationalExposure: false,
    followsESGPrinciples: false,
    notes: 'Buy and hold macro allocation',
    rebalanceMode: 'MacroOnly',
  }
}

/* ===== Service ===== */
export const AllocationService = {
  /** GET .../portfolio/allocation?OwnerId=&PortfolioId= */
  async getAllocation(portfolioId: string): Promise<AllocationResponse | null> {
    ensureGuid(portfolioId, 'PortfolioId')
    try {
      const res = await AxiosInstance.get(`${ROOT}/allocation`, {
        params: { ...ownerParam(), PortfolioId: portfolioId },
        headers: { Accept: 'application/json' },
      })
      if (!res.data) return { macroAllocation: emptyMacro(portfolioId), assetRatios: [] }
      return res.data as AllocationResponse
    } catch (err: any) {
      if (err?.response?.status === 404) {
        return { macroAllocation: emptyMacro(portfolioId), assetRatios: [] }
      }
      console.error('Error fetching allocation:', err)
      return null
    }
  },

  /**
   * Get USD->BRL FX from backend if available.
   * Tries a couple of common paths, then falls back to 1.
   */
  async getUsdBrlRate(): Promise<number> {
    const tryPaths = [
      `${ROOT}/currency/rate`,         // ?From=USD&To=BRL
      `${ROOT}/currency/exchange`,     // ?From=USD&To=BRL
    ] as const

    for (const path of tryPaths) {
      try {
        const res = await AxiosInstance.get<FxResponse>(path, {
          params: { From: 'USD', To: 'BRL' },
          headers: { Accept: 'application/json' },
        })
        const payload = res?.data
        if (payload == null) continue
        if (typeof payload === 'number') return payload || 1
        // common shapes
        // { rate } or { Rate }
        const rate =
          (payload as any).rate ??
          (payload as any).Rate ??
          (payload as any).fx ??
          (payload as any).FX ??
          null
        if (rate && Number(rate) > 0) return Number(rate)
      } catch {
        /* try next */
      }
    }

    // Fallback: neutral FX (acts like “all inputs are BRL”)
    return 1
  },

  /** GET .../portfolio/snapshot?OwnerId=&PortfolioId= */
  async getSnapshot(portfolioId: string): Promise<SnapshotResponse | null> {
    ensureGuid(portfolioId, 'PortfolioId')
    try {
      const res = await AxiosInstance.get(`${ROOT}/snapshot`, {
        params: { ...ownerParam(), PortfolioId: portfolioId },
        headers: { Accept: 'application/json' },
      })
      return res.data as SnapshotResponse
    } catch (err: any) {
      if (err?.response?.status === 404) return null
      console.error('Error fetching snapshot:', err)
      return null
    }
  },

  /** POST .../portfolio/allocation */
  async saveAllocation(payload: MacroAllocation): Promise<void> {
    ensureGuid(payload.portfolioId, 'PortfolioId')
    const { OwnerId } = ownerParam()

    await AxiosInstance.post(
      `${ROOT}/allocation`,
      {
        OwnerId,
        PortfolioId: payload.portfolioId,

        PrivateEquityAllocation: payload.privateEquityAllocation,
        DirectRealEstateAllocation: payload.directRealEstateAllocation,
        FixedIncomeAllocation: payload.fixedIncomeAllocation,
        AlternativeAssetsAllocation: payload.alternativeAssetsAllocation,
        CashAllocation: payload.cashAllocation,
        FIIAllocation: payload.fiiAllocation,
        REITAllocation: payload.reitAllocation,
        HomeStocksAllocation: payload.homeStocksAllocation,
        CryptoAllocation: payload.cryptoAllocation,
        HomeETFAllocation: payload.homeETFAllocation,
        InternationalETFAllocation: payload.internationalETFAllocation,
        InternationalStocksAllocation: payload.internationalStocksAllocation,

        IncludesInternationalExposure: !!payload.includesInternationalExposure,
        FollowsESGPrinciples: !!payload.followsESGPrinciples,
        Notes: payload.notes ?? 'Buy and hold macro allocation',
        RebalanceMode: payload.rebalanceMode ?? 'MacroOnly',
      },
      { headers: { 'Content-Type': 'application/json', Accept: 'application/json' } }
    )
  },

  /** GET .../portfolio/rebalance?PortfolioId=&AllocationValue=&ShouldSaveCosts= */
    async getRebalanceSuggestion(
    portfolioId: string,
    allocationValue: number,
    shouldSaveCosts = true
    ): Promise<RebalanceSuggestion[]> {
    if (!portfolioId || !GUID_RE.test(portfolioId)) {
        throw new Error('PortfolioId is missing or not a GUID')
    }

    const ownerId = UserService.ownerId
    ensureGuid(ownerId, 'OwnerId')

    // ⚠️ Single call; pass allocationValue as number (Axios serializes it correctly)
    const res = await AxiosInstance.get<RebalanceSuggestion[]>(`${ROOT}/rebalance`, {
        params: {
        OwnerId: ownerId,
        PortfolioId: portfolioId,
        AllocationValue: Number(allocationValue || 0),
        ShouldSaveCosts: !!shouldSaveCosts,
        },
        headers: {
        Accept: 'application/json',
        'Accept-Language': 'en-US,en;q=0.9',
        },
    })

    return res.data ?? []
    },

  /* ===== uploads (unchanged) ===== */
  async uploadAssetFile(
    portfolioId: string,
    file: File,
    onUploadProgress?: (e: AxiosProgressEvent) => void
  ) {
    ensureGuid(portfolioId, 'PortfolioId')
    const { OwnerId } = ownerParam()

    const form = new FormData()
    form.append('File', file)
    form.append('PortfolioId', portfolioId)
    form.append('OwnerId', OwnerId)

    const cfg: AxiosRequestConfig<FormData> = {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    }

    const res = await AxiosInstance.post(`${ROOT}/asset/import`, form, cfg)
    return res.data
  },

  async uploadEventFile(
    portfolioId: string,
    file: File,
    onUploadProgress?: (e: AxiosProgressEvent) => void
  ) {
    ensureGuid(portfolioId, 'PortfolioId')
    const { OwnerId } = ownerParam()

    const form = new FormData()
    form.append('File', file)
    form.append('PortfolioId', portfolioId)
    form.append('OwnerId', OwnerId)

    const cfg: AxiosRequestConfig<FormData> = {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    }

    const res = await AxiosInstance.post(`${ROOT}/event/import`, form, cfg)
    return res.data
  },

  /* ===== helpers to bind a selected portfolio id ===== */
  forSelected(selectedId: string | null) {
    return {
      getAllocation: () => (selectedId ? this.getAllocation(selectedId) : Promise.resolve(null)),
      getSnapshot: () => (selectedId ? this.getSnapshot(selectedId) : Promise.resolve(null)),
      saveAllocation: (a: Omit<MacroAllocation, 'portfolioId'>) =>
        selectedId ? this.saveAllocation({ ...a, portfolioId: selectedId }) : Promise.resolve(),
      uploadAssetFile: (f: File, p?: (e: AxiosProgressEvent) => void) =>
        selectedId ? this.uploadAssetFile(selectedId, f, p) : Promise.resolve(null),
      uploadEventFile: (f: File, p?: (e: AxiosProgressEvent) => void) =>
        selectedId ? this.uploadEventFile(selectedId, f, p) : Promise.resolve(null),
    }
  },
}

export function configureAllocationPortfolio(selectedIdRef: { value: string | null }) {
  const getId = () => selectedIdRef?.value ?? null

  return {
    getAllocation: () => {
      const id = getId()
      return id ? AllocationService.getAllocation(id) : Promise.resolve(null)
    },
    getSnapshot: () => {
      const id = getId()
      return id ? AllocationService.getSnapshot(id) : Promise.resolve(null)
    },
    saveAllocation: (payload: Omit<import('./AllocationService').MacroAllocation, 'portfolioId'>) => {
      const id = getId()
      if (!id) return Promise.reject(new Error('No portfolio selected'))
      return AllocationService.saveAllocation({ ...payload, portfolioId: id })
    },
    uploadAssetFile: (file: File, onUploadProgress?: (e: any) => void) => {
      const id = getId()
      if (!id) return Promise.reject(new Error('No portfolio selected'))
      return AllocationService.uploadAssetFile(id, file, onUploadProgress)
    },
    uploadEventFile: (file: File, onUploadProgress?: (e: any) => void) => {
      const id = getId()
      if (!id) return Promise.reject(new Error('No portfolio selected'))
      return AllocationService.uploadEventFile(id, file, onUploadProgress)
    },
  }
}

export type AllocationForSelected = ReturnType<typeof configureAllocationPortfolio>
