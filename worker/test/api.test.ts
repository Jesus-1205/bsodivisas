import { describe, expect, it } from "vitest";
import { createApp } from "../src/index";
import type { KVStore, Snapshot } from "../src/types";

const T0 = Date.parse("2026-11-29T20:00:00.000Z");
const iso = (ms: number) => new Date(ms).toISOString();

function memoryKv(initial: unknown = null): KVStore {
  return {
    async get() {
      return initial;
    },
    async put() {},
  };
}

const freshSnapshot: Snapshot = {
  version: 1,
  savedAt: iso(T0),
  rates: {
    officialUsd: {
      ask: 926.3592,
      bid: 926.3592,
      mid: 926.3592,
      asOf: "2026-11-27T04:00:00.000Z",
      fetchedAt: iso(T0),
      source: "dolarapi",
    },
    officialEur: {
      ask: 1016.86449384,
      bid: 1016.86449384,
      mid: 1016.86449384,
      asOf: "2026-11-27T04:00:00.000Z",
      fetchedAt: iso(T0),
      source: "dolarapi",
    },
    parallel: {
      ask: 1084,
      bid: 1087,
      mid: 1085.5,
      asOf: iso(T0),
      fetchedAt: iso(T0),
      source: "criptoya",
    },
  },
};

describe("GET /api/health", () => {
  it("responde ok", async () => {
    const response = await createApp().request("/api/health");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });
});

describe("GET /api/rates", () => {
  it("devuelve el contrato desde un snapshot fresco", async () => {
    const app = createApp({ now: () => T0 });
    const response = await app.request("/api/rates", {}, { RATES_KV: memoryKv(freshSnapshot) });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");

    const body = (await response.json()) as {
      rates: { parallel: Record<string, unknown> };
      meta: Record<string, unknown>;
    };
    expect(body.rates.parallel).toMatchObject({
      ask: 1084,
      bid: 1087,
      mid: 1085.5,
      status: "fresh",
    });
    expect(body.meta).toEqual({ cached: true, degraded: false });
  });

  it("devuelve 503 con Retry-After cuando fallan todas las fuentes", async () => {
    const fetchFn = (async () => {
      throw new Error("down");
    }) as unknown as typeof fetch;
    const app = createApp({ fetchFn, now: () => T0 });
    const response = await app.request("/api/rates", {}, { RATES_KV: memoryKv() });

    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("30");

    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("RATES_UNAVAILABLE");
  });
});

describe("CORS para consumidores externos", () => {
  it("agrega Access-Control-Allow-Origin a GET /api/health", async () => {
    const response = await createApp().request("/api/health", {
      headers: { Origin: "https://example.com" },
    });
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("responde el preflight OPTIONS de /api/rates", async () => {
    const response = await createApp().request("/api/rates", {
      method: "OPTIONS",
      headers: {
        Origin: "https://example.com",
        "Access-Control-Request-Method": "GET",
      },
    });
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-allow-methods")).toBe("GET");
  });

  it("mantiene CORS en la respuesta 503", async () => {
    const fetchFn = (async () => {
      throw new Error("down");
    }) as unknown as typeof fetch;
    const response = await createApp({ fetchFn, now: () => T0 }).request(
      "/api/rates",
      { headers: { Origin: "https://example.com" } },
      { RATES_KV: memoryKv() },
    );
    expect(response.status).toBe(503);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
  });
});
