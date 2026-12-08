import { describe, expect, it } from "vitest";
import {
  MAX_RATE,
  RATES_ENDPOINT,
  RATES_STORAGE_KEY,
  TIE_THRESHOLD_USD,
} from "../src/config";

describe("web config and environment", () => {
  it("tiene los valores correctos de contrato", () => {
    expect(RATES_ENDPOINT).toMatch(/\/api\/rates$/);
    expect(RATES_STORAGE_KEY).toBe("rate-comparator:rates:v1");
    expect(TIE_THRESHOLD_USD).toBe(0.005);
    expect(MAX_RATE).toBe(10_000_000);
  });

  it("proporciona jsdom global", () => {
    expect(document).toBeDefined();
    expect(window).toBeDefined();
  });
});
