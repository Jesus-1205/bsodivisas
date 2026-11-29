export type RateSource = "dolarapi" | "criptoya";
export type RateStatus = "fresh" | "stale" | "unavailable";
export type RateKind = "official" | "parallel";

export interface ParsedQuote {
  ask: number;
  bid: number | null;
  mid: number | null;
  asOf: string | null;
}

export interface StoredRate {
  ask: number | null;
  bid: number | null;
  mid: number | null;
  asOf: string | null;
  fetchedAt: string | null;
  source: RateSource | null;
}

export interface RateQuote extends StoredRate {
  status: RateStatus;
}

export interface Snapshot {
  version: 1;
  savedAt: string;
  rates: {
    officialUsd: StoredRate;
    officialEur: StoredRate;
    parallel: StoredRate;
  };
}

export interface RatesResponse {
  generatedAt: string;
  base: "VES";
  rates: {
    officialUsd: RateQuote;
    officialEur: RateQuote;
    parallel: RateQuote;
  };
  meta: { cached: boolean; degraded: boolean };
}

export interface ErrorResponse {
  error: { code: "RATES_UNAVAILABLE"; message: string };
}

export interface KVStore {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}
