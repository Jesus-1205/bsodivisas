import { describe, expect, it } from "vitest";
import { isValidPositiveRate, parseDecimalInput } from "../src/lib/parse";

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
