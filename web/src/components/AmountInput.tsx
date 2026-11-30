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

export function AmountInput({
  base,
  onBaseChange,
  rawAmount,
  onAmountChange,
  rawAltDivisa,
  onAltDivisaChange,
  rates: _rates,
  overrides,
  onOverrideChange: _onOverrideChange,
  onResetOverrides: _onResetOverrides,
}: AmountInputProps) {
  const hasOverrides = Object.values(overrides).some((v) => v !== null && v !== undefined);
  void hasOverrides;

  return (
    <div className="card input-group" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: "12px", padding: "16px" }}>
      <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
        <select
          value={base}
          onChange={(e) => onBaseChange(e.target.value as BaseCurrency)}
          style={{ background: "rgba(255,255,255,0.05)", border: "1px solid var(--card-border)", borderRadius: "8px", padding: "8px", color: "white" }}
        >
          <option value="USD_BCV">USD BCV</option>
          <option value="EUR_BCV">EUR BCV</option>
          <option value="VES">Bolívares (Bs)</option>
        </select>
        <input
          type="text"
          inputMode="decimal"
          aria-label="Monto en USD"
          placeholder="0.00"
          value={rawAmount}
          onChange={(e) => onAmountChange(e.target.value)}
          style={{ flex: 1, background: "rgba(255,255,255,0.03)", border: "1px solid var(--card-border)", borderRadius: "8px", padding: "8px 12px", fontSize: "20px", color: "white" }}
        />
      </div>
      
      <div className="secondary-input-row" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "13px", color: "var(--text-muted)", background: "rgba(255, 255, 255, 0.02)", padding: "8px 12px", borderRadius: "8px", border: "1px dashed var(--card-border)" }}>
        <span>Oferta alternativa en divisa ($)</span>
        <input
          type="text"
          inputMode="decimal"
          style={{ background: "rgba(255, 255, 255, 0.05)", border: "1px solid var(--card-border)", borderRadius: "6px", padding: "4px 8px", width: "100px", textAlign: "right", fontSize: "14px", color: "white" }}
          placeholder="Opcional"
          value={rawAltDivisa}
          onChange={(e) => onAltDivisaChange(e.target.value)}
          aria-label="Oferta alternativa en divisa"
        />
      </div>
    </div>
  );
}
