import { parseDecimalInput } from "../lib/parse";
import type { BaseCurrency, RateOverrides, RatesMap, RateKey } from "../types";

interface AmountInputProps {
  base: BaseCurrency;
  onBaseChange: (base: BaseCurrency) => void;
  rawAmount: string;
  onAmountChange: (val: string) => void;
  rawAltDivisa: string;
  onAltDivisaChange: (val: string) => void;
  rates: RatesMap | null;
  overrides: RateOverrides;
  onOverrideChange: (key: RateKey, val: number | null) => void;
  onResetOverrides: () => void;
}

const BASE_OPTIONS: Array<{ value: BaseCurrency; label: string; unit: string }> = [
  { value: "USD_BCV", label: "USD BCV", unit: "USD BCV" },
  { value: "EUR_BCV", label: "EUR BCV", unit: "EUR BCV" },
  { value: "VES", label: "Bs", unit: "Bs" },
];

export function AmountInput({
  base,
  onBaseChange,
  rawAmount,
  onAmountChange,
  rawAltDivisa,
  onAltDivisaChange,
  rates: _rates,
  overrides: _overrides,
  onOverrideChange: _onOverrideChange,
  onResetOverrides: _onResetOverrides,
}: AmountInputProps) {
  const activeOption = BASE_OPTIONS.find((opt) => opt.value === base) ?? BASE_OPTIONS[0];
  const parsedAmount = parseDecimalInput(rawAmount);
  const divisaPlaceholder =
    (base === "USD_BCV" || base === "EUR_BCV") && parsedAmount !== null && parsedAmount > 0
      ? rawAmount.trim()
      : "0,00";

  return (
    <div className="card input-card">
      <div className="field-block">
        <div className="field-header">
          <label className="field-label" htmlFor="bcv-amount-input">
            Precio en BCV / Bolívares
          </label>
          <span className="field-unit-tag">{activeOption.unit}</span>
        </div>

        <div className="segmented-control" role="group" aria-label="Moneda del precio en BCV o Bolívares">
          {BASE_OPTIONS.map((option) => {
            const isActive = base === option.value;
            return (
              <button
                key={option.value}
                type="button"
                className={`segment-btn${isActive ? " active" : ""}`}
                aria-pressed={isActive}
                onClick={() => onBaseChange(option.value)}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="amount-input-wrap">
          <input
            id="bcv-amount-input"
            className="amount-input"
            type="text"
            inputMode="decimal"
            placeholder="0,00"
            value={rawAmount}
            onChange={(e) => onAmountChange(e.target.value)}
          />
          {rawAmount !== "" && (
            <button
              type="button"
              className="clear-btn"
              onClick={() => onAmountChange("")}
              aria-label="Limpiar precio en BCV / Bolívares"
            >
              ×
            </button>
          )}
        </div>
      </div>

      <div className="field-divider" aria-hidden="true">
        <span>vs</span>
      </div>

      <div className="field-block">
        <div className="field-header">
          <label className="field-label" htmlFor="divisa-amount-input">
            Precio en Divisa (USD / USDT)
          </label>
          <span className="field-unit-tag">USD / USDT</span>
        </div>

        <div className="amount-input-wrap">
          <input
            id="divisa-amount-input"
            className="amount-input"
            type="text"
            inputMode="decimal"
            placeholder={divisaPlaceholder}
            value={rawAltDivisa}
            onChange={(e) => onAltDivisaChange(e.target.value)}
          />
          {rawAltDivisa !== "" && (
            <button
              type="button"
              className="clear-btn"
              onClick={() => onAltDivisaChange("")}
              aria-label="Limpiar precio en Divisa"
            >
              ×
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
