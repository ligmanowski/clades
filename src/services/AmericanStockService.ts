// src/services/AmericanStockService.ts
import AxiosInstance from './AxiosInstance';
import { apiUrls } from '@/config/apiBase';
import type { AssetLedgerResponse } from '@/services/PortfolioService';

const urls = apiUrls('portfolio');
const ROOT = urls.serviceRoot; // .../api/v1/portfolio

const POST_STOCK = `${ROOT}/asset/american-stock`;
const GET_STOCKS = `${ROOT}/asset/american-stock`;
const PUT_STOCK = (id: string) => `${ROOT}/asset/american-stock/${encodeURIComponent(id)}`
const DELETE_STOCK = `${ROOT}/asset/american-stock`
const GET_EVENTS = `${ROOT}/asset/american-stock/events`;
const GET_ASSET_LOOKUP = `${ROOT}/asset/lookup`;
const GET_ASSET_SEARCH = `${ROOT}/asset/search`;

/* ---------- types (mirrors backend contracts) ---------- */
export interface AddAmericanStockLedgerRequest {
  portfolioId: string;
  name: string;
  ticker: string;
  broker?: string | null;
  exchange?: string | null;
  eventDate: string | Date;
  purchasePrice: number;
  quantity: number;
  eventType: 'BUY' | 'SELL' | 'DIVIDEND' | 'SPLIT' | 'MERGE' | 'OTHER';
  fromCurrency: string;
  toCurrency: string;
  exchangeRate: number;
  otherCosts?: number | null;
  otherCostsCurrency?: string | null;
  assetSource?: string;
}

export interface AmericanStockEventRow {
  id: string;            // <-- add this
  portfolioId: string;
  assetTicker: string;
  assetName: string;
  eventType: string;
  quantity: number;
  currentPrice: number;  // cost at event (PurchasePrice, USD)
  exchangeRate?: number; // BRL->USD rate at the event
  assetSource?: string | null;
  date: string;          // ISO
}

export interface AddAmericanStockLedgerResponse {
  name: string;
  quantity: number;
  eventType: string;
}

/** Event row shape returned by /asset/american-stock/events handler */
export interface AmericanStockEventRow {
  portfolioId: string;
  assetTicker: string;
  assetName: string;
  eventType: string;     // "BUY" | "SELL" | ...
  quantity: number;
  currentPrice: number;  // cost at event (PurchasePrice)
  assetSource?: string | null; // exchange
  date: string;          // ISO
}

/** Asset lookup by ticker (Identifier) */
export interface AssetLookupResponse {
  ticker: string;   // Identifier
  name: string;     // CompanyName
  exchange: string; // Country (per your mapping)
  type: string;     // "stock" | "reit"
  sector?: string;  // GICS sector (e.g., "Technology", "Financials")
}

/* ---------- utils ---------- */
const ensureGuid = (id: string, label: string) => {
  if (!id || !/^[0-9a-fA-F-]{36}$/.test(id)) {
    throw new Error(`${label} is missing or not a GUID`);
  }
};
const toIso = (v: string | Date): string =>
  v instanceof Date ? v.toISOString() : new Date(v).toISOString();

const num = (v: any, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const pick = <T = any>(obj: any, camel: string, pascal: string, fb?: any): T =>
  (obj && (obj[camel] !== undefined ? obj[camel] : obj[pascal] !== undefined ? obj[pascal] : fb)) as T;

const normalizeAsset = (x: any): AssetLedgerResponse => ({
  portfolioId: String(pick(x, 'portfolioId', 'PortfolioId', '')),
  assetName: String(pick(x, 'assetName', 'AssetName', '')),
  assetTicker: String(pick(x, 'assetTicker', 'AssetTicker', '')),
  assetType: String(pick(x, 'assetType', 'AssetType', 'American Stock')),
  averagePrice: num(pick(x, 'averagePrice', 'AveragePrice', 0)),
  currentPrice: num(pick(x, 'currentPrice', 'CurrentPrice', 0)),
  currency: pick<string | null>(x, 'currency', 'Currency', 'USD'),
  totalInvested: num(pick(x, 'totalInvested', 'TotalInvested', 0)),
  totalCurrentValue: num(pick(x, 'totalCurrentValue', 'TotalCurrentValue', 0)),
  quantity: num(pick(x, 'quantity', 'Quantity', 0)),
  dividendEarnings: num(pick(x, 'dividendEarnings', 'DividendEarnings', 0)),
  profitability: num(pick(x, 'profitability', 'Profitability', 0)),
  fromCurrency: pick(x, 'fromCurrency', 'FromCurrency', 'BRL'),
  toCurrency: pick(x, 'toCurrency', 'ToCurrency', 'USD'),
  averageExchangeRate: num(pick(x, 'averageExchangeRate', 'AverageExchangeRate', 0)),
  otherCosts: num(pick(x, 'otherCosts', 'OtherCosts', 0)),
  otherCostsCurrency: pick<string | null>(x, 'otherCostsCurrency', 'OtherCostsCurrency', 'USD'),
});

// normalize event rows from handler (supports PascalCase/camelCase)
const normalizeEvent = (x: any): AmericanStockEventRow => ({
  id: String(pick(x, 'id', 'Id', '')), // <-- capture Id from backend
  portfolioId: String(pick(x, 'portfolioId', 'PortfolioId', '')),
  assetTicker: String(pick(x, 'assetTicker', 'AssetTicker', '')),
  assetName: String(pick(x, 'assetName', 'AssetName', '')),
  eventType: String(pick(x, 'eventType', 'EventType', '')),
  quantity: num(pick(x, 'quantity', 'Quantity', 0)),
  currentPrice: num(pick(x, 'currentPrice', 'CurrentPrice', 0)),
  exchangeRate: num(pick(x, 'averageExchangeRate', 'AverageExchangeRate', 0)),
  assetSource: pick<string | null>(x, 'assetSource', 'AssetSource', null),
  date: String(pick(x, 'date', 'Date', '')),
});

export type UpdateAmericanStockEventRequest = {
  portfolioId: string
  ticker: string
  eventType: 'BUY' | 'SELL' | 'DIVIDEND' | 'SPLIT' | 'MERGE' | 'OTHER'
  eventDate: string | Date
  quantity: number
  purchasePrice: number
  // FX scaffolding so backend isn’t surprised
  fromCurrency: string
  toCurrency: string
  exchangeRate: number
  otherCosts?: number | null
  otherCostsCurrency?: string | null
}

/* ---------- service ---------- */
export const AmericanStockService = {
  async list(portfolioId: string): Promise<AssetLedgerResponse[]> {
    ensureGuid(portfolioId, 'PortfolioId');
    const res = await AxiosInstance.get(GET_STOCKS, {
      params: { PortfolioId: portfolioId },
      headers: { Accept: 'application/json' },
    });
    const raw = res?.data ?? {};
    const assets = raw?.assets ?? raw?.Assets ?? (Array.isArray(raw) ? raw : []);
    return Array.isArray(assets) ? assets.map(normalizeAsset) : [];
  },

  async add(input: AddAmericanStockLedgerRequest): Promise<AddAmericanStockLedgerResponse> {
    ensureGuid(input.portfolioId, 'PortfolioId');
    const body = { ...input, eventDate: toIso(input.eventDate) };
    const res = await AxiosInstance.post(POST_STOCK, body, {
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    });
    return res.data as AddAmericanStockLedgerResponse;
  },

  /** NEW: fetch trade events (BUY/SELL…) for a portfolio (optional ticker filter) */
  async events(portfolioId: string, ticker?: string): Promise<AmericanStockEventRow[]> {
    ensureGuid(portfolioId, 'PortfolioId');
    const res = await AxiosInstance.get(GET_EVENTS, {
      params: { PortfolioId: portfolioId, AssetTicker: ticker },
      headers: { Accept: 'application/json' },
    });
    const data = res?.data ?? [];
    const arr = Array.isArray(data) ? data : [];
    return arr.map(normalizeEvent);
  },

  /** Lookup name + exchange by exact ticker from Asset table */
  async lookup(ticker: string): Promise<AssetLookupResponse | null> {
    const t = (ticker || '').trim().toUpperCase();
    if (!t) return null;
    try {
      const res = await AxiosInstance.get(GET_ASSET_LOOKUP, {
        params: { Ticker: t },
        headers: { Accept: 'application/json' },
      });
      // expect { ticker, name, exchange, type }
      return res.data as AssetLookupResponse;
    } catch {
      // not found or server error: leave form manual
      return null;
    }
  },

  /** Search assets by prefix - returns multiple matches */
  async search(prefix: string, limit = 20): Promise<AssetLookupResponse[]> {
    const p = (prefix || '').trim().toUpperCase();
    if (!p) return [];
    try {
      const res = await AxiosInstance.get(GET_ASSET_SEARCH, {
        params: { Prefix: p, Limit: limit },
        headers: { Accept: 'application/json' },
      });
      return Array.isArray(res.data) ? res.data : [];
    } catch {
      return [];
    }
  },
  async update(id: string, input: UpdateAmericanStockEventRequest): Promise<void> {
  ensureGuid(input.portfolioId, 'PortfolioId')
  ensureGuid(id, 'Id')
  const body = {
    // PascalCase to match server DTO
    Id: id,
    PortfolioId: input.portfolioId,
    Ticker: input.ticker,
    EventType: input.eventType,
    EventDate: toIso(input.eventDate),
    PurchasePrice: num(input.purchasePrice, 0),
    Quantity: num(input.quantity, 0),
    FromCurrency: input.fromCurrency || 'BRL',
    ToCurrency: input.toCurrency || 'USD',
    ExchangeRate: num(input.exchangeRate, 1),
    OtherCosts: num(input.otherCosts, 0),
    OtherCostsCurrency: input.otherCostsCurrency || null,
  }
  await AxiosInstance.put(PUT_STOCK(id), body, {
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  })
},

async remove(id: string): Promise<void> {
  ensureGuid(id, 'Id')
  await AxiosInstance.delete(DELETE_STOCK, {
    params: { Id: id }, // matches [AsParameters] DeleteAmericanStockRequest
    headers: { Accept: 'application/json' },
  })
},
};
