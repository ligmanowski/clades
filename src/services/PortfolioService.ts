// src/services/PortfolioService.ts
import AxiosInstance from './AxiosInstance';
import UserService from '@/services/UserService';
import { apiUrls } from '@/config/apiBase';
import {
  toFixedIncomeRequest,
  type B3Row as ParserB3Row,
} from '@/utils/B3EventsParser'; // mapper from parser

const urls = apiUrls('portfolio');
const ROOT = urls.serviceRoot; // .../api/v1/portfolio

// endpoints used by the client-side parsed imports
const POST_STOCK = `${ROOT}/asset/brazilian-stock`;
const POST_EVENTS = `${ROOT}/asset/brazilian-stock/events`;
const POST_FIXED_INCOME = `${ROOT}/asset/fixed-income`;

/* ------------------------- Types ------------------------- */

export interface AssetLedgerResponse {
  portfolioId: string;
  assetName: string;
  assetTicker: string;
  assetType: string;
  averagePrice: number;
  currentPrice: number;
  currency: string | null;
  totalInvested: number;
  totalCurrentValue: number;
  quantity: number;
  dividendEarnings: number;
  profitability: number; // % from backend
  fromCurrency?: string | null;
  toCurrency?: string | null;
  averageExchangeRate?: number | null;
  otherCosts?: number | null;
  otherCostsCurrency?: string | null;
}

/** Create-portfolio DTO */
export interface CreatePortfolioRequest {
  portfolioId?: string | null;
  name: string;
  tags: string;
  description: string;
  favoriteCurrency: string;
}

/** Update-portfolio DTO */
export interface UpdatePortfolioRequest {
  portfolioId: string;
  name?: string;
  tags?: string;
  description?: string;
}

export interface UpdatePortfolioResponse {
  id: string;
  name: string;
  tags: string;
  description: string;
  success: boolean;
}

export interface AddBrazilianStockLedgerRequest {
  portfolioId: string;
  name: string;
  ticker: string;
  broker?: string | null;
  exchange?: string | null;
  eventDate: string | Date;
  purchasePrice: number;
  quantity: number;
  eventType: string; // "BUY" | "SELL"
}
export interface AddBrazilianStockLedgerResponse {
  name: string;
  quantity: number;
  eventType: string;
}

export type AssetEventType = 'BUY' | 'SELL' | 'BONUS' | 'SUBSCRIPTION';

export interface AssetEvent {
  id?: string;
  date: string;
  eventType: AssetEventType;
  quantity: number;
  currentPrice: number;
  assetTicker: string;
}

export interface UpdateBrazilianStockLedgerRequest {
  id: string;
  portfolioId: string;
  purchasePrice: number;
}

export interface UpdateBrazilianStockLedgerResponse {
  id: string;
  ticker: string;
  purchasePrice: number;
  success: boolean;
  message?: string;
}

export interface PortfolioInformation {
  id: string;
  name: string;
  tags: string;
  isShared?: boolean;
  accessLevel?: 'read' | 'write';
  ownerId?: string;
}

export interface PortfolioResponse {
  brazilianStockSummaries: AssetLedgerResponse[];
  americanStockSummaries: AssetLedgerResponse[];
  fixedIncomeSummaries: AssetLedgerResponse[];
  earningSummaries: any[];
  totalInvestedValue: number;
  totalWeightedProfitability: number;
  currentValue: number;
  totalEarnings: number;
  totalInvestedPerAsset?: Record<string, number>;
  totalInvestedPerCurrency?: Record<string, number>;
  snapshots?: any[];
  portfolioPreference?: any;
  strategyAndGoals?: any;
  financialMetrics?: any;
  /** Earliest investment date across all assets (BR stocks, US stocks, Fixed Income) */
  firstInvestmentDate?: string | null;
}

export interface PortfolioValueSnapshot {
  date: string;
  periodLabel: string;
  investedValue: number;
  marketValue: number;
  dividends: number;
  variation: number;
}

export interface MoveAssetRequest {
  assetIdentifier: string;
  assetType: 'brazilian-stock' | 'american-stock' | 'fixed-income' | 'fii' | 'reit';
  sourcePortfolioId: string;
  targetPortfolioId: string;
}

export interface MoveAssetResponse {
  success: boolean;
  message: string;
  ledgerEntriesMoved: number;
  earningsMoved: number;
  transactionsMoved: number;
}

export interface PortfolioHistoricalValueResponse {
  snapshots: PortfolioValueSnapshot[];
}

/** Grouped-per-ticker shape (if you use this endpoint) */
export interface BrazilianStockPosition {
  portfolioId: string;
  assetName: string;
  assetTicker: string;
  assetType: string;
  assetSource?: string | null;
  totalInvested: number;
  quantity: number;
  eventType?: string;
}

/** Backend AddTransactionLedger (equity events) */
export interface AddTransactionLedgerRequest {
  portfolioId: string;
  transactionType: string;   // "B3_EVENT"
  transactionDate: string;   // yyyy-MM-ddT00:00:00Z
  operationType: string;
  product: string;
  institution: string;
  quantity: number;
  unitPrice: number;
  operationValue: number;
  taxRate: number;
  currency: string;          // "BRL"
  source: string;            // "Brazilian stock"
}
export interface AddTransactionLedgerResponse {
  id?: string;
  inserted?: boolean;
}

/** Parser outputs used by the importer */
export interface B3ParsedRow {
  movimentacao: string;
  data: string;          // yyyy-MM-dd
  tipo: string;
  produto: string;
  instituicao: string;
  quantidade: number;    // equity: integer; FI: may be fractional
  precoUnitario: number; // 0 when "-" or blank (parser coerces to reais)
  valorOperacao: number; // 0 when "-" or blank (parser coerces to reais)
  rawTicker: string;
}
export interface B3Parsed {
  bonusRows: B3ParsedRow[];
  otherRows: B3ParsedRow[];
  fixedIncomeRows: B3ParsedRow[];
  errors: string[];
}

/** Fixed-income write contract */
export interface AddFixedIncomeRequest {
  portfolioId: string;
  bondType: string;
  bondCode: string;
  purchaseDate: string;
  maturityDate: string;
  purchasePrice: number;
  nominalValue: number;
  interestRate: number;
  issuer: string;
  currency: string;
  portfolioCurrency: string;
  index: string;
  quantity: number;
  totalInvested: number;
  currentValue: number;
  status: string;
  redemptionDate: string | null;
  fees: number;
  brokerage: string | null;
  taxWithheld: number;
  hasCoupons: boolean;
  couponPaymentSchedule: string | null;
  couponValue: number | null;
  totalCoupons: number | null;
  nextCouponPaymentDate: string | null;
}

/* ------------------------- Utils ------------------------- */

const ensureGuid = (id: string, label: string) => {
  if (!id || !/^[0-9a-fA-F-]{36}$/.test(id)) {
    throw new Error(`${label} is missing or not a GUID`);
  }
};

// read Date -> ISO
const toIso = (v: string | Date): string =>
  v instanceof Date ? v.toISOString() : new Date(v).toISOString();

// pick from camelCase/PascalCase with fallback
const pick = <T = any>(obj: any, camel: string, pascal: string, fallback?: any): T =>
  (obj && (obj[camel] !== undefined ? obj[camel] : obj[pascal] !== undefined ? obj[pascal] : fallback)) as T;

// coerce numeric safely
const num = (v: any, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/** make price > 0 for bonus rows to satisfy backend validator */
const computePositivePrice = (row: B3ParsedRow): number => {
  const q = Number(row.quantidade) || 0;
  const unit = Number(row.precoUnitario) || 0;
  const op = Number(row.valorOperacao) || 0;
  if (unit > 0) return unit;
  if (op > 0 && q > 0) return op / q;
  return 0.01;
};

// normalize an item to AssetLedgerResponse
const normalizeAsset = (x: any): AssetLedgerResponse => ({
  portfolioId: String(pick(x, 'portfolioId', 'PortfolioId', '')),
  assetName: String(pick(x, 'assetName', 'AssetName', '')),
  assetTicker: String(pick(x, 'assetTicker', 'AssetTicker', '')),
  assetType: String(pick(x, 'assetType', 'AssetType', 'Brazilian Stock')),
  averagePrice: num(pick(x, 'averagePrice', 'AveragePrice', 0)),
  currentPrice: num(pick(x, 'currentPrice', 'CurrentPrice', 0)),
  currency: pick<string | null>(x, 'currency', 'Currency', null),
  totalInvested: num(pick(x, 'totalInvested', 'TotalInvested', 0)),
  totalCurrentValue: num(pick(x, 'totalCurrentValue', 'TotalCurrentValue', 0)),
  quantity: num(pick(x, 'quantity', 'Quantity', 0)),
  dividendEarnings: num(pick(x, 'dividendEarnings', 'DividendEarnings', 0)),
  profitability: num(pick(x, 'profitability', 'Profitability', 0)),
  fromCurrency: pick(x, 'fromCurrency', 'FromCurrency', null),
  toCurrency: pick(x, 'toCurrency', 'ToCurrency', null),
  averageExchangeRate: pick<number | null>(x, 'averageExchangeRate', 'AverageExchangeRate', null),
  otherCosts: pick<number | null>(x, 'otherCosts', 'OtherCosts', null),
  otherCostsCurrency: pick<string | null>(x, 'otherCostsCurrency', 'OtherCostsCurrency', null),
});

// normalize BrazilianStockPosition
const normalizeBrPosition = (x: any): BrazilianStockPosition => ({
  portfolioId: String(pick(x, 'portfolioId', 'PortfolioId', '')),
  assetName: String(pick(x, 'assetName', 'AssetName', '')),
  assetTicker: String(pick(x, 'assetTicker', 'AssetTicker', '')),
  assetType: String(pick(x, 'assetType', 'AssetType', 'Stock')),
  assetSource: pick(x, 'assetSource', 'AssetSource', null),
  totalInvested: num(pick(x, 'totalInvested', 'TotalInvested', 0)),
  quantity: num(pick(x, 'quantity', 'Quantity', 0)),
  eventType: pick(x, 'eventType', 'EventType', undefined),
});

// normalize AssetEvent (Brazilian stock events) - handles PascalCase from backend
const normalizeAssetEvent = (x: any): AssetEvent => ({
  id: pick(x, 'id', 'Id', undefined),
  date: String(pick(x, 'date', 'Date', '')),
  eventType: pick(x, 'eventType', 'EventType', 'BUY') as AssetEventType,
  quantity: num(pick(x, 'quantity', 'Quantity', 0)),
  currentPrice: num(pick(x, 'currentPrice', 'CurrentPrice', 0)),
  assetTicker: String(pick(x, 'assetTicker', 'AssetTicker', '')),
});

/* ------------------------- Low-level POST helpers ------------------------- */

async function postBrazilianStockLedger(
  input: AddBrazilianStockLedgerRequest
): Promise<AddBrazilianStockLedgerResponse> {
  ensureGuid(input.portfolioId, 'PortfolioId');
  const res = await AxiosInstance.post(
    POST_STOCK,
    { ...input, eventDate: toIso(input.eventDate) },
    { headers: { 'Content-Type': 'application/json', Accept: 'application/json' } }
  );
  return res.data as AddBrazilianStockLedgerResponse;
}

async function postTransactionLedger(
  input: AddTransactionLedgerRequest
): Promise<AddTransactionLedgerResponse> {
  ensureGuid(input.portfolioId, 'PortfolioId');
  const res = await AxiosInstance.post(POST_EVENTS, input, {
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  });
  return res.data as AddTransactionLedgerResponse;
}

async function postFixedIncome(input: AddFixedIncomeRequest): Promise<any> {
  ensureGuid(input.portfolioId, 'PortfolioId');
  const res = await AxiosInstance.post(POST_FIXED_INCOME, input, {
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  });
  return res.data;
}

/* ------------------------- Generic bulk runner (collects results) ------------------------- */

async function bulkMap<T, R>(
  items: T[],
  worker: (item: T) => Promise<R>,
  concurrency = 4
): Promise<{ ok: R[]; fail: { item: T; error: unknown }[] }> {
  const ok: R[] = [];
  const fail: { item: T; error: unknown }[] = [];
  let index = 0;

  async function w() {
    while (index < items.length) {
      const i = index++;
      const it = items[i];
      try {
        const res = await worker(it);
        ok.push(res);
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error('[bulkMap] worker failed:', error);
        fail.push({ item: it, error });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, w));
  return { ok, fail };
}

/* ------------------------- Service ------------------------- */

export const PortfolioService = {
  /** GET .../api/v1/hello */
  async hello(): Promise<string | null> {
    try {
      const res = await AxiosInstance.get<string>(urls.hello);
      return res.data ?? null;
    } catch (e) {
      console.error('Hello failed:', e);
      return null;
    }
  },

  /** GET .../portfolio/information?OwnerId=...&UserEmail=... */
  async getPortfolioInformation(ownerId?: string): Promise<PortfolioInformation[]> {
    const oid = ownerId || UserService.ownerId;
    ensureGuid(oid, 'OwnerId');

    // Include user email to resolve pending shares
    const userEmail = UserService.email || undefined;

    const res = await AxiosInstance.get(`${ROOT}/information`, {
      params: { OwnerId: oid, UserEmail: userEmail },
    });

    return res.data?.portfolioInformation ?? res.data ?? [];
  },

  /**
   * GET .../api/v1/portfolio?OwnerId=&PortfolioId=
   */
  async getAssets(ownerId: string, portfolioId: string): Promise<PortfolioResponse> {
    ensureGuid(ownerId, 'OwnerId');
    ensureGuid(portfolioId, 'PortfolioId');

    const res = await AxiosInstance.get(`${ROOT}`, {
      params: { OwnerId: ownerId, PortfolioId: portfolioId },
      headers: { Accept: 'application/json' },
    });

    const raw = res?.data ?? {};
    const candidate =
      raw?.portfolio ??
      raw?.Portfolio ??
      (Array.isArray(raw?.portfolios) ? raw.portfolios[0] : undefined) ??
      (Array.isArray(raw?.Portfolios) ? raw.Portfolios[0] : undefined) ??
      raw;

    const br =
      pick<any[]>(candidate, 'brazilianStockSummaries', 'BrazilianStockSummaries') ??
      pick<any[]>(candidate, 'brazilianStocks', 'BrazilianStocks') ??
      [];

    const us = pick<any[]>(candidate, 'americanStockSummaries', 'AmericanStockSummaries', []) ?? [];
    const fi = pick<any[]>(candidate, 'fixedIncomeSummaries', 'FixedIncomeSummaries', []) ?? [];
    const earn = pick<any[]>(candidate, 'earningSummaries', 'EarningSummaries', []) ?? [];

    const brazilianStockSummaries: AssetLedgerResponse[] = Array.isArray(br)
      ? br.map(normalizeAsset)
      : [];

    const americanStockSummaries: AssetLedgerResponse[] = Array.isArray(us)
      ? us.map(normalizeAsset)
      : [];

    const fixedIncomeSummaries: AssetLedgerResponse[] = Array.isArray(fi)
      ? fi.map(normalizeAsset)
      : [];

    const normalized: PortfolioResponse = {
      brazilianStockSummaries,
      americanStockSummaries,
      fixedIncomeSummaries,
      earningSummaries: Array.isArray(earn) ? earn : [],
      totalInvestedValue: num(pick(candidate, 'totalInvestedValue', 'TotalInvestedValue', 0)),
      totalWeightedProfitability: num(
        pick(candidate, 'totalWeightedProfitability', 'TotalWeightedProfitability', 0)
      ),
      currentValue: num(pick(candidate, 'currentValue', 'CurrentValue', 0)),
      totalEarnings: num(pick(candidate, 'totalEarnings', 'TotalEarnings', 0)),
      totalInvestedPerAsset: pick(candidate, 'totalInvestedPerAsset', 'TotalInvestedPerAsset', undefined),
      totalInvestedPerCurrency: pick(candidate, 'totalInvestedPerCurrency', 'TotalInvestedPerCurrency', undefined),
      snapshots: pick(candidate, 'snapshots', 'Snapshots', undefined),
      portfolioPreference: pick(candidate, 'portfolioPreference', 'PortfolioPreference', undefined),
      strategyAndGoals: pick(candidate, 'strategyAndGoals', 'StrategyAndGoals', undefined),
      financialMetrics: pick(candidate, 'financialMetrics', 'FinancialMetrics', undefined),
      firstInvestmentDate: pick(candidate, 'firstInvestmentDate', 'FirstInvestmentDate', null),
    };

    return normalized;
  },

  /** POST .../portfolio */
  async createPortfolio(input: CreatePortfolioRequest) {
    const body = {
      portfolioId: input.portfolioId,
      name: input.name,
      tags: input.tags,
      description: input.description,
      favoriteCurrency: input.favoriteCurrency,
      ownerId: UserService.ownerId,
    };
    const res = await AxiosInstance.post(`${ROOT}`, body, {
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    });
    return res.data as PortfolioResponse;
  },

  /**
   * GET .../portfolio/asset/brazilian-stock/events?PortfolioId=&AssetTicker=
   */
  async getBrazilianStockEvents(portfolioId: string, ticker: string): Promise<AssetEvent[] | null> {
    ensureGuid(portfolioId, 'PortfolioId');
    try {
      const res = await AxiosInstance.get(`${ROOT}/asset/brazilian-stock/events`, {
        params: { PortfolioId: portfolioId, AssetTicker: ticker },
      });
      const data = res?.data ?? [];
      const arr = Array.isArray(data) ? data : [];
      return arr.map(normalizeAssetEvent);
    } catch (e) {
      console.error('Error fetching BR stock events:', e);
      return null;
    }
  },

  /** GET .../portfolio/asset/brazilian-stock?PortfolioId= (optional convenience) */
  async listBrazilianStocks(portfolioId: string): Promise<BrazilianStockPosition[]> {
    ensureGuid(portfolioId, 'PortfolioId');
    const res = await AxiosInstance.get(`${ROOT}/asset/brazilian-stock`, {
      params: { PortfolioId: portfolioId },
      headers: { Accept: 'application/json' },
    });
    const raw = res?.data ?? {};
    const assets = raw?.assets ?? raw?.Assets ?? (Array.isArray(raw) ? raw : []);
    return Array.isArray(assets) ? assets.map(normalizeBrPosition) : [];
  },

  /** (server-side Excel) POST .../portfolio/asset/import (File, OwnerId, PortfolioId) */
  async importAssetLedger(portfolioId: string, file: File) {
    ensureGuid(portfolioId, 'PortfolioId');
    ensureGuid(UserService.ownerId, 'OwnerId');

    const form = new FormData();
    form.append('File', file, file.name);
    form.append('PortfolioId', portfolioId);
    form.append('OwnerId', UserService.ownerId);

    const res = await AxiosInstance.post(`${ROOT}/asset/import`, form, {
      transformRequest: (d) => d,
      headers: { 'Content-Type': undefined as any },
    });
    return res.data;
  },

  /** (server-side Excel) POST .../portfolio/event/import (File, OwnerId, PortfolioId) */
  async importEvents(portfolioId: string, file: File) {
    ensureGuid(portfolioId, 'PortfolioId');
    ensureGuid(UserService.ownerId, 'OwnerId');

    const form = new FormData();
    form.append('File', file, file.name);
    form.append('PortfolioId', portfolioId);
    form.append('OwnerId', UserService.ownerId);

    const res = await AxiosInstance.post(`${ROOT}/event/import`, form, {
      transformRequest: (d) => d,
      headers: { 'Content-Type': undefined as any },
    });
    return res.data;
  },

  /* ------------------------- Client-side parsed import helpers ------------------------- */

  /** Build a valid stock-bonus ledger row (broker + price > 0 enforced; integer qty) */
  toBonusLedger(row: B3ParsedRow, portfolioId: string): AddBrazilianStockLedgerRequest {
    return {
      portfolioId,
      name: 'Brazilian Stock',
      ticker: row.rawTicker || row.produto,
      broker: 'BVMF',        // required by backend
      exchange: 'B3',
      eventDate: `${row.data}T00:00:00Z`,
      purchasePrice: computePositivePrice(row),
      quantity: Math.trunc(Number(row.quantidade) || 0), // equities: integer
      eventType: 'BONUS',
    };
  },

  /** Bulk helper for stock ledger inserts (used by transactions import) */
  async addBrazilianStocksBulk(
    portfolioId: string,
    rows: Omit<AddBrazilianStockLedgerRequest, 'portfolioId'>[],
    concurrency = 4
  ): Promise<{
    ok: AddBrazilianStockLedgerResponse[];
    fail: { row: Omit<AddBrazilianStockLedgerRequest, 'portfolioId'>; error: unknown }[];
  }> {
    ensureGuid(portfolioId, 'PortfolioId');
    const bodies = rows.map((r) => ({ ...r, portfolioId }));
    const { ok, fail } = await bulkMap(bodies, postBrazilianStockLedger, concurrency);
    return {
      ok,
      fail: fail.map(f => ({ row: { ...(f.item as any), portfolioId: undefined as never }, error: f.error })),
    };
  },

  /**
   * High-level importer (client-side parsed B3 events):
   *  - fixedIncomeRows  -> POST /asset/fixed-income  **AND**  POST /asset/brazilian-stock/events
   *  - bonusRows        -> POST /asset/brazilian-stock   (broker=BVMF, price>0, integer qty)
   *  - otherRows        -> POST /asset/brazilian-stock/events
   */
  async importParsedB3Events(
    portfolioId: string,
    parsed: B3Parsed,
    options?: { concurrency?: number }
  ): Promise<{
    bonusCount: number;
    otherCount: number;
    fixedIncomeCount: number;
    ok: number;
    fail: number;
    errors: string[];
  }> {
    ensureGuid(portfolioId, 'PortfolioId');
    const concurrency = options?.concurrency ?? 4;

    const bonusRows = Array.isArray(parsed?.bonusRows) ? parsed.bonusRows : [];
    const otherRows = Array.isArray(parsed?.otherRows) ? parsed.otherRows : [];
    const fixedRows = Array.isArray(parsed?.fixedIncomeRows) ? parsed.fixedIncomeRows : [];
    const errors: string[] = Array.isArray(parsed?.errors) ? parsed.errors.slice() : [];

    // 1) Fixed income — send asset AND an event ledger row
    const fiBodies: AddFixedIncomeRequest[] = fixedRows.map((r: ParserB3Row) =>
      toFixedIncomeRequest(portfolioId, r)
    );
    const fiRes = await bulkMap(fiBodies, postFixedIncome, concurrency);

    const fiEventBodies: AddTransactionLedgerRequest[] = fixedRows.map(
      (r): AddTransactionLedgerRequest => ({
        portfolioId,
        transactionType: 'B3_EVENT',
        transactionDate: `${r.data}T00:00:00Z`,
        operationType: r.tipo, // e.g., "COMPRA / VENDA", "APLICACAO", "Compra"
        // keep product close to original so you can see FI id in the ledger:
        product: r.produto?.replace(/\s+/g, '') || r.rawTicker || '',
        institution: r.instituicao || 'B3',
        quantity: r.quantidade,                // FI: fractional allowed
        unitPrice: r.precoUnitario ?? 0,
        operationValue: r.valorOperacao ?? 0,
        taxRate: 0,
        currency: 'BRL',
        source: 'Brazilian stock',
      })
    );
    const fiEvRes = await bulkMap(fiEventBodies, postTransactionLedger, concurrency);

    // 2) Bonuses (equity)
    const bonusBodies = bonusRows.map((r) => this.toBonusLedger(r, portfolioId));
    const bonusRes = await bulkMap(bonusBodies, postBrazilianStockLedger, concurrency);

    // 3) Other equity events (equity quantities as int)
    const evBodies = otherRows.map(
      (r): AddTransactionLedgerRequest => ({
        portfolioId,
        transactionType: 'B3_EVENT',
        transactionDate: `${r.data}T00:00:00Z`,
        operationType: r.movimentacao,
        product: r.rawTicker || r.produto || '',
        institution: r.instituicao || 'B3',
        quantity: Math.trunc(Number(r.quantidade) || 0),
        unitPrice: r.precoUnitario ?? 0,
        operationValue: r.valorOperacao ?? 0,
        taxRate: 0,
        currency: 'BRL',
        source: 'Brazilian stock',
      })
    );
    const evRes = await bulkMap(evBodies, postTransactionLedger, concurrency);

    const ok = fiRes.ok.length + fiEvRes.ok.length + bonusRes.ok.length + evRes.ok.length;
    const fail = fiRes.fail.length + fiEvRes.fail.length + bonusRes.fail.length + evRes.fail.length;

    // readable notes (optional)
    errors.push(
      ...fiRes.fail.map(() => `FIXED-INCOME asset failed`),
      ...fiEvRes.fail.map(f => `FI-EVENT ${(f.item as any)?.product ?? ''} failed`),
      ...bonusRes.fail.map(f => `BONUS ${(f.item as any)?.ticker ?? ''} failed`),
      ...evRes.fail.map(f => `EVENT ${(f.item as any)?.product ?? ''} failed`)
    );

    return {
      bonusCount: bonusRows.length,
      otherCount: otherRows.length,
      fixedIncomeCount: fixedRows.length,
      ok,
      fail,
      errors,
    };
  },

  /**
   * GET .../portfolio/historical-value - Get portfolio value over time for growth chart
   */
  async getHistoricalValue(
    portfolioId: string,
    fromDate: Date,
    toDate: Date,
    period: 'month' | 'week' = 'month'
  ): Promise<PortfolioHistoricalValueResponse | null> {
    ensureGuid(portfolioId, 'PortfolioId');
    try {
      const res = await AxiosInstance.get(`${ROOT}/historical-value`, {
        params: {
          PortfolioId: portfolioId,
          FromDate: fromDate.toISOString(),
          ToDate: toDate.toISOString(),
          Period: period,
        },
        headers: { Accept: 'application/json' },
      });
      return res.data as PortfolioHistoricalValueResponse;
    } catch (e) {
      console.error('[PortfolioService] getHistoricalValue error:', e);
      return null;
    }
  },

  /**
   * POST .../portfolio/asset/move - Move an asset (all ledger entries, earnings, transactions)
   * from one portfolio to another.
   */
  async moveAsset(request: MoveAssetRequest): Promise<MoveAssetResponse> {
    ensureGuid(request.sourcePortfolioId, 'SourcePortfolioId');
    ensureGuid(request.targetPortfolioId, 'TargetPortfolioId');

    if (!request.assetIdentifier?.trim()) {
      throw new Error('AssetIdentifier is required');
    }

    try {
      const res = await AxiosInstance.post(`${ROOT}/asset/move`, request, {
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      });
      return res.data as MoveAssetResponse;
    } catch (e: any) {
      console.error('[PortfolioService] moveAsset error:', e);
      throw new Error(e?.response?.data?.message || e?.message || 'Failed to move asset');
    }
  },

  /**
   * PUT .../portfolio - Update portfolio metadata (name, tags, description)
   */
  async updatePortfolio(request: UpdatePortfolioRequest): Promise<UpdatePortfolioResponse> {
    ensureGuid(request.portfolioId, 'PortfolioId');

    const body = {
      PortfolioId: request.portfolioId,
      OwnerId: UserService.ownerId,
      Name: request.name,
      Tags: request.tags,
      Description: request.description,
    };

    try {
      const res = await AxiosInstance.put(`${ROOT}`, body, {
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      });
      const data = res.data ?? {};
      return {
        id: String(data.id ?? data.Id ?? request.portfolioId),
        name: String(data.name ?? data.Name ?? ''),
        tags: String(data.tags ?? data.Tags ?? ''),
        description: String(data.description ?? data.Description ?? ''),
        success: Boolean(data.success ?? data.Success ?? true),
      };
    } catch (e: any) {
      console.error('[PortfolioService] updatePortfolio error:', e);
      throw new Error(e?.response?.data?.message || e?.response?.data?.detail || e?.message || 'Failed to update portfolio');
    }
  },

  /**
   * PUT .../portfolio/asset/brazilian-stock/{id} - Update a Brazilian stock ledger entry (e.g., BONUS price)
   */
  async updateBrazilianStockLedger(
    id: string,
    portfolioId: string,
    purchasePrice: number
  ): Promise<UpdateBrazilianStockLedgerResponse> {
    ensureGuid(id, 'Id');
    ensureGuid(portfolioId, 'PortfolioId');

    const body = {
      id,
      portfolioId,
      purchasePrice,
    };

    try {
      const res = await AxiosInstance.put(`${ROOT}/asset/brazilian-stock/${id}`, body, {
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      });
      const data = res.data ?? {};
      return {
        id: String(data.id ?? data.Id ?? id),
        ticker: String(data.ticker ?? data.Ticker ?? ''),
        purchasePrice: num(data.purchasePrice ?? data.PurchasePrice ?? 0),
        success: Boolean(data.success ?? data.Success ?? true),
        message: data.message ?? data.Message ?? undefined,
      };
    } catch (e: any) {
      console.error('[PortfolioService] updateBrazilianStockLedger error:', e);
      throw new Error(e?.response?.data?.message || e?.response?.data?.detail || e?.message || 'Failed to update stock ledger entry');
    }
  },
};
