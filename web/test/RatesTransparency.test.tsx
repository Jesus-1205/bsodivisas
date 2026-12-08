import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { RatesTransparency } from "../src/components/RatesTransparency";
import type { RatesMap } from "../src/types";

const GENERATED_AT = "2026-12-08T17:00:00.000Z"; // martes 13:00 Caracas

function ratesWith(overrides: Partial<RatesMap["officialUsd"]> = {}): RatesMap {
  return {
    officialUsd: {
      ask: 936.9604,
      bid: 936.9604,
      mid: 936.9604,
      asOf: "2026-12-08T04:00:00.000Z",
      fetchedAt: GENERATED_AT,
      source: "dolarapi",
      status: "fresh",
      ...overrides,
    },
    officialEur: {
      ask: 1017.39845034,
      bid: 1017.39845034,
      mid: 1017.39845034,
      asOf: "2026-12-08T04:00:00.000Z",
      fetchedAt: GENERATED_AT,
      source: "dolarapi",
      status: "fresh",
    },
    parallel: {
      ask: 1084,
      bid: 1087,
      mid: 1085.5,
      asOf: new Date(Date.now() - 12_000).toISOString(),
      fetchedAt: new Date().toISOString(),
      source: "criptoya",
      status: "fresh",
    },
  };
}

function renderCard(rates: RatesMap) {
  return render(
    <RatesTransparency
      rates={rates}
      generatedAt={GENERATED_AT}
      result={{ status: "empty" }}
      base="USD_BCV"
      amount={null}
    />,
  );
}

describe("RatesTransparency", () => {
  it("muestra fecha valor y vigencia para la tasa oficial", () => {
    renderCard(ratesWith());
    // USD y EUR comparten la misma fecha valor; ambas filas muestran la etiqueta.
    expect(
      screen.getAllByText("DolarApi · vigente hoy · fecha valor 08/12"),
    ).toHaveLength(2);
    expect(screen.queryByText(/DolarApi · hace/)).not.toBeInTheDocument();
  });

  it("avisa cuando la fecha valor ya es del siguiente día", () => {
    renderCard(ratesWith({ asOf: "2026-12-09T04:00:00.000Z" }));
    expect(
      screen.getAllByText("DolarApi · ya publicada · fecha valor 09/12"),
    ).toHaveLength(1);
  });

  it("conserva la edad relativa solo para el paralelo", () => {
    renderCard(ratesWith());
    expect(screen.getByText(/CriptoYa/)).toBeInTheDocument();
    expect(screen.getByText(/hace/)).toBeInTheDocument();
  });
});
