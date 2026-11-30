import { describe, expect, it } from "vitest";
import { formatExactDate, formatPercent, formatRate, formatRelativeAge, formatUsd, formatVes } from "../src/lib/format";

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
});
