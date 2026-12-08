import { isValidPositiveRate } from "./parse";
import type { RatesMap } from "../types";

export type CalculatorRateKey = "officialUsd" | "officialEur" | "parallel";
export type CalculatorDirection = "divisa-to-ves" | "ves-to-divisa";

export interface CalculatorOption {
  key: CalculatorRateKey;
  label: string;
  currency: "USD" | "EUR";
}

export const CALCULATOR_OPTIONS: readonly CalculatorOption[] = [
  { key: "officialUsd", label: "USD BCV", currency: "USD" },
  { key: "officialEur", label: "EUR BCV", currency: "EUR" },
  { key: "parallel", label: "Paralelo", currency: "USD" },
];

export function getCalculatorRate(
  rates: RatesMap | null,
  key: CalculatorRateKey,
): number | null {
  const value = rates?.[key]?.ask;
  return isValidPositiveRate(value) ? value : null;
}

export function convertAmount(
  amount: number | null,
  rate: number | null,
  direction: CalculatorDirection,
): number | null {
  if (
    amount === null ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    rate === null ||
    !Number.isFinite(rate) ||
    rate <= 0
  ) {
    return null;
  }

  const result = direction === "divisa-to-ves" ? amount * rate : amount / rate;
  return Number.isFinite(result) ? result : null;
}
