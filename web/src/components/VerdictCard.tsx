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
    <div className={`card verdict-card${isWinner ? " verdict-card-winner" : ""}`}>
      <div className={`verdict-label${isWinner ? " verdict-label-winner" : ""}`}>
        {isBolivares && "CONVIENE PAGAR EN BOLÍVARES"}
        {isDivisas && "CONVIENE PAGAR EN DIVISAS"}
        {isTie && "EMPATE TÉCNICO"}
      </div>

      <div className="verdict-amount">
        {isBolivares && formatUsd(result.parallelCostUsd)}
        {isDivisas && formatUsd(result.divisaCostUsd)}
        {isTie && formatUsd(result.parallelCostUsd)}
      </div>

      <div className="verdict-subtitle">
        {isTie
          ? "La diferencia es menor al umbral de empate"
          : `Frente a ${formatVes(result.vesToPay)} en Bolívares`}
      </div>

      {!isTie && (
        <div className="verdict-savings">
          Ahorro estimado: <strong>{formatUsd(result.savingsUsd)}</strong> (~{formatVes(savingsVes)})
        </div>
      )}
    </div>
  );
}
