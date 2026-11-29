import {
  OFFICIAL_REFRESH_MS,
  OFFICIAL_STALE_MS,
  PARALLEL_REFRESH_MS,
  PARALLEL_STALE_MS,
} from "../config";
import { readSnapshot, writeSnapshot } from "../kv/snapshot";
import { fetchParallelCriptoYa } from "../sources/criptoya";
import { fetchOfficial, fetchParallelDolarApi } from "../sources/dolarapi";
import type {
  ErrorResponse,
  KVStore,
  ParsedQuote,
  RateKind,
  RateQuote,
  RateSource,
  RatesResponse,
  Snapshot,
  StoredRate,
} from "../types";

export interface RatesDeps {
  kv: KVStore;
  fetchFn?: typeof fetch;
  now?: () => number;
}

export type RatesResult = { ok: true; body: RatesResponse } | { ok: false; body: ErrorResponse };

export interface RatesService {
  getRates(deps: RatesDeps): Promise<RatesResult>;
}

function isDue(rate: StoredRate, nowMs: number, refreshMs: number): boolean {
  if (!rate.fetchedAt) return true;
  const fetchedMs = Date.parse(rate.fetchedAt);
  return !Number.isFinite(fetchedMs) || nowMs - fetchedMs >= refreshMs;
}

function applyQuote(quote: ParsedQuote, source: RateSource, fetchedAt: string): StoredRate {
  return { ...quote, fetchedAt, source };
}

function toRateQuote(rate: StoredRate, nowMs: number, kind: RateKind): RateQuote {
  const staleMs = kind === "official" ? OFFICIAL_STALE_MS : PARALLEL_STALE_MS;
  const fetchedMs = rate.fetchedAt ? Date.parse(rate.fetchedAt) : Number.NaN;
  const status =
    rate.ask === null
      ? "unavailable"
      : !Number.isFinite(fetchedMs) || nowMs - fetchedMs > staleMs
        ? "stale"
        : "fresh";
  return { ...rate, status };
}

async function runGetRates(deps: RatesDeps): Promise<RatesResult> {
  const fetchFn = deps.fetchFn ?? fetch;
  const nowMs = (deps.now ?? Date.now)();
  const nowIso = new Date(nowMs).toISOString();
  const snapshot = await readSnapshot(deps.kv, nowIso);

  const officialDue =
    isDue(snapshot.rates.officialUsd, nowMs, OFFICIAL_REFRESH_MS) ||
    isDue(snapshot.rates.officialEur, nowMs, OFFICIAL_REFRESH_MS);
  const parallelDue = isDue(snapshot.rates.parallel, nowMs, PARALLEL_REFRESH_MS);

  const officialPromise: Promise<{ usd: ParsedQuote | null; eur: ParsedQuote | null } | null> = officialDue
    ? fetchOfficial(fetchFn)
    : Promise.resolve(null);
  const criptoPromise: Promise<ParsedQuote | null> = parallelDue
    ? fetchParallelCriptoYa(fetchFn)
    : Promise.resolve(null);
  const dolarPromise: Promise<ParsedQuote | null> = parallelDue
    ? fetchParallelDolarApi(fetchFn)
    : Promise.resolve(null);

  const [official, cripto, dolar] = await Promise.allSettled([
    officialPromise,
    criptoPromise,
    dolarPromise,
  ] as const);

  const rates = { ...snapshot.rates };
  let updated = false;

  const officialResult = official.status === "fulfilled" ? official.value : null;
  if (officialDue && officialResult) {
    if (officialResult.usd) {
      rates.officialUsd = applyQuote(officialResult.usd, "dolarapi", nowIso);
      updated = true;
    }
    if (officialResult.eur) {
      rates.officialEur = applyQuote(officialResult.eur, "dolarapi", nowIso);
      updated = true;
    }
  }

  if (parallelDue) {
    const criptoQuote = cripto.status === "fulfilled" ? cripto.value : null;
    const dolarQuote = dolar.status === "fulfilled" ? dolar.value : null;
    if (criptoQuote) {
      rates.parallel = applyQuote(criptoQuote, "criptoya", nowIso);
      updated = true;
    } else if (dolarQuote) {
      rates.parallel = applyQuote(dolarQuote, "dolarapi", nowIso);
      updated = true;
    }
  }

  if (updated) {
    const next: Snapshot = { version: 1, savedAt: nowIso, rates };
    const saved = await writeSnapshot(deps.kv, next);
    if (!saved) console.error("Failed to persist rates snapshot");
  }

  const quotes = {
    officialUsd: toRateQuote(rates.officialUsd, nowMs, "official"),
    officialEur: toRateQuote(rates.officialEur, nowMs, "official"),
    parallel: toRateQuote(rates.parallel, nowMs, "parallel"),
  };

  if (Object.values(quotes).every((quote) => quote.status === "unavailable")) {
    return {
      ok: false,
      body: { error: { code: "RATES_UNAVAILABLE", message: "No hay tasas disponibles." } },
    };
  }

  return {
    ok: true,
    body: {
      generatedAt: nowIso,
      base: "VES",
      rates: quotes,
      meta: {
        cached: !updated,
        degraded: Object.values(quotes).some((quote) => quote.status !== "fresh"),
      },
    },
  };
}

export function createRatesService(): RatesService {
  let inFlight: Promise<RatesResult> | null = null;

  return {
    getRates(deps: RatesDeps): Promise<RatesResult> {
      if (inFlight) return inFlight;
      inFlight = runGetRates(deps).finally(() => {
        inFlight = null;
      });
      return inFlight;
    },
  };
}
