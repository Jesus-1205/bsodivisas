import type { CompareResult } from "../types";
import { formatPercent, formatUsd, formatVes } from "../lib/format";

export interface VerdictCardProps {
  result: CompareResult;
}

export function VerdictCard({ result }: VerdictCardProps) {
  if (result.status === "empty") {
    return (
      <div className="card" style={{ textAlign: "center", padding: "28px 20px" }}>
        <p style={{ color: "var(--text-muted)", fontSize: "14px" }}>
          Ingresa un monto arriba para ver la recomendación instantánea en caja.
        </p>
      </div>
    );
  }

  if (result.status === "unavailable") {
    return (
      <div className="card" style={{ textAlign: "center", padding: "24px 20px", borderColor: "rgba(239, 68, 68, 0.4)" }}>
        <h3 style={{ color: "#ef4444", fontSize: "16px", margin: "0 0 6px 0" }}>Tasa no disponible</h3>
        <p style={{ color: "var(--text-muted)", fontSize: "13px" }}>
          La tasa <strong>{result.missingRate}</strong> requerida no está disponible. Puedes ingresarla manualmente arriba o verificar tu conexión.
        </p>
      </div>
    );
  }

  const isBolivares = result.winner === "bolivares";
  const isDivisas = result.winner === "divisas";
  const isEmpate = result.winner === "empate";

  const verdictTitle = isBolivares ? "Paga en Bolívares" : isDivisas ? "Paga en Divisas" : "Equivalente exacto";
  const verdictSubtitle = isBolivares
    ? "Te sale más barato entregar Bolívares al cambio oficial"
    : isDivisas
      ? "Te sale más barato pagar directamente con la divisa / efectivo"
      : "Ambas opciones cuestan prácticamente lo mismo";

  const cardClass = isBolivares ? "card verdict-card bolivares" : isDivisas ? "card verdict-card divisas" : "card verdict-card empate";

  return (
    <div className={cardClass}>
      <span className="verdict-badge">Recomendación en caja</span>
      <h2 className="verdict-title">{verdictTitle}</h2>
      <p className="verdict-subtitle">{verdictSubtitle}</p>

      <div style={{ margin: "12px 0", fontSize: "20px", fontWeight: 700, color: "var(--emerald)" }}>
        {isBolivares ? formatVes(result.vesToPay) : formatUsd(result.divisaCostUsd)}
      </div>

      <div className="verdict-stats">
        <div className="stat-item">
          <span className="stat-label">Equivalente USD</span>
          <span className="stat-value">{formatUsd(result.parallelCostUsd)}</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Ahorro estimado</span>
          <span className="stat-value highlight">
            {formatUsd(result.savingsUsd)} ({formatPercent(result.savingsPercent)})
          </span>
        </div>
      </div>
    </div>
  );
}
