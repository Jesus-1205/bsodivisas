import { useEffect, useState } from "react";
import {
  CALCULATOR_OPTIONS,
  convertAmount,
  getCalculatorRate,
  type CalculatorDirection,
  type CalculatorRateKey,
} from "../lib/calculator";
import { formatDivisa, formatRate, formatRelativeAge, formatVes } from "../lib/format";
import { formatSourceLabel } from "../lib/labels";
import { parseVenezuelanAmount } from "../lib/parse";
import { formatOfficialMeta } from "../lib/vigencia";
import type { RatesMap } from "../types";

export interface CalculatorContentProps {
  rates: RatesMap | null;
  referenceIso: string | null;
  amountInputRef?: React.RefObject<HTMLInputElement | null>;
}

export function CalculatorContent({
  rates,
  referenceIso,
  amountInputRef,
}: CalculatorContentProps) {
  const [rawAmount, setRawAmount] = useState("");
  const [rateKey, setRateKey] = useState<CalculatorRateKey>("officialUsd");
  const [direction, setDirection] = useState<CalculatorDirection>("divisa-to-ves");

  useEffect(() => {
    if (getCalculatorRate(rates, rateKey) !== null) return;
    const next = CALCULATOR_OPTIONS.find(
      (item) => getCalculatorRate(rates, item.key) !== null,
    );
    if (next) setRateKey(next.key);
  }, [rates, rateKey]);

  const option =
    CALCULATOR_OPTIONS.find((item) => item.key === rateKey) ?? CALCULATOR_OPTIONS[0];
  const rate = getCalculatorRate(rates, option.key);
  const selected = rates?.[option.key] ?? null;
  const amount = parseVenezuelanAmount(rawAmount);
  const result = convertAmount(amount, rate, direction);

  const hasAnyRate = CALCULATOR_OPTIONS.some(
    (item) => getCalculatorRate(rates, item.key) !== null,
  );

  const nowMs = (() => {
    const ms = referenceIso ? Date.parse(referenceIso) : Number.NaN;
    return Number.isFinite(ms) ? ms : Date.now();
  })();

  const contextLabel = (() => {
    if (!selected) return formatSourceLabel(null);
    if (option.key === "parallel") {
      const iso = selected.asOf ?? selected.fetchedAt ?? null;
      return `${formatSourceLabel(selected.source)} · ${formatRelativeAge(iso, nowMs)}`;
    }
    return formatOfficialMeta({
      source: selected.source,
      asOf: selected.asOf,
      referenceIso,
    });
  })();

  const resultText = (() => {
    if (amount === null) return "—";
    if (result === null) return "Tasa no disponible";
    return direction === "divisa-to-ves"
      ? formatVes(result)
      : formatDivisa(result, option.currency);
  })();

  return (
    <div className="calculator-content">
      <div className="calculator-field">
        <span className="calculator-label" id="calculator-rate-label">
          Tasa
        </span>
        <div className="calculator-options" role="group" aria-labelledby="calculator-rate-label">
          {CALCULATOR_OPTIONS.map((item) => {
            const unavailable = getCalculatorRate(rates, item.key) === null;
            return (
              <button
                key={item.key}
                type="button"
                className="calculator-option"
                aria-pressed={item.key === rateKey}
                disabled={unavailable}
                onClick={() => setRateKey(item.key)}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="calculator-field">
        <span className="calculator-label" id="calculator-direction-label">
          Dirección
        </span>
        <div
          className="calculator-options"
          role="group"
          aria-labelledby="calculator-direction-label"
        >
          <button
            type="button"
            className="calculator-option"
            aria-pressed={direction === "divisa-to-ves"}
            onClick={() => setDirection("divisa-to-ves")}
          >
            Divisa → Bs
          </button>
          <button
            type="button"
            className="calculator-option"
            aria-pressed={direction === "ves-to-divisa"}
            onClick={() => setDirection("ves-to-divisa")}
          >
            Bs → Divisa
          </button>
        </div>
      </div>

      {!hasAnyRate ? (
        <p className="calculator-empty">
          Sin tasas guardadas. Conéctate una vez para usar la calculadora offline.
        </p>
      ) : (
        <>
          <div className="calculator-field">
            <label className="calculator-label" htmlFor="calculator-amount">
              {direction === "divisa-to-ves" ? "Monto en divisa" : "Monto en bolívares"}
            </label>
            <input
              id="calculator-amount"
              ref={amountInputRef}
              className="calculator-input"
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              placeholder="0,00"
              aria-label={
                direction === "divisa-to-ves" ? "Monto en divisa" : "Monto en bolívares"
              }
              value={rawAmount}
              onChange={(event) => setRawAmount(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  // En móvil, Enter/Listo del teclado virtual cierra el teclado
                  event.preventDefault();
                  (event.target as HTMLInputElement).blur();
                }
              }}
            />
          </div>

          <div className="calculator-result" aria-live="polite">
            <span className="calculator-result-label">Resultado</span>
            <span className="calculator-result-value">{resultText}</span>
            <span className="calculator-result-context">
              {rate !== null
                ? `1 ${option.currency} = ${formatRate(rate)}`
                : "Tasa no disponible"}
            </span>
            <span className="calculator-result-context">{contextLabel}</span>
          </div>
        </>
      )}
    </div>
  );
}
