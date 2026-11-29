import type { BaseCurrency, RateKey, RatesMap } from "../types";

interface AmountInputProps {
  base: BaseCurrency;
  onBaseChange: (base: BaseCurrency) => void;
  rawAmount: string;
  onAmountChange: (val: string) => void;
  rawAltDivisa: string;
  onAltDivisaChange: (val: string) => void;
  rates: RatesMap | null;
  overrides: Record<RateKey, number | null>;
  onOverrideChange: (key: RateKey, value: number | null) => void;
  onResetOverrides: () => void;
}

export function AmountInput({
  base,
  onBaseChange,
  rawAmount,
  onAmountChange,
  rawAltDivisa,
  onAltDivisaChange,
  rates,
  overrides,
  onOverrideChange,
  onResetOverrides,
}: AmountInputProps) {
  const hasOverrides = overrides.officialUsd !== null || overrides.officialEur !== null || overrides.parallel !== null;

  return (
    <div className="card" style={{ gap: "16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <label htmlFor="base-currency-select" style={{ fontSize: "14px", color: "var(--text-muted)", fontWeight: 500 }}>Moneda de referencia</label>
        <select
          id="base-currency-select"
          aria-label="Moneda de referencia"
          value={base}
          onChange={(e) => onBaseChange(e.target.value as BaseCurrency)}
          style={{ width: "130px", fontSize: "14px", padding: "6px 10px" }}
        >
          <option value="USD_BCV">USD BCV</option>
          <option value="EUR_BCV">EUR BCV</option>
          <option value="VES">Bolívares (Bs)</option>
        </select>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <label htmlFor="amount-input" style={{ fontSize: "13px", color: "var(--text-dim)" }}>
            {base === "USD_BCV" ? "Monto en USD (etiqueta BCV / comercio)" : base === "EUR_BCV" ? "Monto en EUR (etiqueta BCV)" : "Monto total en Bolívares (Bs)"}
          </label>
          {rawAmount && (
            <button
              type="button"
              onClick={() => onAmountChange("")}
              style={{ fontSize: "12px", color: "var(--emerald)", padding: "2px 6px" }}
            >
              Limpiar
            </button>
          )}
        </div>
        <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
          <input
            id="amount-input"
            type="text"
            inputMode="decimal"
            placeholder={base === "VES" ? "0,00 Bs" : "$ 0,00"}
            value={rawAmount}
            onChange={(e) => onAmountChange(e.target.value)}
            style={{ width: "100%", fontSize: "28px", fontWeight: 600, padding: "12px 16px", paddingRight: "40px" }}
            className="tabular-nums"
          />
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <label htmlFor="alt-divisa-input" style={{ fontSize: "13px", color: "var(--text-dim)" }}>
          {base === "VES" ? "Oferta alternativa en divisa USD (opcional)" : "Precio alternativo directo en divisa USD (opcional)"}
        </label>
        <input
          id="alt-divisa-input"
          type="text"
          inputMode="decimal"
          placeholder="Ej. 20 (si el comercio pide $20 exactos)"
          value={rawAltDivisa}
          onChange={(e) => onAltDivisaChange(e.target.value)}
          style={{ fontSize: "15px", padding: "10px 14px" }}
          className="tabular-nums"
        />
      </div>

      <details style={{ borderTop: "1px solid var(--border)", paddingTop: "12px" }}>
        <summary style={{ fontSize: "13px", color: "var(--text-muted)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>Ajustar tasas manualmente {hasOverrides && <span style={{ color: "var(--amber)" }}>(Personalizadas)</span>}</span>
          <span style={{ fontSize: "11px", color: "var(--text-dim)" }}>▼</span>
        </summary>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "12px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
            <div>
              <label style={{ fontSize: "11px", color: "var(--text-dim)" }} htmlFor="manual-usd-bcv">USD BCV</label>
              <input
                id="manual-usd-bcv"
                type="text"
                inputMode="decimal"
                placeholder={rates?.officialUsd.ask ? String(rates.officialUsd.ask) : "926.36"}
                value={overrides.officialUsd !== null ? String(overrides.officialUsd) : ""}
                onChange={(e) => {
                  const val = e.target.value.trim() === "" ? null : Number(e.target.value.replace(",", "."));
                  onOverrideChange("officialUsd", Number.isFinite(val) ? val : null);
                }}
                style={{ width: "100%", fontSize: "13px", padding: "6px 8px" }}
              />
            </div>
            <div>
              <label style={{ fontSize: "11px", color: "var(--text-dim)" }} htmlFor="manual-eur-bcv">EUR BCV</label>
              <input
                id="manual-eur-bcv"
                type="text"
                inputMode="decimal"
                placeholder={rates?.officialEur.ask ? String(rates.officialEur.ask) : "1016.86"}
                value={overrides.officialEur !== null ? String(overrides.officialEur) : ""}
                onChange={(e) => {
                  const val = e.target.value.trim() === "" ? null : Number(e.target.value.replace(",", "."));
                  onOverrideChange("officialEur", Number.isFinite(val) ? val : null);
                }}
                style={{ width: "100%", fontSize: "13px", padding: "6px 8px" }}
              />
            </div>
          </div>
          <div>
            <label style={{ fontSize: "11px", color: "var(--text-dim)" }} htmlFor="manual-parallel-ask">Paralelo P2P (Ask)</label>
            <input
              id="manual-parallel-ask"
              type="text"
              inputMode="decimal"
              placeholder={rates?.parallel.ask ? String(rates.parallel.ask) : "1084"}
              value={overrides.parallel !== null ? String(overrides.parallel) : ""}
              onChange={(e) => {
                const val = e.target.value.trim() === "" ? null : Number(e.target.value.replace(",", "."));
                onOverrideChange("parallel", Number.isFinite(val) ? val : null);
              }}
              style={{ width: "100%", fontSize: "13px", padding: "6px 8px" }}
            />
          </div>
          {hasOverrides && (
            <button
              type="button"
              className="btn"
              onClick={onResetOverrides}
              style={{ fontSize: "12px", height: "32px", alignSelf: "flex-start", color: "var(--amber)" }}
            >
              Restablecer tasas automáticas
            </button>
          )}
        </div>
      </details>
    </div>
  );
}
