// src/services/CryptoService.ts
import AxiosInstance from './AxiosInstance';
import { apiUrls } from '@/config/apiBase';
import type { AssetLedgerResponse } from '@/services/PortfolioService';

const urls = apiUrls('portfolio');
const ROOT = urls.serviceRoot; // .../api/v1/portfolio

const POST_CRYPTO = `${ROOT}/asset/crypto`;
const GET_CRYPTOS = `${ROOT}/asset/crypto`;
const PUT_CRYPTO = (id: string) => `${ROOT}/asset/crypto/${encodeURIComponent(id)}`;
const DELETE_CRYPTO = `${ROOT}/asset/crypto`;
const GET_EVENTS = `${ROOT}/asset/crypto/events`;
const GET_CATALOG = `${ROOT}/asset/crypto/catalog`;
const GET_PRICE = `${ROOT}/asset/crypto/price`;

/* ---------- types (mirror backend contracts) ---------- */
export interface AddCryptoLedgerRequest {
  portfolioId: string;
  name: string;
  ticker: string;       // symbol, e.g. "BTC"
  broker?: string | null;
  exchange?: string | null;
  eventDate: string | Date;
  purchasePrice: number;
  quantity: number;     // fractional
  eventType: 'BUY' | 'SELL';
  fromCurrency: string;
  toCurrency: string;
  exchangeRate: number;
  otherCosts?: number | null;
  otherCostsCurrency?: string | null;
}

export interface AddCryptoLedgerResponse {
  name: string;
  quantity: number;
  eventType: string;
}

export interface CryptoEventRow {
  id: string;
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

export interface CryptoCatalogEntry {
  symbol: string;
  name: string;
  slug: string;
}

export type UpdateCryptoEventRequest = {
  portfolioId: string;
  ticker: string;
  eventType: 'BUY' | 'SELL';
  eventDate: string | Date;
  quantity: number;
  purchasePrice: number;
  fromCurrency: string;
  toCurrency: string;
  exchangeRate: number;
  otherCosts?: number | null;
  otherCostsCurrency?: string | null;
};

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
  assetType: String(pick(x, 'assetType', 'AssetType', 'Crypto')),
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

const normalizeEvent = (x: any): CryptoEventRow => ({
  id: String(pick(x, 'id', 'Id', '')),
  portfolioId: String(pick(x, 'portfolioId', 'PortfolioId', '')),
  assetTicker: String(pick(x, 'assetTicker', 'AssetTicker', '')),
  assetName: String(pick(x, 'assetName', 'AssetName', '')),
  eventType: String(pick(x, 'eventType', 'EventType', '')),
  quantity: num(pick(x, 'quantity', 'Quantity', 0)),
  currentPrice: num(pick(x, 'currentPrice', 'CurrentPrice', 0)),
  exchangeRate: num(pick(x, 'exchangeRate', 'ExchangeRate', 0)),
  assetSource: pick<string | null>(x, 'assetSource', 'AssetSource', null),
  date: String(pick(x, 'date', 'Date', '')),
});

/* ---------- service ---------- */
export const CryptoService = {
  async list(portfolioId: string): Promise<AssetLedgerResponse[]> {
    ensureGuid(portfolioId, 'PortfolioId');
    const res = await AxiosInstance.get(GET_CRYPTOS, {
      params: { PortfolioId: portfolioId },
      headers: { Accept: 'application/json' },
    });
    const raw = res?.data ?? {};
    const assets = raw?.assets ?? raw?.Assets ?? (Array.isArray(raw) ? raw : []);
    return Array.isArray(assets) ? assets.map(normalizeAsset) : [];
  },

  async add(input: AddCryptoLedgerRequest): Promise<AddCryptoLedgerResponse> {
    ensureGuid(input.portfolioId, 'PortfolioId');
    const body = { ...input, eventDate: toIso(input.eventDate) };
    const res = await AxiosInstance.post(POST_CRYPTO, body, {
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    });
    return res.data as AddCryptoLedgerResponse;
  },

  async events(portfolioId: string, ticker?: string): Promise<CryptoEventRow[]> {
    ensureGuid(portfolioId, 'PortfolioId');
    const res = await AxiosInstance.get(GET_EVENTS, {
      params: { PortfolioId: portfolioId, AssetTicker: ticker },
      headers: { Accept: 'application/json' },
    });
    const data = res?.data ?? [];
    const arr = Array.isArray(data) ? data : [];
    return arr.map(normalizeEvent);
  },

  async catalog(): Promise<CryptoCatalogEntry[]> {
    try {
      const res = await AxiosInstance.get(GET_CATALOG, { headers: { Accept: 'application/json' } });
      const arr = Array.isArray(res.data) ? res.data : [];
      return arr.map((x: any) => ({
        symbol: String(pick(x, 'symbol', 'Symbol', '')),
        name: String(pick(x, 'name', 'Name', '')),
        slug: String(pick(x, 'slug', 'Slug', '')),
      }));
    } catch {
      return [];
    }
  },

  async price(symbol: string): Promise<{ usdPrice: number; brlPrice: number } | null> {
    const s = (symbol || '').trim().toUpperCase();
    if (!s) return null;
    try {
      const res = await AxiosInstance.get(GET_PRICE, {
        params: { Symbol: s },
        headers: { Accept: 'application/json' },
      });
      return {
        usdPrice: num(pick(res.data, 'usdPrice', 'UsdPrice', 0)),
        brlPrice: num(pick(res.data, 'brlPrice', 'BrlPrice', 0)),
      };
    } catch {
      return null;
    }
  },

  async update(id: string, input: UpdateCryptoEventRequest): Promise<void> {
    ensureGuid(input.portfolioId, 'PortfolioId');
    ensureGuid(id, 'Id');
    const body = {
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
    };
    await AxiosInstance.put(PUT_CRYPTO(id), body, {
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    });
  },

  async remove(id: string): Promise<void> {
    ensureGuid(id, 'Id');
    await AxiosInstance.delete(DELETE_CRYPTO, {
      params: { Id: id },
      headers: { Accept: 'application/json' },
    });
  },
};
