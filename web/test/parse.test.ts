import { describe, expect, it } from "vitest";
import { isValidPositiveRate, parseDecimalInput, parseVenezuelanAmount } from "../src/lib/parse";

describe("parseDecimalInput", () => {
  it("acepta enteros, decimales con punto o coma y cero", () => {
    expect(parseDecimalInput("100")).toBe(100);
    expect(parseDecimalInput(" 24,50 ")).toBe(24.5);
    expect(parseDecimalInput("24.5")).toBe(24.5);
    expect(parseDecimalInput(",5")).toBe(0.5);
    expect(parseDecimalInput(".75")).toBe(0.75);
    expect(parseDecimalInput("0")).toBe(0);
  });

  it("rechaza cadenas vacías, negativas, ambiguas o desbordadas", () => {
    expect(parseDecimalInput("")).toBeNull();
    expect(parseDecimalInput("   ")).toBeNull();
    expect(parseDecimalInput("-10")).toBeNull();
    expect(parseDecimalInput("abc")).toBeNull();
    expect(parseDecimalInput("12abc")).toBeNull();
    expect(parseDecimalInput("1.2.3")).toBeNull();
    expect(parseDecimalInput("1,2,3")).toBeNull();
    expect(parseDecimalInput("10,2.3")).toBeNull();
    expect(parseDecimalInput("NaN")).toBeNull();
    expect(parseDecimalInput("Infinity")).toBeNull();
    expect(parseDecimalInput("9999999999999")).toBeNull();
  });
});

describe("parseVenezuelanAmount", () => {
  it("acepta separadores de miles con punto y coma decimal", () => {
    expect(parseVenezuelanAmount("3.500")).toBe(3500);
    expect(parseVenezuelanAmount("3.500,50")).toBe(3500.5);
    expect(parseVenezuelanAmount("3,5")).toBe(3.5);
    expect(parseVenezuelanAmount("3500")).toBe(3500);
    expect(parseVenezuelanAmount(" 1.234.567,89 ")).toBe(1234567.89);
  });

  it("rechaza entradas ambiguas, vacías o desbordadas", () => {
    expect(parseVenezuelanAmount("")).toBeNull();
    expect(parseVenezuelanAmount("   ")).toBeNull();
    expect(parseVenezuelanAmount("1.2.3")).toBeNull();
    expect(parseVenezuelanAmount("abc")).toBeNull();
    expect(parseVenezuelanAmount("-5")).toBeNull();
    expect(parseVenezuelanAmount("9999999999999999999999")).toBeNull();
  });
});

describe("isValidPositiveRate", () => {
  it("acepta tasas positivas y finitas hasta MAX_RATE", () => {
    expect(isValidPositiveRate(926.3592)).toBe(true);
    expect(isValidPositiveRate(10_000_000)).toBe(true);
  });

  it("rechaza cero, negativos, NaN, Infinity y tasas fuera de rango", () => {
    expect(isValidPositiveRate(0)).toBe(false);
    expect(isValidPositiveRate(-1)).toBe(false);
    expect(isValidPositiveRate(NaN)).toBe(false);
    expect(isValidPositiveRate(Infinity)).toBe(false);
    expect(isValidPositiveRate("926")).toBe(false);
    expect(isValidPositiveRate(10_000_001)).toBe(false);
  });
});
