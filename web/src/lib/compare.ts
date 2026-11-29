import type {
  CompareInput,
  CompareResult,
  EffectiveRates,
  PaymentWinner,
  RateOverrides,
  RatesMap,
} from "../types";
import { isValidPositiveRate } from "./parse";

export function resolveEffectiveRates(
  rates: RatesMap | null,
  overrides?: RateOverrides
): EffectiveRates {
  const keys: (keyof RatesMap)[] = ["officialUsd", "officialEur", "parallel"];
  const result = {} as EffectiveRates;

  for (const key of keys) {
    const override = overrides?.[key];
    if (isValidPositiveRate(override)) {
      result[key] = { value: override, isOverride: true, status: "fresh" };
    } else {
      const apiRate = rates?.[key];
      if (apiRate && isValidPositiveRate(apiRate.ask)) {
        result[key] = { value: apiRate.ask, isOverride: false, status: apiRate.status };
      } else {
        result[key] = { value: null, isOverride: false, status: "unavailable" };
      }
    }
  }
  return result;
}

export function comparePayment(
  input: CompareInput,
  effective: EffectiveRates
): CompareResult {
  if (
    input.amount === null ||
    !Number.isFinite(input.amount) ||
    input.amount <= 0
  ) {
    return { status: "empty" };
  }

  const parallelRate = effective.parallel.value;
  if (!parallelRate) {
    return { status: "unavailable", missingRate: "parallel" };
  }

  let vesToPay: number;
  let officialRateUsed: number | null = null;
  let usedDefaultDivisaAssumption = false;

  if (input.base === "USD_BCV") {
    if (!effective.officialUsd.value) return { status: "unavailable", missingRate: "officialUsd" };
    officialRateUsed = effective.officialUsd.value;
    vesToPay = input.amount * officialRateUsed;
  } else if (input.base === "EUR_BCV") {
    if (!effective.officialEur.value) return { status: "unavailable", missingRate: "officialEur" };
    officialRateUsed = effective.officialEur.value;
    vesToPay = input.amount * officialRateUsed;
  } else {
    vesToPay = input.amount;
  }

  const parallelCostUsd = vesToPay / parallelRate;
  
  // Si no hay oferta alternativa, asumimos 1:1 en USD respecto a la base BCV original
  let divisaCostUsd: number;
  if (input.altDivisaUsd != null && input.altDivisaUsd > 0) {
    divisaCostUsd = input.altDivisaUsd;
  } else {
    usedDefaultDivisaAssumption = true;
    divisaCostUsd = input.base === "VES" ? (input.amount / (effective.officialUsd.value || parallelRate)) : input.amount;
  }

  const diff = divisaCostUsd - parallelCostUsd;
  let winner: PaymentWinner = "empate";
  
  if (Math.abs(diff) >= 0.005) {
    winner = diff >= 0.005 ? "bolivares" : "divisas";
  }

  return {
    status: "ready",
    winner,
    vesToPay,
    parallelCostUsd,
    divisaCostUsd,
    savingsUsd: Math.abs(diff),
    savingsPercent: Math.max(divisaCostUsd, parallelCostUsd) > 0 
      ? (Math.abs(diff) / Math.max(divisaCostUsd, parallelCostUsd)) * 100 
      : 0,
    officialRateUsed,
    parallelRateUsed: parallelRate,
    usedDefaultDivisaAssumption,
  };
}
