export type RateSource = "dolarapi" | "criptoya";
export type RateStatus = "fresh" | "stale" | "unavailable";

export interface RateQuote {
  ask: number | null;
  bid: number | null;
  mid: number | null;
  asOf: string | null;
  fetchedAt: string | null;
  source: RateSource | null;
  status: RateStatus;
}

export interface RatesMap {
  officialUsd: RateQuote;
  officialEur: RateQuote;
  parallel: RateQuote;
}

export interface RatesResponse {
  generatedAt: string;
  base: "VES";
  rates: RatesMap;
  meta: { cached: boolean; degraded: boolean };
}

export type BaseCurrency = "USD_BCV" | "EUR_BCV" | "VES";
export type RateKey = "officialUsd" | "officialEur" | "parallel";
export type RateOverrides = Partial<Record<RateKey, number | null>>;

export interface EffectiveRate {
  value: number | null;
  isOverride: boolean;
  status: RateStatus;
}

export type EffectiveRates = Record<RateKey, EffectiveRate>;

export interface CompareInput {
  base: BaseCurrency;
  amount: number | null;
  altDivisaUsd?: number | null;
}

export type PaymentWinner = "bolivares" | "divisas" | "empate";

export type CompareResult =
  | { status: "empty" }
  | { status: "unavailable"; missingRate: "officialUsd" | "officialEur" | "parallel" }
  | {
      status: "ready";
      winner: PaymentWinner;
      vesToPay: number;
      parallelCostUsd: number;
      divisaCostUsd: number;
      savingsUsd: number;
      savingsPercent: number;
      officialRateUsed: number | null;
      parallelRateUsed: number;
      usedDefaultDivisaAssumption: boolean;
    };

export interface StoredRatesEntry {
  version: 1;
  savedAt: string;
  response: RatesResponse;
}

export type DataState = "loading" | "live" | "cached" | "degraded" | "offline" | "error";
