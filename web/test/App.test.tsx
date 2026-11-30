import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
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
      expect(screen.getByText(/En vivo/i)).toBeInTheDocument();
    });

    const inputs = screen.getAllByRole("textbox");
    const amountInput = inputs[0] as HTMLInputElement;

    fireEvent.change(amountInput, { target: { value: "100" } });

    expect(screen.getByText(/CONVIENE PAGAR EN BOLÍVARES/i)).toBeInTheDocument();
    expect(screen.getByText("USD 85,46")).toBeInTheDocument();
    expect(screen.getByText(/Frente a .* Bs en Bolívares/i)).toBeInTheDocument();

    const savings = screen.getByText(/Ahorro estimado:/i);
    expect(savings.textContent).toContain("USD 14,54");
    expect(savings.textContent).toContain("Bs");
  });

  it("inicia los montos en 0 y mantiene el placeholder neutro en divisa", async () => {
    vi.spyOn(api, "fetchRates").mockResolvedValue(mockResponse);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/En vivo/i)).toBeInTheDocument();
    });

    const [bcvInput, divisaInput] = screen.getAllByRole("textbox") as HTMLInputElement[];

    expect(bcvInput.value).toBe("0");
    expect(divisaInput.value).toBe("");
    expect(divisaInput.placeholder).toBe("0,00");
    expect(screen.getByText(/Ingresa un monto para comparar/i)).toBeInTheDocument();
  });
});
