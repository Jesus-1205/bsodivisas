import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import App from "../src/App";
import * as api from "../src/lib/api";

describe("App Integration", () => {
  const mockResponse = {
    generatedAt: "2026-11-29T20:00:00.000Z",
    base: "VES" as const,
    rates: {
      officialUsd: { ask: 926.3592, bid: 926.3592, mid: 926.3592, asOf: null, fetchedAt: "2026-11-29T20:00:00.000Z", source: "dolarapi" as const, status: "fresh" as const },
      officialEur: { ask: 1016.8644, bid: 1016.8644, mid: 1016.8644, asOf: null, fetchedAt: "2026-11-29T20:00:00.000Z", source: "dolarapi" as const, status: "fresh" as const },
      parallel: { ask: 1084, bid: 1087, mid: 1085.5, asOf: null, fetchedAt: "2026-11-29T20:00:00.000Z", source: "criptoya" as const, status: "fresh" as const },
    },
    meta: { cached: false, degraded: false },
  };

  it("renderiza el header y permite calcular el Caso 1 ($100 USD BCV)", async () => {
    vi.spyOn(api, "fetchRates").mockResolvedValue(mockResponse);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("En vivo")).toBeInTheDocument();
    });

    const amountInput = screen.getByPlaceholderText("0.00");
    fireEvent.change(amountInput, { target: { value: "100" } });

    expect(screen.getByText("Paga en Bolívares")).toBeInTheDocument();
    expect(screen.getByText("92.635,92 Bs")).toBeInTheDocument();
    expect(screen.getByText("USD 85,46")).toBeInTheDocument();
  });
});
