import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import type { RatesResponse } from "../src/types";

const mockLiveRates: RatesResponse = {
  generatedAt: "2026-11-29T20:00:00.000Z",
  base: "VES",
  rates: {
    officialUsd: { ask: 926.3592, bid: 926.3592, mid: 926.3592, asOf: null, fetchedAt: "2026-11-29T20:00:00.000Z", source: "dolarapi", status: "fresh" },
    officialEur: { ask: 1016.86449384, bid: 1016.86449384, mid: 1016.86449384, asOf: null, fetchedAt: "2026-11-29T20:00:00.000Z", source: "dolarapi", status: "fresh" },
    parallel: { ask: 1084, bid: 1088.3, mid: 1086.15, asOf: null, fetchedAt: "2026-11-29T20:00:00.000Z", source: "criptoya", status: "fresh" },
  },
  meta: { cached: false, degraded: false },
};

describe("App Integration", () => {
  it("renderiza el header y permite calcular el Caso 1 ($100 USD BCV)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify(mockLiveRates), { status: 200 })),
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/En vivo/i)).toBeInTheDocument();
    });

    const input = screen.getByLabelText(/Monto en USD/i);
    expect(input).toHaveValue("100");

    await waitFor(() => {
      expect(screen.getByText("Paga en Bolívares")).toBeInTheDocument();
      expect(screen.getByText("92.635,92 Bs")).toBeInTheDocument();
    });

    vi.unstubAllGlobals();
  });
});
