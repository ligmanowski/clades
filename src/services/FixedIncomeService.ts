// src/services/FixedIncomeService.ts
import AxiosInstance from './AxiosInstance'
import { apiUrls } from '@/config/apiBase'

const urls = apiUrls('portfolio')
const ROOT = urls.serviceRoot // .../api/v1/portfolio
const GET_FIXED_INCOME  = `${ROOT}/asset/fixed-income`
const GET_MATURED_FIXED_INCOME = `${ROOT}/asset/fixed-income/matured`
const POST_FIXED_INCOME = `${ROOT}/asset/fixed-income`
const PUT_FIXED_INCOME  = (id: string) => `${ROOT}/asset/fixed-income/${encodeURIComponent(id)}`
// DELETE uses query ?Id=... (NOT /{id})
const DELETE_FIXED_INCOME = `${ROOT}/asset/fixed-income`

export interface FixedIncomeAsset {
  id: string
  portfolioId: string
  bondType: string
  bondCode: string
  purchaseDate: string
  maturityDate: string
  purchasePrice: number
  nominalValue: number
  interestRate: number
  issuer: string
  index: string
  quantity: number
  totalInvested: number
  currentValue: number
  dividendEarnings: number
  profitability: number
  alias?: string
  /** Market unit price for Tesouro Direto (Marcação a Mercado) - price if sold today */
  marketUnitPrice?: number | null
  /** Total market value if sold today (marketUnitPrice * quantity) */
  marketValue?: number | null
  /** Tax already withheld on this investment */
  taxWithheld: number
  /** Tax rate percentage (0-100) applicable to this bond type */
  taxRate: number
  /** Estimated net value after taxes (CurrentValue - EstimatedTax) */
  netValue: number
  /** Estimated tax based on gross profit and applicable rate */
  estimatedTax: number
}

export type AddFixedIncomeRequest = {
  bondType: string
  bondCode: string
  issuer: string
  index: string
  quantity: number
  purchasePrice: number
  nominalValue: number
  interestRate: number
  purchaseDate: string | Date
  maturityDate: string | Date | null  // Nullable maturity date
  totalInvested?: number
  currentValue?: number
  alias?: string
}

/** For update, allow Date OR string for the two date fields */
export type UpdateFixedIncomeInput = {
  bondType: string
  bondCode: string
  purchaseDate: string | Date
  maturityDate: string | Date | null  // Nullable maturity date
  purchasePrice: number
  nominalValue: number
  interestRate: number
  issuer: string
  index: string
  quantity: number
  totalInvested: number
  currentValue: number
  alias?: string
}

const GUID = /^[0-9a-fA-F-]{36}$/
const ensureGuid = (id: string, label: string) => {
  if (!id || !GUID.test(id)) throw new Error(`${label} is missing or not a GUID`)
}
const num = (v: any, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback)

/** Accepts Date or 'yyyy-mm-dd' and returns stable ISO string. */
const toIsoDate = (v: string | Date | null | undefined): string => {
  if (!v) throw new Error('Date is required')
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) throw new Error('Invalid date')
    return v.toISOString()
  }
  const s = String(v)
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00`) : new Date(s)
  if (Number.isNaN(d.getTime())) throw new Error('Invalid date')
  return d.toISOString()
}

/** Accepts Date or 'yyyy-mm-dd' and returns stable ISO string, or null. */
const toIsoDateOrNull = (v: string | Date | null | undefined): string | null => {
  if (v === null || v === undefined) return null
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null
    return v.toISOString()
  }
  const s = String(v).trim()
  if (!s) return null
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00`) : new Date(s)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

export const FixedIncomeService = {
  /**
   * Lists fixed income assets for a portfolio.
   * Returns pre-calculated values from the database for instant response.
   * Values are updated overnight by the FixedIncomeCalculationHostedService.
   */
  async list(portfolioId: string): Promise<FixedIncomeAsset[]> {
    ensureGuid(portfolioId, 'PortfolioId')
    const res = await AxiosInstance.get(GET_FIXED_INCOME, {
      params: { PortfolioId: portfolioId },
      headers: { Accept: 'application/json' },
    })
    const list = res?.data?.fixedIncomeAssets ?? res?.data?.FixedIncomeAssets ?? res?.data ?? []
    return Array.isArray(list)
      ? list.map((x: any) => ({
          id: String(x.id ?? x.Id ?? ''),
          portfolioId: String(x.portfolioId ?? x.PortfolioId ?? ''),
          bondType: String(x.bondType ?? x.BondType ?? ''),
          bondCode: String(x.bondCode ?? x.BondCode ?? ''),
          purchaseDate: String(x.purchaseDate ?? x.PurchaseDate ?? ''),
          maturityDate: String(x.maturityDate ?? x.MaturityDate ?? ''),
          purchasePrice: num(x.purchasePrice ?? x.PurchasePrice ?? 0),
          nominalValue: num(x.nominalValue ?? x.NominalValue ?? 0),
          interestRate: num(x.interestRate ?? x.InterestRate ?? 0),
          issuer: String(x.issuer ?? x.Issuer ?? ''),
          index: String(x.index ?? x.Index ?? ''),
          quantity: num(x.quantity ?? x.Quantity ?? 0),
          totalInvested: num(x.totalInvested ?? x.TotalInvested ?? 0),
          currentValue: num(x.currentValue ?? x.CurrentValue ?? 0),
          dividendEarnings: num(x.dividendEarnings ?? x.DividendEarnings ?? null) ||
            Math.max(0, num(x.currentValue ?? x.CurrentValue ?? 0) - num(x.totalInvested ?? x.TotalInvested ?? 0)),
          profitability: num(x.profitability ?? x.Profitability ?? 0),
          alias: x.alias ?? x.Alias ?? undefined,
          marketUnitPrice: x.marketUnitPrice ?? x.MarketUnitPrice ?? null,
          marketValue: x.marketValue ?? x.MarketValue ?? null,
          // Tax-related fields
          taxWithheld: num(x.taxWithheld ?? x.TaxWithheld ?? 0),
          taxRate: num(x.taxRate ?? x.TaxRate ?? 0),
          netValue: num(x.netValue ?? x.NetValue ?? 0),
          estimatedTax: num(x.estimatedTax ?? x.EstimatedTax ?? 0),
        }))
      : []
  },

  /** List matured fixed income assets (maturityDate < today) - not included in portfolio totals */
  async listMatured(portfolioId: string): Promise<FixedIncomeAsset[]> {
    ensureGuid(portfolioId, 'PortfolioId')
    const res = await AxiosInstance.get(GET_MATURED_FIXED_INCOME, {
      params: { PortfolioId: portfolioId },
      headers: { Accept: 'application/json' },
    })
    const list = res?.data?.maturedAssets ?? res?.data?.MaturedAssets ?? res?.data ?? []
    return Array.isArray(list)
      ? list.map((x: any) => ({
          id: String(x.id ?? x.Id ?? ''),
          portfolioId: String(x.portfolioId ?? x.PortfolioId ?? ''),
          bondType: String(x.bondType ?? x.BondType ?? ''),
          bondCode: String(x.bondCode ?? x.BondCode ?? ''),
          purchaseDate: String(x.purchaseDate ?? x.PurchaseDate ?? ''),
          maturityDate: String(x.maturityDate ?? x.MaturityDate ?? ''),
          purchasePrice: num(x.purchasePrice ?? x.PurchasePrice ?? 0),
          nominalValue: num(x.nominalValue ?? x.NominalValue ?? 0),
          interestRate: num(x.interestRate ?? x.InterestRate ?? 0),
          issuer: String(x.issuer ?? x.Issuer ?? ''),
          index: String(x.index ?? x.Index ?? ''),
          quantity: num(x.quantity ?? x.Quantity ?? 0),
          totalInvested: num(x.totalInvested ?? x.TotalInvested ?? 0),
          currentValue: num(x.currentValue ?? x.CurrentValue ?? 0),
          dividendEarnings: num(x.dividendEarnings ?? x.DividendEarnings ?? null) ||
            Math.max(0, num(x.currentValue ?? x.CurrentValue ?? 0) - num(x.totalInvested ?? x.TotalInvested ?? 0)),
          profitability: num(x.profitability ?? x.Profitability ?? 0),
          alias: x.alias ?? x.Alias ?? undefined,
        }))
      : []
  },

  async add(portfolioId: string, asset: AddFixedIncomeRequest): Promise<void> {
    ensureGuid(portfolioId, 'PortfolioId')
    const body = {
      PortfolioId: portfolioId,
      BondType: String(asset.bondType ?? ''),
      BondCode: String(asset.bondCode ?? ''),
      Issuer: String(asset.issuer ?? ''),
      Index: String(asset.index ?? ''),
      Quantity: num(asset.quantity, 0),
      PurchasePrice: num(asset.purchasePrice, 0),
      NominalValue: num(asset.nominalValue, 0),
      InterestRate: num(asset.interestRate, 0),
      PurchaseDate: toIsoDate(asset.purchaseDate),
      MaturityDate: toIsoDateOrNull(asset.maturityDate),
      Currency: 'BRL',
      PortfolioCurrency: 'BRL',
      TotalInvested: num(asset.totalInvested, 0),
      CurrentValue: num(asset.currentValue, 0),
      Status: 'Active',
      RedemptionDate: null,
      Fees: 0,
      Brokerage: null,
      TaxWithheld: 0,
      HasCoupons: false,
      CouponPaymentSchedule: null,
      CouponValue: null,
      TotalCoupons: null,
      NextCouponPaymentDate: null,
      Alias: asset.alias ?? null,
    }
    await AxiosInstance.post(POST_FIXED_INCOME, body, {
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    })
  },

  async update(id: string, portfolioId: string, asset: UpdateFixedIncomeInput): Promise<void> {
    ensureGuid(id, 'Id')
    ensureGuid(portfolioId, 'PortfolioId')
    const body = {
      Id: id,
      PortfolioId: portfolioId,
      BondType: String(asset.bondType ?? ''),
      BondCode: String(asset.bondCode ?? ''),
      PurchaseDate: toIsoDate(asset.purchaseDate),
      MaturityDate: toIsoDateOrNull(asset.maturityDate),
      PurchasePrice: num(asset.purchasePrice, 0),
      NominalValue: num(asset.nominalValue, 0),
      InterestRate: num(asset.interestRate, 0),
      Issuer: String(asset.issuer ?? ''),
      Currency: 'BRL',
      PortfolioCurrency: 'BRL',
      Index: String(asset.index ?? ''),
      Quantity: num(asset.quantity, 0),
      TotalInvested: num(asset.totalInvested, 0),
      CurrentValue: num(asset.currentValue, 0),
      Status: 'Active',
      RedemptionDate: null,
      Fees: 0,
      Brokerage: null,
      TaxWithheld: 0,
      HasCoupons: false,
      CouponPaymentSchedule: null,
      CouponValue: null,
      TotalCoupons: null,
      NextCouponPaymentDate: null,
      Alias: asset.alias ?? null,
    }
    await AxiosInstance.put(PUT_FIXED_INCOME(id), body, {
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    })
  },

  /** DELETE /asset/fixed-income?Id={guid} */
  async remove(id: string): Promise<void> {
    ensureGuid(id, 'Id')
    await AxiosInstance.delete(DELETE_FIXED_INCOME, {
      params: { Id: id }, // Important: query param to satisfy [AsParameters] DeleteFixedIncomeRequest
      headers: { Accept: 'application/json' },
    })
  },
}

export default FixedIncomeService
