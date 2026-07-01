// src/services/EtfService.ts
import AxiosInstance from './AxiosInstance';
import { apiUrls } from '@/config/apiBase';

const urls = apiUrls('portfolio');
const ROOT = urls.v1; // .../api/v1 (etf endpoints are at /etf, not /portfolio/etf)

/* ---------- Types ---------- */

export interface EtfSectorWeight {
  sector: string;
  weight: number;
}

export interface EtfCountryWeight {
  country: string;
  weight: number;
}

export interface EtfHolding {
  ticker: string;
  name: string | null;
  weight: number;
}

export interface EtfComposition {
  assetId: string;
  ticker: string;
  assetName: string | null;
  isin: string | null;
  lastSyncAt: string | null;
  syncStatus: string | null;
  errorMessage: string | null;
  sectors: EtfSectorWeight[];
  countries: EtfCountryWeight[];
  holdings: EtfHolding[];
}

export interface SyncEtfResponse {
  ticker: string;
  success: boolean;
  errorMessage: string | null;
  sectorsCount: number;
  holdingsCount: number;
  rateLimit: RateLimitInfo | null;
}

export interface RateLimitInfo {
  requestsToday: number;
  requestsThisMinute: number;
  dailyLimit: number;
  minuteLimit: number;
  canMakeRequest: boolean;
}

export interface UpdateCompositionRequest {
  sectors?: EtfSectorWeight[];
  countries?: EtfCountryWeight[];
  holdings?: EtfHolding[];
}

export interface UpdateCompositionResponse {
  assetId: string;
  identifier: string;
  sectorsUpdated: number;
  countriesUpdated: number;
  holdingsUpdated: number;
  message: string;
}


/* ---------- Helper functions ---------- */

const pick = <T = any>(obj: any, camel: string, pascal: string, fallback?: any): T =>
  (obj && (obj[camel] !== undefined ? obj[camel] : obj[pascal] !== undefined ? obj[pascal] : fallback)) as T;

const normalizeComposition = (data: any): EtfComposition => {
  const sectors = pick<any[]>(data, 'sectors', 'Sectors', []) ?? [];
  const countries = pick<any[]>(data, 'countries', 'Countries', []) ?? [];
  const holdings = pick<any[]>(data, 'holdings', 'Holdings', []) ?? [];

  return {
    assetId: String(pick(data, 'assetId', 'AssetId', '')),
    ticker: String(pick(data, 'ticker', 'Ticker', '')),
    assetName: pick(data, 'assetName', 'AssetName', null),
    isin: pick(data, 'isin', 'Isin', null),
    lastSyncAt: pick(data, 'lastSyncAt', 'LastSyncAt', null),
    syncStatus: pick(data, 'syncStatus', 'SyncStatus', null),
    errorMessage: pick(data, 'errorMessage', 'ErrorMessage', null),
    sectors: sectors.map((s: any) => ({
      sector: String(pick(s, 'sector', 'Sector', '')),
      weight: Number(pick(s, 'weight', 'Weight', 0)),
    })),
    countries: countries.map((c: any) => ({
      country: String(pick(c, 'country', 'Country', '')),
      weight: Number(pick(c, 'weight', 'Weight', 0)),
    })),
    holdings: holdings.map((h: any) => ({
      ticker: String(pick(h, 'ticker', 'Ticker', pick(h, 'holdingTicker', 'HoldingTicker', ''))),
      name: pick(h, 'name', 'Name', pick(h, 'holdingName', 'HoldingName', null)),
      weight: Number(pick(h, 'weight', 'Weight', 0)),
    })),
  };
};

/* ---------- Service ---------- */

export const EtfService = {
  /**
   * GET /etf/composition/{ticker}
   * Fetch ETF composition data including sectors, countries, and holdings.
   */
  async getComposition(ticker: string): Promise<EtfComposition> {
    if (!ticker?.trim()) {
      throw new Error('Ticker is required');
    }

    try {
      const res = await AxiosInstance.get(`${ROOT}/etf/composition/${encodeURIComponent(ticker.trim())}`, {
        headers: { Accept: 'application/json' },
      });

      const data = res?.data ?? {};
      return normalizeComposition(data);
    } catch (e: any) {
      console.error('[EtfService] getComposition error:', e);
      const message = e?.response?.data?.message || e?.response?.data?.detail || e?.message || 'Failed to load ETF composition';
      throw new Error(message);
    }
  },

  /**
   * GET /etf/isin/{ticker}
   * Fetch ISIN for a given ticker.
   */
  async getIsin(ticker: string): Promise<string | null> {
    if (!ticker?.trim()) {
      throw new Error('Ticker is required');
    }

    try {
      const res = await AxiosInstance.get(`${ROOT}/etf/isin/${encodeURIComponent(ticker.trim())}`, {
        headers: { Accept: 'application/json' },
      });

      const data = res?.data ?? {};
      return pick(data, 'isin', 'Isin', null);
    } catch (e: any) {
      console.error('[EtfService] getIsin error:', e);
      return null;
    }
  },

  /**
   * POST /etf/sync/{ticker}
   * Sync ETF composition data from Alpha Vantage (US ETFs only).
   * Rate limited: 25 requests/day, 5 requests/minute.
   */
  async syncComposition(ticker: string): Promise<SyncEtfResponse> {
    if (!ticker?.trim()) {
      throw new Error('Ticker is required');
    }

    try {
      const res = await AxiosInstance.post(`${ROOT}/etf/sync/${encodeURIComponent(ticker.trim())}`, null, {
        headers: { Accept: 'application/json' },
      });

      const data = res?.data ?? {};
      return {
        ticker: pick(data, 'ticker', 'Ticker', ticker),
        success: pick(data, 'success', 'Success', false),
        errorMessage: pick(data, 'errorMessage', 'ErrorMessage', null),
        sectorsCount: pick(data, 'sectorsCount', 'SectorsCount', 0),
        holdingsCount: pick(data, 'holdingsCount', 'HoldingsCount', 0),
        rateLimit: pick(data, 'rateLimit', 'RateLimit', null),
      };
    } catch (e: any) {
      console.error('[EtfService] syncComposition error:', e);
      const message = e?.response?.data?.message || e?.response?.data?.detail || e?.message || 'Failed to sync ETF composition';
      return {
        ticker: ticker.trim().toUpperCase(),
        success: false,
        errorMessage: message,
        sectorsCount: 0,
        holdingsCount: 0,
        rateLimit: e?.response?.data?.rateLimit || e?.response?.data?.RateLimit || null,
      };
    }
  },

  /**
   * PUT /etf/composition
   * Update ETF composition data (sectors, countries, holdings).
   * AssetId or Identifier is included in the request body.
   */
  async updateComposition(assetId: string, data: UpdateCompositionRequest): Promise<UpdateCompositionResponse> {
    if (!assetId?.trim()) {
      throw new Error('Asset ID is required');
    }

    try {
      // Include assetId in the request body
      const requestBody = {
        assetId: assetId.trim(),
        ...data,
      };

      const res = await AxiosInstance.put(`${ROOT}/etf/composition`, requestBody, {
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      });

      const result = res?.data ?? {};
      return {
        assetId: pick(result, 'assetId', 'AssetId', assetId),
        identifier: pick(result, 'identifier', 'Identifier', ''),
        sectorsUpdated: pick(result, 'sectorsUpdated', 'SectorsUpdated', 0),
        countriesUpdated: pick(result, 'countriesUpdated', 'CountriesUpdated', 0),
        holdingsUpdated: pick(result, 'holdingsUpdated', 'HoldingsUpdated', 0),
        message: pick(result, 'message', 'Message', 'Update completed'),
      };
    } catch (e: any) {
      console.error('[EtfService] updateComposition error:', e);
      const message = e?.response?.data?.message || e?.response?.data?.detail || e?.message || 'Failed to update ETF composition';
      throw new Error(message);
    }
  },

};
