import { describe, expect, it } from "vitest";
import { comparePayment, resolveEffectiveRates } from "../src/lib/compare";
import type { RatesMap } from "../src/types";

const mockRates: RatesMap = {
  officialUsd: {
    ask: 926.3592,
    bid: 926.3592,
    mid: 926.3592,
    asOf: "2026-11-27T04:00:00.000Z",
    fetchedAt: "2026-11-29T20:00:00.000Z",
    source: "dolarapi",
    status: "fresh",
  },
  officialEur: {
    ask: 1016.86449384,
    bid: 1016.86449384,
    mid: 1016.86449384,
    asOf: "2026-11-27T04:00:00.000Z",
    fetchedAt: "2026-11-29T20:00:00.000Z",
    source: "dolarapi",
    status: "fresh",
  },
  parallel: {
    ask: 1084,
    bid: 1088.301,
    mid: 1086.1505,
    asOf: "2026-11-29T21:58:05.000Z",
    fetchedAt: "2026-11-29T21:59:03.859Z",
    source: "criptoya",
    status: "fresh",
  },
};

describe("resolveEffectiveRates", () => {
  it("utiliza tasas de la API por defecto y aplica overrides válidos", () => {
    const effective = resolveEffectiveRates(mockRates, { parallel: 1086.1505 });
    expect(effective.officialUsd.value).toBe(926.3592);
    expect(effective.officialUsd.isOverride).toBe(false);
    expect(effective.parallel.value).toBe(1086.1505);
    expect(effective.parallel.isOverride).toBe(true);
  });
});

describe("comparePayment motor matemático", () => {
  const effective = resolveEffectiveRates(mockRates);

  it("Caso 1: $100 USD BCV -> Bolívares conviene con ahorro de ~$14.54", () => {
    const result = comparePayment({ base: "USD_BCV", amount: 100 }, effective);
    if (result.status !== "ready") throw new Error("expected ready");

    expect(result.winner).toBe("bolivares");
    expect(result.vesToPay).toBeCloseTo(92635.92, 2);
    expect(result.parallelCostUsd).toBeCloseTo(85.4575, 2);
    expect(result.divisaCostUsd).toBe(100);
    expect(result.savingsUsd).toBeCloseTo(14.5425, 2);
    expect(result.savingsPercent).toBeCloseTo(14.5425, 2);
  });

  it("Caso 1 paramétrico con paralelo mid = 1086.1505", () => {
    const custom = resolveEffectiveRates(mockRates, { parallel: 1086.1505 });
    const result = comparePayment({ base: "USD_BCV", amount: 100 }, custom);
    if (result.status !== "ready") throw new Error("expected ready");

    expect(result.winner).toBe("bolivares");
    expect(result.parallelCostUsd).toBeCloseTo(85.2883, 2);
    expect(result.savingsUsd).toBeCloseTo(14.7117, 2);
  });

  it("Caso 2: $24 USD BCV vs $20 en divisa -> Divisas conviene con ahorro de ~$0.51", () => {
    const result = comparePayment({ base: "USD_BCV", amount: 24, altDivisaUsd: 20 }, effective);
    if (result.status !== "ready") throw new Error("expected ready");

    expect(result.winner).toBe("divisas");
    expect(result.divisaCostUsd).toBe(20);
    expect(result.parallelCostUsd).toBeCloseTo(20.5098, 2);
    expect(result.savingsUsd).toBeCloseTo(0.5098, 2);
  });

  it("Caso 3: $45 USD BCV vs $40 en divisa -> Bolívares conviene con ahorro de ~$1.54", () => {
    const result = comparePayment({ base: "USD_BCV", amount: 45, altDivisaUsd: 40 }, effective);
    if (result.status !== "ready") throw new Error("expected ready");

    expect(result.winner).toBe("bolivares");
    expect(result.divisaCostUsd).toBe(40);
    expect(result.parallelCostUsd).toBeCloseTo(38.4559, 2);
    expect(result.savingsUsd).toBeCloseTo(1.5441, 2);
  });

  it("Maneja bases EUR_BCV y VES correctamente", () => {
    const eurResult = comparePayment({ base: "EUR_BCV", amount: 100 }, effective);
    if (eurResult.status !== "ready") throw new Error("expected ready");
    expect(eurResult.vesToPay).toBeCloseTo(101686.45, 2);
    expect(eurResult.winner).toBe("bolivares");

    const vesResult = comparePayment({ base: "VES", amount: 50000 }, effective);
    if (vesResult.status !== "ready") throw new Error("expected ready");
    expect(vesResult.vesToPay).toBe(50000);
    expect(vesResult.usedDefaultDivisaAssumption).toBe(true);
  });

  it("Devuelve empty ante montos vacíos o inválidos y unavailable si falta tasa requerida", () => {
    expect(comparePayment({ base: "USD_BCV", amount: null }, effective)).toEqual({ status: "empty" });
    expect(comparePayment({ base: "USD_BCV", amount: 0 }, effective)).toEqual({ status: "empty" });
    expect(comparePayment({ base: "USD_BCV", amount: -10 }, effective)).toEqual({ status: "empty" });

    const degraded: RatesMap = {
      ...mockRates,
      officialUsd: { ...mockRates.officialUsd, ask: null, status: "unavailable" },
    };
    const badEffective = resolveEffectiveRates(degraded);
    expect(comparePayment({ base: "USD_BCV", amount: 100 }, badEffective)).toEqual({
      status: "unavailable",
      missingRate: "officialUsd",
    });
  });
});
