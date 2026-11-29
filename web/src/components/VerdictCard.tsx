import { formatUsd, formatVes, formatPercent } from "../lib/format";
import type { CompareResult } from "../types";

interface VerdictCardProps {
  result: CompareResult;
}

export function VerdictCard({ result }: VerdictCardProps) {
  if (result.status === "empty") {
    return (
      <div className="card verdict-card">
        <span className="verdict-badge">Esperando monto</span>
        <h2 className="verdict-title">Ingresa una cantidad</h2>
        <p className="verdict-subtitle">El veredicto aparecerá al instante en pantalla.</p>
      </div>
    );
  }

  if (result.status === "unavailable") {
    const rateNames: Record<string, string> = {
      officialUsd: "USD BCV",
      officialEur: "EUR BCV",
      parallel: "Paralelo P2P",
    };
    return (
      <div className="card verdict-card" style={{ borderColor: "rgba(239, 68, 68, 0.4)" }}>
        <span className="verdict-badge" style={{ background: "rgba(239, 68, 68, 0.15)", color: "#ef4444" }}>
          Tasa no disponible
        </span>
        <h2 className="verdict-title">Falta {rateNames[result.missingRate] || result.missingRate}</h2>
        <p className="verdict-subtitle">Ajusta la tasa manualmente arriba para poder calcular.</p>
      </div>
    );
  }

  const { winner, vesToPay, parallelCostUsd, divisaCostUsd, savingsUsd, savingsPercent } = result;

  const isBolivares = winner === "bolivares";
  const isDivisas = winner === "divisas";
  const isTie = winner === "empate";

  const winnerLabel = isBolivares
    ? "Paga en Bolívares"
    : isDivisas
    ? "Paga en Divisas"
    : "Es equivalente";

  const subtitleLabel = isBolivares
    ? "Te sale más barato entregar Bolívares al cambio oficial"
    : isDivisas
    ? "Te sale más barato pagar directamente en Divisas"
    : "Ambas formas cuestan prácticamente lo mismo";

  return (
    <div className={`card verdict-card ${winner}`}>
      <span className="verdict-badge">Recomendación en caja</span>
      <h2 className="verdict-title">{winnerLabel}</h2>
      <p className="verdict-subtitle">{subtitleLabel}</p>

      {isBolivares && (
        <div style={{ margin: "12px 0", fontSize: "20px", fontWeight: "700", color: varCss("--emerald") }}>
          {formatVes(vesToPay)}
        </div>
      )}

      {isDivisas && (
        <div style={{ margin: "12px 0", fontSize: "20px", fontWeight: "700", color: varCss("--emerald") }}>
          {formatUsd(divisaCostUsd)}
        </div>
      )}

      {isTie && (
        <div style={{ margin: "12px 0", fontSize: "16px", fontWeight: "600", color: varCss("--text-muted") }}>
          {formatVes(vesToPay)} / {formatUsd(divisaCostUsd)}
        </div>
      )}

      <div className="verdict-stats">
        <div className="stat-item">
          <span className="stat-label">Equivalente USD</span>
          <span className="stat-value">{formatUsd(parallelCostUsd)}</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Ahorro estimado</span>
          <span className={`stat-value ${!isTie ? "highlight" : ""}`}>
            {isTie ? "$0.00 (0%)" : `${formatUsd(savingsUsd)} (${formatPercent(savingsPercent)})`}
          </span>
        </div>
      </div>
    </div>
  );
}

function varCss(name: string): string {
  return name === "--emerald" ? "#10b981" : "#fafafa";
}
