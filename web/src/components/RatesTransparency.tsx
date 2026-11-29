import type { RatesMap, RateOverrides } from "../types";
import { formatRate, formatRelativeAge } from "../lib/format";

interface RatesTransparencyProps {
  rates: RatesMap | null;
  overrides?: RateOverrides;
  generatedAt: string | null;
}

export function RatesTransparency({ rates, overrides = {}, generatedAt }: RatesTransparencyProps) {
  const getRateDisplay = (key: keyof RatesMap, fallbackName: string) => {
    const overrideVal = overrides[key];
    const quote = rates?.[key];
    const val = overrideVal ?? quote?.ask ?? null;
    const isOverride = overrideVal !== null && overrideVal !== undefined;
    return {
      name: fallbackName,
      value: val ? formatRate(val) : "N/D",
      source: isOverride ? "Personalizada" : (quote?.source ?? "fuente externa"),
      isOverride,
    };
  };

  const usd = getRateDisplay("officialUsd", "USD BCV");
  const eur = getRateDisplay("officialEur", "EUR BCV");
  const parallel = getRateDisplay("parallel", "Paralelo P2P");

  return (
    <div className="card">
      <div className="transparency-header">Tasas referenciales</div>
      <div className="rates-grid">
        <div className="rate-box">
          <div className="rate-box-title">{usd.name}</div>
          <div className="rate-box-value">{usd.value}</div>
          <div className="rate-box-meta">
            {usd.source} {usd.isOverride && <span className="badge-override">(Manual)</span>}
          </div>
        </div>

        <div className="rate-box">
          <div className="rate-box-title">{eur.name}</div>
          <div className="rate-box-value">{eur.value}</div>
          <div className="rate-box-meta">
            {eur.source} {eur.isOverride && <span className="badge-override">(Manual)</span>}
          </div>
        </div>

        <div className="rate-box">
          <div className="rate-box-title">{parallel.name}</div>
          <div className="rate-box-value">{parallel.value}</div>
          <div className="rate-box-meta">
            {parallel.source} {parallel.isOverride && <span className="badge-override">(Manual)</span>}
          </div>
        </div>
      </div>

      <details className="formula-details">
        <summary className="formula-summary">Ver fórmula de cálculo</summary>
        <div className="formula-content">
          Veredicto: comparamos el costo real en Bolívares (usando tasas BCV para base Bs o Divisa BCV) contra el equivalente en USD calculado a través de la tasa paralela (ask). El "Ahorro" es la diferencia absoluta entre el costo en divisa elegido y el equivalente en USD en el mercado paralelo.
        </div>
      </details>
      <div className="transparency-age" style={{ fontSize: "11px", color: "var(--text-dim)", marginTop: "8px", textAlign: "right" }}>
        Actualizado {formatRelativeAge(generatedAt)}
      </div>
    </div>
  );
}
