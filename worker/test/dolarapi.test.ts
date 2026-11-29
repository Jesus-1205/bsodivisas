import { describe, expect, it } from "vitest";
import { fetchOfficial, fetchParallelDolarApi } from "../src/sources/dolarapi";

const OFFICIAL = [
  {
    moneda: "USD",
    fuente: "oficial",
    nombre: "Dólar",
    compra: null,
    venta: null,
    promedio: 926.3592,
    fechaActualizacion: "2026-11-27T00:00:00-04:00",
  },
  {
    moneda: "EUR",
    fuente: "oficial",
    nombre: "Euro",
    compra: null,
    venta: null,
    promedio: 1016.86449384,
    fechaActualizacion: "2026-11-27T00:00:00-04:00",
  },
];

const respond = (body: unknown): typeof fetch =>
  (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;

describe("fetchOfficial", () => {
  it("parsea USD y EUR con semántica BCV", async () => {
    const result = await fetchOfficial(respond(OFFICIAL));
    expect(result.usd).toEqual({
      ask: 926.3592,
      bid: 926.3592,
      mid: 926.3592,
      asOf: "2026-11-27T04:00:00.000Z",
    });
    expect(result.eur).toEqual({
      ask: 1016.86449384,
      bid: 1016.86449384,
      mid: 1016.86449384,
      asOf: "2026-11-27T04:00:00.000Z",
    });
  });

  it("conserva la moneda válida cuando la otra está malformada", async () => {
    const result = await fetchOfficial(respond([OFFICIAL[0], { ...OFFICIAL[1], promedio: "1016" }]));
    expect(result.usd?.ask).toBe(926.3592);
    expect(result.eur).toBeNull();
  });

  it("ignora entradas que no son oficiales y payloads que no son arrays", async () => {
    const result = await fetchOfficial(respond([{ ...OFFICIAL[0], fuente: "paralelo" }]));
    expect(result).toEqual({ usd: null, eur: null });
    await expect(fetchOfficial(respond({}))).resolves.toEqual({ usd: null, eur: null });
  });
});

describe("fetchParallelDolarApi", () => {
  it("mapea promedio a ask, bid y mid", async () => {
    const body = {
      moneda: "USD",
      fuente: "paralelo",
      nombre: "Paralelo",
      compra: null,
      venta: null,
      promedio: 1084.746939,
      fechaActualizacion: "2026-11-29T18:01:10.837Z",
    };
    await expect(fetchParallelDolarApi(respond(body))).resolves.toEqual({
      ask: 1084.746939,
      bid: 1084.746939,
      mid: 1084.746939,
      asOf: "2026-11-29T18:01:10.837Z",
    });
  });

  it("devuelve null con payloads malformados", async () => {
    await expect(fetchParallelDolarApi(respond({ promedio: 0 }))).resolves.toBeNull();
    await expect(fetchParallelDolarApi(respond(null))).resolves.toBeNull();
  });
});
