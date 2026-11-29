import { describe, expect, it, vi } from "vitest";
import { fetchJson } from "../src/lib/http";

const ok = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

describe("fetchJson", () => {
  it("devuelve el JSON y usa un AbortSignal", async () => {
    const fetchFn = vi.fn(async () => ok({ hello: "world" })) as unknown as typeof fetch;
    await expect(fetchJson("https://example.test/x", fetchFn)).resolves.toEqual({ hello: "world" });
    expect(fetchFn).toHaveBeenCalledWith(
      "https://example.test/x",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("devuelve null en una respuesta no-2xx", async () => {
    const fetchFn = (async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
    await expect(fetchJson("https://example.test/x", fetchFn)).resolves.toBeNull();
  });

  it("devuelve null cuando fetch rechaza", async () => {
    const fetchFn = (async () => {
      throw new Error("network");
    }) as unknown as typeof fetch;
    await expect(fetchJson("https://example.test/x", fetchFn)).resolves.toBeNull();
  });

  it("devuelve null con un body que no es JSON", async () => {
    const fetchFn = (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch;
    await expect(fetchJson("https://example.test/x", fetchFn)).resolves.toBeNull();
  });
});
