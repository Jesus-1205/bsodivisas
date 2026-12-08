import { formatCaracasDateLong, formatExactDate, formatPercent, formatRate, formatRelativeAge, formatUsd, formatVes } from "../lib/format";
import { formatSourceLabel } from "../lib/labels";
import { formatOfficialMeta } from "../lib/vigencia";
import type { BaseCurrency, CompareResult, RatesMap } from "../types";

interface RatesTransparencyProps {
  rates: RatesMap | null;
  generatedAt?: string | null;
  result: CompareResult;
  base: BaseCurrency;
  amount: number | null;
}

export function RatesTransparency({
  rates,
  generatedAt,
  result,
  base,
  amount,
}: RatesTransparencyProps) {
  if (!rates) return null;

  const officialItems = [
    { key: "officialUsd", title: "USD BCV", rate: rates.officialUsd },
    { key: "officialEur", title: "EUR BCV", rate: rates.officialEur },
  ];

  const parallelIso = rates.parallel.asOf ?? rates.parallel.fetchedAt ?? generatedAt ?? null;
  const parallelAge = formatRelativeAge(parallelIso);
  const parallelExactDate = formatExactDate(parallelIso);

  return (
    <div className="card rates-card">
      <div className="transparency-header">
        <span>Tasas referenciales</span>
      </div>

      <div className="rates-rows">
        {officialItems.map(({ key, title, rate }) => {
          const meta = formatOfficialMeta({
            source: rate.source,
            asOf: rate.asOf,
            referenceIso: generatedAt ?? null,
          });

          const valueDateLong = formatCaracasDateLong(rate.asOf);
          const fetchedLong = formatExactDate(rate.fetchedAt, "America/Caracas");
          const titleAttr = [
            valueDateLong ? `Fecha valor: ${valueDateLong}` : null,
            fetchedLong ? `Consultada: ${fetchedLong}` : null,
          ]
            .filter(Boolean)
            .join(" · ") || undefined;

          return (
            <div key={key} className="rate-row">
              <span className="rate-row-label">{title}</span>
              <div className="rate-row-right">
                <div className="rate-row-values">
                  <span>{rate.ask ? formatRate(rate.ask) : "---"}</span>
                </div>
                <div className="rate-row-meta">
                  <span title={titleAttr}>{meta}</span>
                </div>
              </div>
            </div>
          );
        })}

        <div className="rate-row">
          <span className="rate-row-label">Paralelo / Binance</span>
          <div className="rate-row-right">
            <div className="rate-row-values">
              <span>{rates.parallel.ask ? formatRate(rates.parallel.ask) : "---"}</span>
            </div>
            <div className="rate-row-meta">
              {formatSourceLabel(rates.parallel.source)} · <span title={parallelExactDate}>{parallelAge}</span>
            </div>
          </div>
        </div>
      </div>

      <details className="formula-details">
        <summary className="formula-summary">
          <span>Ver fórmula de cálculo</span>
          <span className="formula-chevron" aria-hidden="true">▾</span>
        </summary>
        <div className="formula-content">
          {result.status === "ready" ? (
            <>
              <div className="formula-step">
                <span>
                  {result.officialRateUsed !== null
                    ? `Conversión a Bs (${base === "EUR_BCV" ? "EUR BCV" : "USD BCV"})`
                    : "Monto en Bs"}
                </span>
                <span className="formula-step-value">
                  {result.officialRateUsed !== null
                    ? `${amount ?? 0} × ${formatRate(result.officialRateUsed)} = ${formatVes(result.vesToPay)}`
                    : formatVes(result.vesToPay)}
                </span>
              </div>

              <div className="formula-step">
                <span>Equivalente paralelo (ask)</span>
                <span className="formula-step-value">
                  {formatVes(result.vesToPay)} ÷ {formatRate(result.parallelRateUsed)} ={" "}
                  {formatUsd(result.parallelCostUsd)}
                </span>
              </div>

              <div className="formula-step">
                <span>Precio en divisa</span>
                <span className="formula-step-value">
                  {formatUsd(result.divisaCostUsd)}
                  {result.usedDefaultDivisaAssumption ? " (ref. 1:1)" : ""}
                </span>
              </div>

              <div className="formula-step highlight">
                <span>Diferencia final</span>
                <span className="formula-step-value">
                  {result.winner === "empate"
                    ? `${formatUsd(result.savingsUsd)} (empate)`
                    : `${formatUsd(Math.max(result.divisaCostUsd, result.parallelCostUsd))} − ${formatUsd(
                        Math.min(result.divisaCostUsd, result.parallelCostUsd)
                      )} = ${formatUsd(result.savingsUsd)} (${formatPercent(result.savingsPercent)})`}
                </span>
              </div>
            </>
          ) : result.status === "empty" ? (
            <div className="formula-step">
              <span>Ingresa un monto válido para ver el desglose numérico.</span>
            </div>
          ) : (
            <div className="formula-step">
              <span>Falta la tasa requerida ({result.missingRate}) para completar el desglose.</span>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
