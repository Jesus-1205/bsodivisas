import { describe, expect, it } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useRates } from "../src/hooks/useRates";

describe("useRates hook", () => {
  it("hidrata desde localStorage y actualiza con fetch exitoso", async () => {
    const mockResponse = {
      generatedAt: "2026-11-29T20:00:00.000Z",
      base: "VES" as const,
      rates: {
        officialUsd: { ask: 900, bid: 900, mid: 900, asOf: null, fetchedAt: null, source: "dolarapi" as const, status: "fresh" as const },
        officialEur: { ask: 1000, bid: 1000, mid: 1000, asOf: null, fetchedAt: null, source: "dolarapi" as const, status: "fresh" as const },
        parallel: { ask: 1100, bid: 1100, mid: 1100, asOf: null, fetchedAt: null, source: "criptoya" as const, status: "fresh" as const },
      },
      meta: { cached: false, degraded: false },
    };

    localStorage.setItem(
      "rate-comparator:rates:v1",
      JSON.stringify({
        version: 1,
        savedAt: "2026-11-29T19:00:00.000Z",
        response: {
          generatedAt: "2026-11-29T19:00:00.000Z",
          base: "VES",
          rates: {
            officialUsd: { ask: 800, bid: 800, mid: 800, asOf: null, fetchedAt: null, source: "dolarapi", status: "fresh" },
            officialEur: { ask: 900, bid: 900, mid: 900, asOf: null, fetchedAt: null, source: "dolarapi", status: "fresh" },
            parallel: { ask: 1000, bid: 1000, mid: 1000, asOf: null, fetchedAt: null, source: "criptoya", status: "fresh" },
          },
          meta: { cached: false, degraded: false },
        },
      })
    );

    const fetchFn = async () => new Response(JSON.stringify(mockResponse), { status: 200 });

    const { result } = renderHook(() => useRates({ fetchFn }));

    expect(result.current.rates?.parallel.ask).toBe(1000);

    await waitFor(() => {
      expect(result.current.dataState).toBe("live");
    });

    expect(result.current.rates?.parallel.ask).toBe(1100);
  });

  it("cae a offline con tasas cacheadas si el fetch falla", async () => {
    localStorage.setItem(
      "rate-comparator:rates:v1",
      JSON.stringify({
        version: 1,
        savedAt: "2026-11-29T19:00:00.000Z",
        response: {
          generatedAt: "2026-11-29T19:00:00.000Z",
          base: "VES",
          rates: {
            officialUsd: { ask: 800, bid: 800, mid: 800, asOf: null, fetchedAt: null, source: "dolarapi", status: "fresh" },
            officialEur: { ask: 900, bid: 900, mid: 900, asOf: null, fetchedAt: null, source: "dolarapi", status: "fresh" },
            parallel: { ask: 1000, bid: 1000, mid: 1000, asOf: null, fetchedAt: null, source: "criptoya", status: "fresh" },
          },
          meta: { cached: false, degraded: false },
        },
      }),
    );

    const fetchFn = async () => {
      throw new Error("network down");
    };

    const { result } = renderHook(() => useRates({ fetchFn }));

    await waitFor(() => {
      expect(result.current.dataState).toBe("offline");
    });
    expect(result.current.rates?.parallel.ask).toBe(1000);
  });
});
