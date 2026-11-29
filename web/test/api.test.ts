import { describe, expect, it } from "vitest";
import { fetchRates } from "../src/lib/api";

describe("api client", () => {
  it("devuelve null si el fetch falla o responde con error", async () => {
    const fetchFn = async () => new Response("error", { status: 503 });
    const result = await fetchRates({ fetchFn });
    expect(result).toBeNull();
  });
});
