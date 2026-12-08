import { describe, expect, it } from "vitest";
import {
  CALCULATOR_OPTIONS,
  convertAmount,
  getCalculatorRate,
} from "../src/lib/calculator";
import type { RatesMap } from "../src/types";

const REF = "2026-12-08T17:00:00.000Z";

const rates: RatesMap = {
  officialUsd: {
    ask: 936.9604,
    bid: 936.9604,
    mid: 936.9604,
    asOf: "2026-12-08T04:00:00.000Z",
    fetchedAt: REF,
    source: "dolarapi",
    status: "fresh",
  },
  officialEur: {
    ask: 1017.39845034,
    bid: 1017.39845034,
    mid: 1017.39845034,
    asOf: "2026-12-08T04:00:00.000Z",
    fetchedAt: REF,
    source: "dolarapi",
    status: "fresh",
  },
  parallel: {
    ask: 1084,
    bid: 1087,
    mid: 1085.5,
    asOf: REF,
    fetchedAt: REF,
    source: "criptoya",
    status: "fresh",
  },
};

describe("CALCULATOR_OPTIONS", () => {
  it("expone exactamente las tres tasas de la app", () => {
    expect(CALCULATOR_OPTIONS.map((option) => option.label)).toEqual([
      "USD BCV",
      "EUR BCV",
      "Paralelo",
    ]);
  });
});

describe("getCalculatorRate", () => {
  it("lee el ask de la tasa seleccionada", () => {
    expect(getCalculatorRate(rates, "officialUsd")).toBe(936.9604);
    expect(getCalculatorRate(rates, "officialEur")).toBe(1017.39845034);
    expect(getCalculatorRate(rates, "parallel")).toBe(1084);
  });

  it("devuelve null si no hay tasas o la tasa es inválida", () => {
    expect(getCalculatorRate(null, "officialUsd")).toBeNull();
    expect(
      getCalculatorRate(
        { ...rates, parallel: { ...rates.parallel, ask: null } },
        "parallel",
      ),
    ).toBeNull();
    expect(
      getCalculatorRate(
        { ...rates, parallel: { ...rates.parallel, ask: 0 } },
        "parallel",
      ),
    ).toBeNull();
  });
});

describe("convertAmount", () => {
  it("convierte divisa a bolívares", () => {
    expect(convertAmount(3.5, 936.9604, "divisa-to-ves")).toBeCloseTo(3279.3614, 4);
    expect(convertAmount(3.5, 1084, "divisa-to-ves")).toBe(3794);
  });

  it("convierte bolívares a divisa", () => {
    expect(convertAmount(3500, 936.9604, "ves-to-divisa")).toBeCloseTo(3.73548, 4);
  });

  it("nunca produce NaN ni Infinity", () => {
    expect(convertAmount(null, 936.96, "divisa-to-ves")).toBeNull();
    expect(convertAmount(3.5, null, "divisa-to-ves")).toBeNull();
    expect(convertAmount(3.5, 0, "divisa-to-ves")).toBeNull();
    expect(convertAmount(-1, 936.96, "divisa-to-ves")).toBeNull();
    expect(convertAmount(Number.NaN, 936.96, "divisa-to-ves")).toBeNull();
  });
});
