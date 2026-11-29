import { RATES_STORAGE_KEY, RATES_STORAGE_VERSION } from "../config";
import { isValidPositiveRate } from "./parse";
import type { RateQuote, RatesResponse, RateStatus, StoredRatesEntry } from "../types";

function sanitizeRateQuote(raw: unknown): RateQuote {
  const fallback: RateQuote = {
    ask: null,
    bid: null,
    mid: null,
    asOf: null,
    fetchedAt: null,
    source: null,
    status: "unavailable",
  };

  if (!raw || typeof raw !== "object") return fallback;
  const obj = raw as Record<string, unknown>;

  const ask = isValidPositiveRate(obj.ask) ? obj.ask : null;
  if (ask === null) {
    return { ...fallback, status: "unavailable" };
  }

  const bid = isValidPositiveRate(obj.bid) ? obj.bid : null;
  const mid = isValidPositiveRate(obj.mid) ? obj.mid : bid !== null ? (ask + bid) / 2 : null;
  const asOf = typeof obj.asOf === "string" ? obj.asOf : null;
  const fetchedAt = typeof obj.fetchedAt === "string" ? obj.fetchedAt : null;
  const source = obj.source === "dolarapi" || obj.source === "criptoya" ? obj.source : null;
  const rawStatus = obj.status;
  const status: RateStatus =
    rawStatus === "fresh" || rawStatus === "stale" || rawStatus === "unavailable" ? rawStatus : "fresh";

  return { ask, bid, mid, asOf, fetchedAt, source, status };
}

export function sanitizeRatesResponse(raw: unknown): RatesResponse | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  if (obj.base !== "VES" || typeof obj.generatedAt !== "string") return null;
  if (!obj.rates || typeof obj.rates !== "object") return null;

  const ratesObj = obj.rates as Record<string, unknown>;
  const officialUsd = sanitizeRateQuote(ratesObj.officialUsd);
  const officialEur = sanitizeRateQuote(ratesObj.officialEur);
  const parallel = sanitizeRateQuote(ratesObj.parallel);

  // If all are unavailable, invalid
  if (officialUsd.status === "unavailable" && officialEur.status === "unavailable" && parallel.status === "unavailable") {
    return null;
  }

  const metaObj = obj.meta && typeof obj.meta === "object" ? (obj.meta as Record<string, unknown>) : {};
  const cached = Boolean(metaObj.cached);
  const degraded = Boolean(metaObj.degraded) || officialUsd.status !== "fresh" || officialEur.status !== "fresh" || parallel.status !== "fresh";

  return {
    generatedAt: obj.generatedAt,
    base: "VES",
    rates: { officialUsd, officialEur, parallel },
    meta: { cached, degraded },
  };
}

export function loadStoredRates(storage: Storage = localStorage): StoredRatesEntry | null {
  try {
    const rawStr = storage.getItem(RATES_STORAGE_KEY);
    if (!rawStr) return null;
    const parsed = JSON.parse(rawStr);
    if (!parsed || typeof parsed !== "object") return null;
    const entry = parsed as Record<string, unknown>;
    if (entry.version !== RATES_STORAGE_VERSION || typeof entry.savedAt !== "string") return null;
    const response = sanitizeRatesResponse(entry.response);
    if (!response) return null;
    return {
      version: RATES_STORAGE_VERSION,
      savedAt: entry.savedAt,
      response,
    };
  } catch {
    return null;
  }
}

export function saveStoredRates(
  response: RatesResponse,
  nowIso: string,
  storage: Storage = localStorage,
): StoredRatesEntry | null {
  try {
    const entry: StoredRatesEntry = {
      version: RATES_STORAGE_VERSION,
      savedAt: nowIso,
      response,
    };
    storage.setItem(RATES_STORAGE_KEY, JSON.stringify(entry));
    return entry;
  } catch {
    return null;
  }
}
