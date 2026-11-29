import { describe, expect, it } from "vitest";
import { loadStoredRates, sanitizeRatesResponse, saveStoredRates } from "../src/lib/storage";
import type { RatesResponse } from "../src/types";

const mockResponse: RatesResponse = {
  generatedAt: "2026-11-29T20:00:00.000Z",
  base: "VES",
  rates: {
    officialUsd: { ask: 926.3592, bid: 926.3592, mid: 926.3592, asOf: null, fetchedAt: null, source: "dolarapi", status: "fresh" },
    officialEur: { ask: 1016.86, bid: 1016.86, mid: 1016.86, asOf: null, fetchedAt: null, source: "dolarapi", status: "fresh" },
    parallel: { ask: 1084, bid: 1087, mid: 1085.5, asOf: null, fetchedAt: null, source: "criptoya", status: "fresh" },
  },
  meta: { cached: false, degraded: false },
};

describe("storage and sanitization", () => {
  it("sanea respuestas y descarta payloads inválidos", () => {
    expect(sanitizeRatesResponse(null)).toBeNull();
    expect(sanitizeRatesResponse({ base: "USD" })).toBeNull();
    
    const sanitized = sanitizeRatesResponse(mockResponse);
    expect(sanitized).not.toBeNull();
    expect(sanitized?.rates.parallel.ask).toBe(1084);
  });

  it("hace roundtrip con localStorage", () => {
    const store = new Map<string, string>();
    const mockStorage: Storage = {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, val) => { store.set(key, val); },
      removeItem: (key) => { store.delete(key); },
      clear: () => { store.clear(); },
      key: () => null,
      length: 0,
    };

    saveStoredRates(mockResponse, "2026-11-29T20:00:00.000Z", mockStorage);
    const loaded = loadStoredRates(mockStorage);
    expect(loaded).not.toBeNull();
    expect(loaded?.response.rates.officialUsd.ask).toBe(926.3592);
  });
});
