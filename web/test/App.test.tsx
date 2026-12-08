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

    expect(screen.getByRole("heading", { name: /bs o divisas/i })).toBeInTheDocument();

    const inputs = screen.getAllByRole("textbox");
    const amountInput = inputs[0] as HTMLInputElement;

    fireEvent.change(amountInput, { target: { value: "100" } });

    expect(screen.getByText(/CONVIENE PAGAR/i)).toBeInTheDocument();
    expect(screen.getByText("BOLÍVARES")).toBeInTheDocument();
    expect(screen.getByText("USD 85,46")).toBeInTheDocument();
    expect(screen.getByText(/Frente a .* en divisas/i)).toBeInTheDocument();

    const savings = screen.getByText(/Ahorro estimado:/i);
    expect(savings.textContent).toContain("USD 14,54");
    expect(savings.textContent).toContain("Bs");

    expect(document.querySelector(".app-container")).toHaveClass("is-comparing");
  });

  it("inicia los montos vacíos, sin scroll forzado y con placeholder neutro", async () => {
    vi.spyOn(api, "fetchRates").mockResolvedValue(mockResponse);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/En vivo/i)).toBeInTheDocument();
    });

    const [bcvInput, divisaInput] = screen.getAllByRole("textbox") as HTMLInputElement[];

    expect(bcvInput.value).toBe("");
    expect(divisaInput.value).toBe("");
    expect(bcvInput.placeholder).toBe("0,00");
    expect(divisaInput.placeholder).toBe("0,00");
    expect(screen.getByText(/Ingresa un monto para comparar/i)).toBeInTheDocument();
    expect(document.querySelector(".app-container")).not.toHaveClass("is-comparing");
  });

  it("salta del primer input al segundo con Enter y cierra el teclado en el último", async () => {
    vi.spyOn(api, "fetchRates").mockResolvedValue(mockResponse);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/En vivo/i)).toBeInTheDocument();
    });

    const [bcvInput, divisaInput] = screen.getAllByRole("textbox") as HTMLInputElement[];

    bcvInput.focus();
    expect(bcvInput).toHaveFocus();

    fireEvent.keyDown(bcvInput, { key: "Enter" });
    expect(divisaInput).toHaveFocus();

    fireEvent.keyDown(divisaInput, { key: "Enter" });
    expect(divisaInput).not.toHaveFocus();
  });

  it("excluye los botones de limpiar del orden de tabulación", async () => {
    vi.spyOn(api, "fetchRates").mockResolvedValue(mockResponse);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/En vivo/i)).toBeInTheDocument();
    });

    const [bcvInput, divisaInput] = screen.getAllByRole("textbox") as HTMLInputElement[];

    fireEvent.change(bcvInput, { target: { value: "100" } });
    fireEvent.change(divisaInput, { target: { value: "90" } });

    expect(screen.getByLabelText(/Limpiar precio en BCV/i)).toHaveAttribute("tabindex", "-1");
    expect(screen.getByLabelText(/Limpiar precio en Divisa/i)).toHaveAttribute("tabindex", "-1");
  });

  it("abre la calculadora desde el header y usa las tasas cargadas", async () => {
    vi.spyOn(api, "fetchRates").mockResolvedValue(mockResponse);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/En vivo/i)).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Abrir calculadora rápida/i }),
    );

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Monto en divisa/i), {
      target: { value: "3,5" },
    });
    expect(screen.getByText("3.242,26 Bs")).toBeInTheDocument();
  });
});
