import { describe, expect, it } from "vitest";
import { emptySnapshot } from "../src/kv/snapshot";
import { createRatesService } from "../src/services/rates";
import type { KVStore, Snapshot, StoredRate } from "../src/types";

const T0 = Date.parse("2026-11-29T20:00:00.000Z");
const iso = (ms: number) => new Date(ms).toISOString();

const OFFICIAL_URL = "https://ve.dolarapi.com/v1/cotizaciones";
const PARALLEL_URL = "https://ve.dolarapi.com/v1/dolares/paralelo";
const CRIPTOYA_URL = "https://criptoya.com/api/binancep2p/USDT/VES/50";

const OFFICIAL_BODY = [
  {
    moneda: "USD",
    fuente: "oficial",
    promedio: 926.3592,
    fechaActualizacion: "2026-11-27T00:00:00-04:00",
  },
  {
    moneda: "EUR",
    fuente: "oficial",
    promedio: 1016.86449384,
    fechaActualizacion: "2026-11-27T00:00:00-04:00",
  },
];

const PARALLEL_BODY = {
  moneda: "USD",
  fuente: "paralelo",
  promedio: 1084.746939,
  fechaActualizacion: "2026-11-29T18:01:10.837Z",
};

const CRIPTOYA_BODY = { ask: 1084, totalAsk: 1084, bid: 1087, totalBid: 1087, time: 1795981739 };

function memoryKv(initial: unknown = null) {
  const state = { stored: initial, puts: 0 };
  const kv: KVStore = {
    async get() {
      return state.stored;
    },
    async put(_key, value) {
      state.puts += 1;
      state.stored = JSON.parse(value);
    },
  };
  return { kv, state };
}

function routedFetch(fail: string[] = []) {
  const calls: string[] = [];
  const fetchFn = (async (input: string) => {
    const url = String(input);
    calls.push(url);
    if (fail.includes(url)) throw new Error(`fail ${url}`);
    const body = url === CRIPTOYA_URL ? CRIPTOYA_BODY : url === PARALLEL_URL ? PARALLEL_BODY : OFFICIAL_BODY;
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

function stored(ask: number, bid: number, fetchedAt: string, source: StoredRate["source"]): StoredRate {
  return { ask, bid, mid: (ask + bid) / 2, asOf: fetchedAt, fetchedAt, source };
}

function snapshotWith(
  parallel: StoredRate,
  officialUsd = stored(926.3592, 926.3592, iso(T0), "dolarapi"),
  officialEur = stored(1016.86449384, 1016.86449384, iso(T0), "dolarapi"),
): Snapshot {
  return {
    version: 1,
    savedAt: iso(T0),
    rates: { officialUsd, officialEur, parallel },
  };
}

describe("createRatesService", () => {
  it("consulta las tres fuentes y escribe un snapshot", async () => {
    const { kv, state } = memoryKv();
    const { fetchFn, calls } = routedFetch();
    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });

    if (!result.ok) throw new Error("expected ok");
    expect(result.body.rates.officialUsd).toMatchObject({ ask: 926.3592, source: "dolarapi", status: "fresh" });
    expect(result.body.rates.parallel).toMatchObject({
      ask: 1084,
      bid: 1087,
      mid: 1085.5,
      source: "criptoya",
      status: "fresh",
    });
    expect(result.body.meta).toEqual({ cached: false, degraded: false });
    expect(calls).toHaveLength(3);
    expect(state.puts).toBe(1);
  });

  it("sirve de caché dentro de la ventana de refresco", async () => {
    const { kv, state } = memoryKv();
    const { fetchFn, calls } = routedFetch();
    const service = createRatesService();

    await service.getRates({ kv, fetchFn, now: () => T0 });
    const result = await service.getRates({ kv, fetchFn, now: () => T0 + 30_000 });

    if (!result.ok) throw new Error("expected ok");
    expect(result.body.meta.cached).toBe(true);
    expect(calls).toHaveLength(3);
    expect(state.puts).toBe(1);
  });

  it("refresca solo el paralelo a los 120 segundos", async () => {
    const { kv, state } = memoryKv();
    const { fetchFn, calls } = routedFetch();
    const service = createRatesService();

    await service.getRates({ kv, fetchFn, now: () => T0 });
    const before = calls.length;
    await service.getRates({ kv, fetchFn, now: () => T0 + 121_000 });

    expect(calls.slice(before)).toEqual([CRIPTOYA_URL, PARALLEL_URL]);
    expect(state.puts).toBe(2);
  });

  it("usa DolarApi como respaldo cuando CriptoYa falla", async () => {
    const { kv } = memoryKv();
    const { fetchFn } = routedFetch([CRIPTOYA_URL]);
    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });

    if (!result.ok) throw new Error("expected ok");
    expect(result.body.rates.parallel).toMatchObject({
      ask: 1084.746939,
      bid: 1084.746939,
      mid: 1084.746939,
      source: "dolarapi",
    });
  });

  it("conserva el último valor bueno y lo marca stale durante una caída total del paralelo", async () => {
    const { kv, state } = memoryKv(snapshotWith(stored(1084, 1087, iso(T0), "criptoya")));
    const { fetchFn } = routedFetch([CRIPTOYA_URL, PARALLEL_URL]);
    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 + 11 * 60_000 });

    if (!result.ok) throw new Error("expected ok");
    expect(result.body.rates.parallel).toMatchObject({ ask: 1084, status: "stale", source: "criptoya" });
    expect(state.puts).toBe(0);
  });

  it("responde 503 cuando no hay snapshot y fallan todas las fuentes", async () => {
    const { kv, state } = memoryKv();
    const { fetchFn } = routedFetch([OFFICIAL_URL, CRIPTOYA_URL, PARALLEL_URL]);
    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });

    if (result.ok) throw new Error("expected failure");
    expect(result.body.error.code).toBe("RATES_UNAVAILABLE");
    expect(state.puts).toBe(0);
  });

  it("actualiza solo la moneda oficial válida en un payload parcial", async () => {
    const { kv } = memoryKv();
    const fetchFn = (async (input: string) => {
      const url = String(input);
      const body =
        url === OFFICIAL_URL
          ? [OFFICIAL_BODY[0], { ...OFFICIAL_BODY[1], promedio: "bad" }]
          : url === CRIPTOYA_URL
            ? CRIPTOYA_BODY
            : PARALLEL_BODY;
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;

    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });
    if (!result.ok) throw new Error("expected ok");
    expect(result.body.rates.officialUsd.ask).toBe(926.3592);
    expect(result.body.rates.officialEur.ask).toBeNull();
  });

  it("mantiene fresh la tasa oficial en fin de semana", async () => {
    const official = stored(926.3592, 926.3592, iso(T0 - 60 * 60_000), "dolarapi");
    official.asOf = "2026-11-27T04:00:00.000Z";
    const { kv } = memoryKv(snapshotWith(stored(1084, 1087, iso(T0), "criptoya"), official, official));
    const { fetchFn } = routedFetch();

    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });
    if (!result.ok) throw new Error("expected ok");
    expect(result.body.rates.officialUsd.status).toBe("fresh");
  });

  it("sigue respondiendo 200 si la escritura de KV falla", async () => {
    const kv: KVStore = {
      async get() {
        return null;
      },
      async put() {
        throw new Error("kv down");
      },
    };
    const { fetchFn } = routedFetch();
    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });
    expect(result.ok).toBe(true);
  });

  it("consulta las fuentes si la lectura de KV falla", async () => {
    const kv: KVStore = {
      async get() {
        throw new Error("kv down");
      },
      async put() {},
    };
    const { fetchFn } = routedFetch();
    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });

    if (!result.ok) throw new Error("expected ok");
    expect(result.body.rates.parallel.source).toBe("criptoya");
  });
});
