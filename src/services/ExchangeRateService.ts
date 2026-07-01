// src/services/ExchangeRateService.ts
import axios from 'axios';

// Use a clean axios instance (no Authorization, no cookies)
const http = axios.create({
  timeout: 15000,
  headers: { Accept: 'application/json' },
  withCredentials: false,
});

// BCB PTAX (Olinda) public API
const BCB = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata';

function pad(n: number) {
  return n.toString().padStart(2, '0');
}

function toMDY(d: Date) {
  // PTAX expects MM-DD-YYYY in the query
  const mm = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  const yyyy = d.getFullYear();
  return `${mm}-${dd}-${yyyy}`;
}

async function fetchPtaxDay(date: Date): Promise<number | null> {
  try {
    const mdy = toMDY(date);
    const url =
      `${BCB}/CotacaoDolarDia(dataCotacao=@dataCotacao)` +
      `?@dataCotacao='${mdy}'&$top=100&$format=json`;

    const { data } = await http.get(url);
    const rows = data?.value ?? [];

    if (!rows.length) return null;

    const last = rows[rows.length - 1];
    const buy = Number(last.cotacaoCompra ?? last.cotacao_compra ?? 0);
    const sell = Number(last.cotacaoVenda ?? last.cotacao_venda ?? 0);

    if (buy && sell) return (buy + sell) / 2;
    return sell || buy || null;
  } catch (error: any) {
    console.warn('[ExchangeRateService] PTAX day fetch failed:', {
      date: date.toISOString().slice(0, 10),
      error: error?.message
    });
    return null;
  }
}

async function fetchPtaxPeriod(end: Date, daysBack = 7): Promise<number | null> {
  try {
    const start = new Date(end);
    start.setDate(start.getDate() - daysBack);

    const url =
      `${BCB}/CotacaoDolarPeriodo(dataInicial=@ini,dataFinalCotacao=@fim)` +
      `?@ini='${toMDY(start)}'&@fim='${toMDY(end)}'&$top=10000&$format=json`;

    const { data } = await http.get(url);
    const rows = data?.value ?? [];

    if (!rows.length) return null;

    rows.sort(
      (a: any, b: any) =>
        new Date(a.dataHoraCotacao ?? '').getTime() -
        new Date(b.dataHoraCotacao ?? '').getTime()
    );

    const last = rows[rows.length - 1];
    const buy = Number(last.cotacaoCompra ?? 0);
    const sell = Number(last.cotacaoVenda ?? 0);

    if (buy && sell) return (buy + sell) / 2;
    return sell || buy || null;
  } catch (error: any) {
    console.warn('[ExchangeRateService] PTAX period fetch failed:', {
      date: end.toISOString().slice(0, 10),
      error: error?.message
    });
    return null;
  }
}

async function fetchFrankfurter(date: Date): Promise<number | null> {
  try {
    const d = date.toISOString().slice(0, 10);
    const res = await fetch(
      `https://api.frankfurter.app/${d}?from=USD&to=BRL`,
      {
        credentials: 'omit',
        signal: AbortSignal.timeout(10000)
      }
    );

    if (!res.ok) {
      console.warn('[ExchangeRateService] Frankfurter returned status:', res.status);
      return null;
    }

    const json = await res.json();
    const rate = Number(json?.rates?.BRL);

    return Number.isFinite(rate) && rate > 0 ? rate : null;
  } catch (error: any) {
    console.warn('[ExchangeRateService] Frankfurter fetch failed:', {
      date: date.toISOString().slice(0, 10),
      error: error?.message
    });
    return null;
  }
}

async function fetchAwesomeApi(date: Date): Promise<number | null> {
  try {
    // AwesomeAPI - Brazilian free API, very reliable
    const timestamp = Math.floor(date.getTime() / 1000);
    const res = await fetch(
      `https://economia.awesomeapi.com.br/json/daily/USD-BRL/?start_date=${timestamp}&end_date=${timestamp}`,
      {
        credentials: 'omit',
        signal: AbortSignal.timeout(10000)
      }
    );

    if (!res.ok) return null;

    const json = await res.json();
    const rates = Array.isArray(json) ? json : [];

    if (rates.length > 0) {
      const rate = Number(rates[0]?.high ?? rates[0]?.bid);
      return Number.isFinite(rate) && rate > 0 ? rate : null;
    }

    return null;
  } catch (error: any) {
    console.warn('[ExchangeRateService] AwesomeAPI fetch failed:', {
      date: date.toISOString().slice(0, 10),
      error: error?.message
    });
    return null;
  }
}

// Simple in-memory per-day cache to avoid spamming public APIs during a session
const cache = new Map<string, number>();

export const ExchangeRateService = {
  /**
   * USD→BRL for the given date:
   * 1) PTAX day (official BCB rate)
   * 2) PTAX last business days (7d window)
   * 3) Frankfurter API (European Central Bank data)
   * 4) AwesomeAPI (Brazilian aggregator)
   */
  async usdToBrlOn(date: Date): Promise<number | null> {
    const key = date.toISOString().slice(0, 10);

    // Check cache first
    if (cache.has(key)) {
      return cache.get(key)!;
    }

    // Try PTAX day (most accurate for Brazilian market)
    const dRate = await fetchPtaxDay(date);
    if (dRate) {
      cache.set(key, dRate);
      return dRate;
    }

    // Try PTAX period (finds nearest business day)
    const pRate = await fetchPtaxPeriod(date, 7);
    if (pRate) {
      cache.set(key, pRate);
      return pRate;
    }

    // Try Frankfurter (reliable European data)
    const fRate = await fetchFrankfurter(date);
    if (fRate) {
      cache.set(key, fRate);
      return fRate;
    }

    // Try AwesomeAPI (Brazilian backup)
    const aRate = await fetchAwesomeApi(date);
    if (aRate) {
      cache.set(key, aRate);
      return aRate;
    }

    console.error('[ExchangeRateService] All sources failed for date:', key);
    return null;
  },

  /**
   * Clear the cache (useful for testing or force refresh)
   */
  clearCache(): void {
    cache.clear();
  },

  /**
   * Get cached rate without fetching (returns undefined if not cached)
   */
  getCached(date: Date): number | undefined {
    const key = date.toISOString().slice(0, 10);
    return cache.get(key);
  }
};
