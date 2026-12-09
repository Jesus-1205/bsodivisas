import { describe, expect, it } from "vitest";
import { DEFAULT_API_BASE_URL, resolveApiBaseUrl } from "../src/config";

describe("resolveApiBaseUrl", () => {
  it("usa ruta relativa en desarrollo", () => {
    expect(resolveApiBaseUrl(undefined, true)).toBe("");
  });

  it("usa el API desplegado en producción", () => {
    expect(resolveApiBaseUrl(undefined, false)).toBe(DEFAULT_API_BASE_URL);
  });

  it("respeta el override explícito", () => {
    expect(resolveApiBaseUrl("https://api.example.com", false)).toBe("https://api.example.com");
  });

  it("quita barras finales", () => {
    expect(resolveApiBaseUrl("https://api.example.com///", false)).toBe("https://api.example.com");
  });

  it("ignora un override vacío", () => {
    expect(resolveApiBaseUrl("   ", false)).toBe(DEFAULT_API_BASE_URL);
  });
});
