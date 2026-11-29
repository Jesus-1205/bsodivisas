import { describe, expect, it } from "vitest";
import { fetchParallelCriptoYa } from "../src/sources/criptoya";

const BODY = { ask: 1084, totalAsk: 1084, bid: 1087, totalBid: 1087, time: 1795981739 };

const respond = (body: unknown): typeof fetch =>
  (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;

describe("fetchParallelCriptoYa", () => {
  it("mapea totalAsk/totalBid y el time unix", async () => {
    await expect(fetchParallelCriptoYa(respond(BODY))).resolves.toEqual({
      ask: 1084,
      bid: 1087,
      mid: 1085.5,
      asOf: "2026-11-29T19:48:59.000Z",
    });
  });

  it("acepta un spread cruzado", async () => {
    await expect(
      fetchParallelCriptoYa(respond({ ...BODY, totalAsk: 1087, totalBid: 1084 })),
    ).resolves.toMatchObject({ ask: 1087, bid: 1084, mid: 1085.5 });
  });

  it("usa ask/bid cuando faltan los totales", async () => {
    await expect(
      fetchParallelCriptoYa(respond({ ask: 1084, bid: 1087, time: 1795981739 })),
    ).resolves.toMatchObject({ ask: 1084, bid: 1087, mid: 1085.5 });
  });

  it("exige un ask válido", async () => {
    await expect(fetchParallelCriptoYa(respond({ totalAsk: 0, bid: 1087 }))).resolves.toBeNull();
  });

  it("deja bid y mid en null cuando falta bid", async () => {
    await expect(fetchParallelCriptoYa(respond({ totalAsk: 1084 }))).resolves.toMatchObject({
      ask: 1084,
      bid: null,
      mid: null,
    });
  });

  it("mantiene la cotización si el time es inválido", async () => {
    await expect(fetchParallelCriptoYa(respond({ ...BODY, time: "x" }))).resolves.toMatchObject({
      ask: 1084,
      asOf: null,
    });
  });

  it("devuelve null en una respuesta no-2xx", async () => {
    const fetchFn = (async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
    await expect(fetchParallelCriptoYa(fetchFn)).resolves.toBeNull();
  });
});
