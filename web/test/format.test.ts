import { describe, expect, it } from "vitest";
import { caracasDateKey, formatCaracasDateShort, formatDivisa, formatEur, formatExactDate, formatPercent, formatRate, formatRelativeAge, formatUsd, formatVes } from "../src/lib/format";

describe("formatters", () => {
  it("formatea USD", () => {
    expect(formatUsd(85.457)).toBe("USD 85,46");
  });

  it("formatea VES", () => {
    const res = formatVes(92635.92);
    expect(res).toContain("92.635,92");
    expect(res).toContain("Bs");
  });

  it("formatea tasas", () => {
    expect(formatRate(926.3592)).toBe("926,36 Bs");
  });

  it("formatea porcentajes", () => {
    expect(formatPercent(14.5425)).toBe("14,5 %");
  });

  it("formatea antigüedades relativas y fechas completas", () => {
    const now = 1000000000000;
    expect(formatRelativeAge(null, now)).toBe("sin fecha");
    expect(formatRelativeAge(new Date(now - 5000).toISOString(), now)).toBe("hace unos segundos");
    expect(formatRelativeAge(new Date(now - 5 * 60 * 1000).toISOString(), now)).toBe("hace 5 min");
    expect(formatRelativeAge(new Date(now - 3 * 3600 * 1000).toISOString(), now)).toBe("hace 3 h");
    expect(formatRelativeAge(new Date(now - 2 * 86400 * 1000).toISOString(), now)).toBe("hace 2 d");

    expect(formatExactDate(null)).toBeUndefined();
    const formatted = formatExactDate("2026-11-27T04:00:00.000Z");
    expect(formatted).toBeDefined();
    expect(formatted).toContain("2026");
  });

  it("formatea fechas cortas en Caracas, no en la timezone del entorno", () => {
    expect(formatCaracasDateShort("2026-12-08T04:00:00.000Z")).toBe("08/12");
    expect(formatCaracasDateShort("2026-12-09T03:59:59.000Z")).toBe("08/12");
    expect(formatCaracasDateShort("2026-12-09T04:00:00.000Z")).toBe("09/12");
    expect(formatCaracasDateShort(null)).toBeNull();
    expect(formatCaracasDateShort("nope")).toBeNull();
  });

  it("calcula la clave de fecha en Caracas (UTC-4 fijo)", () => {
    expect(caracasDateKey("2026-12-08T04:00:00.000Z")).toBe("2026-12-08");
    expect(caracasDateKey("2026-12-09T03:59:59.000Z")).toBe("2026-12-08");
    expect(caracasDateKey("2026-12-09T04:00:00.000Z")).toBe("2026-12-09");
    expect(caracasDateKey(null)).toBeNull();
    expect(caracasDateKey("nope")).toBeNull();
  });

  it("formatea divisas EUR y USD", () => {
    expect(formatEur(3.44)).toBe("EUR 3,44");
    expect(formatDivisa(3.44, "EUR")).toBe("EUR 3,44");
    expect(formatDivisa(3.44, "USD")).toBe("USD 3,44");
  });
});
