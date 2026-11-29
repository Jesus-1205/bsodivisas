import { describe, expect, it } from "vitest";
import { buildQuote, isValidRate, toIsoFromUnixSeconds, toIsoOrNull } from "../src/lib/validate";

describe("isValidRate", () => {
  it("acepta tasas positivas y finitas", () => {
    expect(isValidRate(926.3592)).toBe(true);
    expect(isValidRate(10_000_000)).toBe(true);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, "926", null, undefined, 10_000_001])(
    "rechaza %s",
    (value) => expect(isValidRate(value)).toBe(false),
  );
});

describe("toIsoFromUnixSeconds", () => {
  it("convierte los segundos de CriptoYa a ISO", () => {
    expect(toIsoFromUnixSeconds(1795981739)).toBe("2026-11-29T19:48:59.000Z");
  });

  it.each([0, -1, "1795981739", null, Number.NaN])("devuelve null para %s", (value) => {
    expect(toIsoFromUnixSeconds(value)).toBeNull();
  });
});

describe("toIsoOrNull", () => {
  it("normaliza el offset de DolarApi a UTC", () => {
    expect(toIsoOrNull("2026-11-27T00:00:00-04:00")).toBe("2026-11-27T04:00:00.000Z");
  });

  it.each(["", "not-a-date", 123, null])("devuelve null para %s", (value) => {
    expect(toIsoOrNull(value)).toBeNull();
  });
});

describe("buildQuote", () => {
  it("calcula mid desde ask y bid", () => {
    expect(buildQuote({ ask: 1087, bid: 1083.5 })).toEqual({
      ask: 1087,
      bid: 1083.5,
      mid: 1085.25,
      asOf: null,
    });
  });

  it("acepta un spread cruzado y calcula mid igual", () => {
    expect(buildQuote({ ask: 1084, bid: 1087 })).toMatchObject({ ask: 1084, bid: 1087, mid: 1085.5 });
  });

  it("deja bid y mid en null cuando falta bid", () => {
    expect(buildQuote({ ask: 1084 })).toMatchObject({ bid: null, mid: null });
  });

  it("usa el mismo valor para ask y bid en la tasa oficial", () => {
    expect(buildQuote({ ask: 926.3592, bid: 926.3592, asOf: "2026-11-27T04:00:00.000Z" })).toEqual({
      ask: 926.3592,
      bid: 926.3592,
      mid: 926.3592,
      asOf: "2026-11-27T04:00:00.000Z",
    });
  });
});
