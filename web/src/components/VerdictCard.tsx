import type { CompareResult } from "../types";
import { formatUsd, formatVes, formatPercent } from "../lib/format";

interface VerdictCardProps {
  result: CompareResult;
}

export function VerdictCard({ result }: VerdictCardProps) {
  if (result.status === "empty") {
    return (
      <div className="card" style={{ textAlign: "center", padding: "24px" }}>
        <div style={{ fontWeight: 600, color: "var(--text-h)" }}>Ingresa un monto para comparar</div>
        <div style={{ fontSize: "13px", color: "var(--text-dim)", marginTop: "4px" }}>El veredicto aparecerá al instante en pantalla.</div>
      </div>
    );
  }

  if (result.status === "unavailable") {
    return (
      <div className="card" style={{ textAlign: "center", padding: "24px", borderColor: "var(--warning)" }}>
        <div style={{ fontWeight: 600, color: "var(--warning)" }}>Tasa no disponible</div>
        <div style={{ fontSize: "13px", color: "var(--text-dim)", marginTop: "4px" }}>
          Falta la tasa <code>{result.missingRate}</code>. Intenta refrescar las tasas.
        </div>
      </div>
    );
  }

  const isBolivares = result.winner === "bolivares";
  const isDivisas = result.winner === "divisas";
  const isTie = result.winner === "empate";

  return (
    <div
      className="card"
      style={{
        textAlign: "center",
        padding: "24px",
        borderColor: isBolivares || isDivisas ? "var(--accent)" : "var(--border)",
        background: isBolivares || isDivisas ? "var(--accent-bg)" : "var(--bg-card)",
      }}
    >
      <div
        style={{
          fontFamily: "var(--mono)",
          fontSize: "12px",
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: "0.8px",
          color: isBolivares || isDivisas ? "var(--accent)" : "var(--text-dim)",
          marginBottom: "12px",
        }}
      >
        {isBolivares && "CONVIENE PAGAR EN BOLÍVARES"}
        {isDivisas && "CONVIENE PAGAR EN DIVISAS"}
        {isTie && "EMPATE TÉCNICO"}
      </div>

      <div style={{ fontSize: "32px", fontWeight: 700, fontFamily: "var(--sans)", color: "var(--text-h)", letterSpacing: "-1px" }}>
        {isBolivares && formatVes(result.vesToPay)}
        {isDivisas && formatUsd(result.divisaCostUsd)}
        {isTie && "Mismo costo"}
      </div>

      <div style={{ fontSize: "13px", color: "var(--text)", marginTop: "6px" }}>
        {isBolivares && `Equivalente a ${formatUsd(result.parallelCostUsd)} en paralelo`}
        {isDivisas && `Frente a ${formatVes(result.vesToPay)} en Bolívares`}
        {isTie && "La diferencia es menor al umbral de empate"}
      </div>

      {!isTie && (
        <div
          style={{
            display: "inline-block",
            marginTop: "16px",
            padding: "6px 12px",
            borderRadius: "999px",
            background: "rgba(16, 185, 129, 0.15)",
            color: "var(--accent)",
            fontSize: "13px",
            fontWeight: 600,
          }}
        >
          Ahorro estimado: <strong>{formatUsd(result.savingsUsd)}</strong> ({formatPercent(result.savingsPercent)})
        </div>
      )}
    </div>
  );
}
