import type { BaseCurrency, RateOverrides } from "../types";

export interface AmountInputProps {
  base: BaseCurrency;
  onBaseChange: (base: BaseCurrency) => void;
  amountStr: string;
  onAmountChange: (val: string) => void;
  altDivisaStr: string;
  onAltDivisaChange: (val: string) => void;
  overrides: RateOverrides;
  onOverridesChange: (overrides: RateOverrides) => void;
}

export function AmountInput({
  base,
  onBaseChange,
  amountStr,
  onAmountChange,
  altDivisaStr,
  onAltDivisaChange,
  overrides,
  onOverridesChange,
}: AmountInputProps) {
  const isCustom = overrides.officialUsd !== null || overrides.officialEur !== null || overrides.parallel !== null;

  return (
    <div className="card" style={{ gap: "16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <label htmlFor="base-currency-select" style={{ fontSize: "14px", color: "var(--text-muted)", fontWeight: 500 }}>
          Moneda de referencia
        </label>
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
            {base === "USD_BCV" ? "Monto en USD (etiqueta BCV / comercio)" : base === "EUR_BCV" ? "Monto en EUR (etiqueta BCV / comercio)" : "Monto total en Bolívares (Bs)"}
          </label>
          <button
            type="button"
            onClick={() => onAmountChange("")}
            style={{ fontSize: "12px", color: "var(--emerald)", padding: "2px 6px" }}
          >
            Limpiar
          </button>
        </div>
        <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
          <input
            id="amount-input"
            type="text"
            inputMode="decimal"
            placeholder={base === "VES" ? "Bs 0,00" : "$ 0,00"}
            value={amountStr}
            onChange={(e) => onAmountChange(e.target.value)}
            className="tabular-nums"
            style={{ width: "100%", fontSize: "28px", fontWeight: 600, padding: "12px 40px 12px 16px" }}
          />
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <label htmlFor="alt-divisa-input" style={{ fontSize: "13px", color: "var(--text-dim)" }}>
          Precio alternativo directo en divisa USD (opcional)
        </label>
        <input
          id="alt-divisa-input"
          type="text"
          inputMode="decimal"
          placeholder="Ej. 20 (si el comercio pide $20 exactos)"
          value={altDivisaStr}
          onChange={(e) => onAltDivisaChange(e.target.value)}
          className="tabular-nums"
          style={{ fontSize: "15px", padding: "10px 14px" }}
        />
      </div>

      <details style={{ borderTop: "1px solid var(--border)", paddingTop: "12px" }}>
        <summary style={{ fontSize: "13px", color: "var(--text-muted)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>
            Ajustar tasas manualmente{" "}
            {isCustom && <span style={{ color: "var(--amber)" }}>(Personalizadas)</span>}
          </span>
          <span style={{ fontSize: "11px", color: "var(--text-dim)" }}>▼</span>
        </summary>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "12px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
            <div>
              <label htmlFor="manual-usd-bcv" style={{ fontSize: "11px", color: "var(--text-dim)" }}>USD BCV</label>
              <input
                id="manual-usd-bcv"
                type="text"
                inputMode="decimal"
                placeholder="926.3592"
                value={overrides.officialUsd ?? ""}
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : null;
                  onOverridesChange({ ...overrides, officialUsd: Number.isNaN(val) ? null : val });
                }}
                style={{ width: "100%", fontSize: "13px", padding: "6px 8px" }}
              />
            </div>
            <div>
              <label htmlFor="manual-eur-bcv" style={{ fontSize: "11px", color: "var(--text-dim)" }}>EUR BCV</label>
              <input
                id="manual-eur-bcv"
                type="text"
                inputMode="decimal"
                placeholder="1016.8644"
                value={overrides.officialEur ?? ""}
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : null;
                  onOverridesChange({ ...overrides, officialEur: Number.isNaN(val) ? null : val });
                }}
                style={{ width: "100%", fontSize: "13px", padding: "6px 8px" }}
              />
            </div>
          </div>
          <div>
            <label htmlFor="manual-parallel-ask" style={{ fontSize: "11px", color: "var(--text-dim)" }}>Paralelo P2P (Ask)</label>
            <input
              id="manual-parallel-ask"
              type="text"
              inputMode="decimal"
              placeholder="1084"
              value={overrides.parallel ?? ""}
              onChange={(e) => {
                const val = e.target.value ? Number(e.target.value) : null;
                onOverridesChange({ ...overrides, parallel: Number.isNaN(val) ? null : val });
              }}
              style={{ width: "100%", fontSize: "13px", padding: "6px 8px" }}
            />
          </div>
          <button
            type="button"
            onClick={() => onOverridesChange({ officialUsd: null, officialEur: null, parallel: null })}
            className="btn"
            style={{ fontSize: "12px", height: "32px", alignSelf: "flex-start", color: "var(--amber)" }}
          >
            Restablecer tasas automáticas
          </button>
        </div>
      </details>
    </div>
  );
}
