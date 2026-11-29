import type { CompareResult } from "../types";

interface VerdictCardProps {
  result: CompareResult | null;
}

export function VerdictCard({ result }: VerdictCardProps) {
  if (!result || !result.hasValidInput || !result.winner) {
    return (
      <div className="card" style={{ textAlign: "center", padding: "24px 16px", color: "var(--text-dim)" }}>
        <p style={{ margin: 0, fontSize: "14px" }}>Ingresa un monto para comparar qué conviene pagar.</p>
      </div>
    );
  }

  const { winner, recommendationTitle, subtitle, targetAmountFormatted, alternativeAmountFormatted, savingsUsdFormatted, savingsPercentFormatted } = result;

  const isBolivares = winner === "bolivares";
  const accentColor = isBolivares ? "var(--emerald)" : "var(--text)";
  const bgAccent = isBolivares ? "var(--emerald-bg)" : "rgba(255, 255, 255, 0.04)";
  const borderColor = isBolivares ? "var(--emerald-border)" : "var(--border)";

  return (
    <div
      className="card"
      style={{
        backgroundColor: bgAccent,
        borderColor: borderColor,
        padding: "20px",
        gap: "14px",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span
          style={{
            fontSize: "12px",
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.5px",
            color: accentColor,
          }}
        >
          {recommendationTitle}
        </span>
        {savingsPercentFormatted && (
          <span className="badge" style={{ borderColor: isBolivares ? "var(--emerald-border)" : "var(--border)" }}>
            Ahorro ~{savingsPercentFormatted}
          </span>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
        <div style={{ fontSize: "32px", fontWeight: 700, letterSpacing: "-0.5px" }} className="tabular-nums">
          {targetAmountFormatted}
        </div>
        <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>
          {subtitle}
        </div>
      </div>

      {alternativeAmountFormatted && savingsUsdFormatted && (
        <div style={{ borderTop: "1px solid var(--border)", paddingTop: "10px", display: "flex", justifyContent: "space-between", fontSize: "13px", color: "var(--text-dim)" }}>
          <span>Frente a alternativa: <strong className="tabular-nums" style={{ color: "var(--text)" }}>{alternativeAmountFormatted}</strong></span>
          <span style={{ color: "var(--emerald)" }}>Ahorras ~{savingsUsdFormatted}</span>
        </div>
      )}
    </div>
  );
}
