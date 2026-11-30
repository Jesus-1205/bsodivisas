import { formatRate } from "../lib/format";
import type { RatesMap } from "../types";

interface RatesTransparencyProps {
  rates: RatesMap | null;
  generatedAt?: string | null;
}

export function RatesTransparency({ rates }: RatesTransparencyProps) {
  if (!rates) return null;

  const rateItems = [
    { key: "officialUsd", title: "USD BCV", rate: rates.officialUsd },
    { key: "officialEur", title: "EUR BCV", rate: rates.officialEur },
    { key: "parallel", title: "Paralelo", rate: rates.parallel },
  ];

  return (
    <div className="card">
      <div className="transparency-header">Tasas referenciales</div>
      <div className="rates-grid">
        {rateItems.map(({ title, rate }) => (
          <div key={title} className="rate-box">
            <div className="rate-box-title">{title}</div>
            <div className="rate-box-value">
              {rate.ask ? formatRate(rate.ask) : "---"}
            </div>
            <div className="rate-box-meta">
              {rate.source === "criptoya" ? "CriptoYa" : rate.source === "dolarapi" ? "DolarApi" : "---"}
            </div>
          </div>
        ))}
      </div>
      <details className="formula-details">
        <summary className="formula-summary">Ver fórmula de cálculo</summary>
        <div className="formula-content">
          Veredicto: comparamos el costo real en Bolívares (usando tasas BCV para base Bs o Divisa BCV) contra el equivalente en USD calculado a través de la tasa paralela (ask). El "Ahorro" es la diferencia absoluta entre el costo en divisa elegido y el equivalente en USD en el mercado paralelo.
        </div>
      </details>
    </div>
  );
}
