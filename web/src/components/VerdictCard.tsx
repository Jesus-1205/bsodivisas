import type { CompareResult } from "../types";
import { formatUsd, formatVes } from "../lib/format";

interface VerdictCardProps {
  result: CompareResult;
}

export function VerdictCard({ result }: VerdictCardProps) {
  if (result.status === "empty") {
    return (
      <div className="card verdict-card">
        <div className="verdict-title">Ingresa un monto para comparar</div>
        <div className="verdict-subtitle">El veredicto aparecerá al instante en pantalla.</div>
      </div>
    );
  }

  if (result.status === "unavailable") {
    return (
      <div className="card verdict-card verdict-card-warning">
        <div className="verdict-title verdict-title-warning">Tasa no disponible</div>
        <div className="verdict-subtitle">
          Falta la tasa <code>{result.missingRate}</code>. Intenta refrescar las tasas.
        </div>
      </div>
    );
  }

  const isBolivares = result.winner === "bolivares";
  const isDivisas = result.winner === "divisas";
  const isTie = result.winner === "empate";
  const isWinner = isBolivares || isDivisas;

  const savingsVes = result.savingsUsd * result.parallelRateUsed;

  return (
<div className={`card verdict-card${!isTie && isWinner ? (isBolivares ? " verdict-card-bolivares" : " verdict-card-winner") : ""}`}>
      <div className={`verdict-label${!isTie && isWinner ? (isBolivares ? " verdict-label-bolivares" : " verdict-label-winner") : ""}`}>
        {isTie ? (
          <strong style={{ letterSpacing: "0.1rem" }}>EMPATE TÉCNICO</strong>
        ) : (
          <>
            CONVIENE PAGAR{" "}
            <strong style={{ letterSpacing: "0.1rem" }}>
              {isBolivares ? "BOLÍVARES" : "DIVISAS"}
            </strong>
          </>
        )}
      </div>

      <div className="verdict-amount">
        {isBolivares && formatUsd(result.parallelCostUsd)}
        {isDivisas && formatUsd(result.divisaCostUsd)}
        {isTie && formatUsd(result.parallelCostUsd)}
      </div>

      <div className="verdict-subtitle">
        {isTie
          ? "La diferencia es menor al umbral de empate"
          : isBolivares
            ? `Frente a ${formatUsd(result.divisaCostUsd)} si pagas en divisas${result.usedDefaultDivisaAssumption ? " (ref. 1:1)" : ""}`
            : `Frente a ${formatUsd(result.parallelCostUsd)} si pagas en bolívares`}
      </div>

      {!isTie && (
        <div className={`verdict-savings${isBolivares ? " verdict-savings-bolivares" : ""}`}>
          Ahorro estimado: <strong>{formatUsd(result.savingsUsd)}</strong> (~{formatVes(savingsVes)})
        </div>
      )}
    </div>
  );
}
