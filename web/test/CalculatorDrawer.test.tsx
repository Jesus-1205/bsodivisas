import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CalculatorContent } from "../src/components/CalculatorContent";
import { CalculatorDrawer } from "../src/components/CalculatorDrawer";
import type { RatesMap } from "../src/types";

const REF = "2026-12-08T17:00:00.000Z";

const rates: RatesMap = {
  officialUsd: {
    ask: 936.9604,
    bid: 936.9604,
    mid: 936.9604,
    asOf: "2026-12-08T04:00:00.000Z",
    fetchedAt: REF,
    source: "dolarapi",
    status: "fresh",
  },
  officialEur: {
    ask: 1017.39845034,
    bid: 1017.39845034,
    mid: 1017.39845034,
    asOf: "2026-12-08T04:00:00.000Z",
    fetchedAt: REF,
    source: "dolarapi",
    status: "fresh",
  },
  parallel: {
    ask: 1084,
    bid: 1087,
    mid: 1085.5,
    asOf: REF,
    fetchedAt: REF,
    source: "criptoya",
    status: "fresh",
  },
};

function advance(ms = 0) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("CalculatorDrawer lifecycle", () => {
  it("no renderiza nada cerrado y monta al abrir", () => {
    const { rerender } = render(
      <CalculatorDrawer open={false} rates={rates} referenceIso={REF} onClose={() => {}} />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    rerender(<CalculatorDrawer open rates={rates} referenceIso={REF} onClose={() => {}} />);
    advance(0);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("desmonta al terminar la transición de cierre", () => {
    const { rerender } = render(
      <CalculatorDrawer open rates={rates} referenceIso={REF} onClose={() => {}} />,
    );
    advance(0);

    rerender(<CalculatorDrawer open={false} rates={rates} referenceIso={REF} onClose={() => {}} />);
    fireEvent.transitionEnd(screen.getByRole("dialog"), { propertyName: "transform" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("usa un fallback de 320 ms si no llega transitionend", () => {
    const { rerender } = render(
      <CalculatorDrawer open rates={rates} referenceIso={REF} onClose={() => {}} />,
    );
    advance(0);

    rerender(<CalculatorDrawer open={false} rates={rates} referenceIso={REF} onClose={() => {}} />);
    advance(320);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("cancela el desmontaje si se reabre durante el cierre", () => {
    const { rerender } = render(
      <CalculatorDrawer open rates={rates} referenceIso={REF} onClose={() => {}} />,
    );
    advance(0);

    rerender(<CalculatorDrawer open={false} rates={rates} referenceIso={REF} onClose={() => {}} />);
    advance(100);
    rerender(<CalculatorDrawer open rates={rates} referenceIso={REF} onClose={() => {}} />);
    advance(0);
    advance(320);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("cierra con Escape y con click en el backdrop", () => {
    const onClose = vi.fn();
    render(<CalculatorDrawer open rates={rates} referenceIso={REF} onClose={onClose} />);
    advance(0);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(document.querySelector(".drawer-backdrop") as Element);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("devuelve el foco al elemento que abrió el drawer", () => {
    const trigger = document.createElement("button");
    document.body.appendChild(trigger);
    trigger.focus();

    const { unmount } = render(
      <CalculatorDrawer open rates={rates} referenceIso={REF} onClose={() => {}} />,
    );
    advance(0);
    unmount();

    expect(trigger).toHaveFocus();
    trigger.remove();
  });
});

describe("CalculatorContent", () => {
  it("muestra empty state sin tasas", () => {
    render(<CalculatorContent rates={null} referenceIso={REF} />);
    expect(screen.getByText(/Sin tasas guardadas/i)).toBeInTheDocument();
  });

  it("convierte USD BCV a bolívares con tasas cacheadas", () => {
    render(<CalculatorContent rates={rates} referenceIso={REF} />);
    fireEvent.change(screen.getByLabelText(/Monto en divisa/i), {
      target: { value: "3,5" },
    });
    expect(screen.getByText("3.279,36 Bs")).toBeInTheDocument();
  });

  it("convierte bolívares a divisa y permite cambiar de tasa", () => {
    render(<CalculatorContent rates={rates} referenceIso={REF} />);
    fireEvent.click(screen.getByRole("button", { name: "EUR BCV" }));
    fireEvent.click(screen.getByRole("button", { name: "Bs → Divisa" }));
    fireEvent.change(screen.getByLabelText(/Monto en bolívares/i), {
      target: { value: "3.500" },
    });
    expect(screen.getByText("EUR 3,44")).toBeInTheDocument();
  });

  it("deshabilita tasas no disponibles", () => {
    render(
      <CalculatorContent
        rates={{ ...rates, parallel: { ...rates.parallel, ask: null } }}
        referenceIso={REF}
      />,
    );
    expect(screen.getByRole("button", { name: "Paralelo" })).toBeDisabled();
  });

  it("esconde el teclado al dar Enter en el input (blur del campo)", () => {
    render(<CalculatorContent rates={rates} referenceIso={REF} />);
    const input = screen.getByLabelText(/Monto en divisa/i);
    input.focus();
    expect(input).toHaveFocus();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(input).not.toHaveFocus();
  });

  it("usa enterKeyHint done para que el botón del teclado diga Listo", () => {
    render(<CalculatorContent rates={rates} referenceIso={REF} />);
    expect(screen.getByLabelText(/Monto en divisa/i)).toHaveAttribute(
      "enterkeyhint",
      "done",
    );
  });
});
