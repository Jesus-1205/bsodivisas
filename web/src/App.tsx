import { useEffect, useRef, useState } from "react";
import { useRates } from "./hooks/useRates";
import { useInstallPrompt } from "./hooks/useInstallPrompt";
import { parseDecimalInput } from "./lib/parse";
import { resolveEffectiveRates, comparePayment } from "./lib/compare";
import { Header } from "./components/Header";
import { AmountInput } from "./components/AmountInput";
import { VerdictCard } from "./components/VerdictCard";
import { RatesTransparency } from "./components/RatesTransparency";
import { Footer } from "./components/Footer";
import { CalculatorDrawer } from "./components/CalculatorDrawer";
import type { BaseCurrency, RateOverrides, RateKey } from "./types";
import "./index.css";

export function App() {
  const ratesQuery = useRates();
  const install = useInstallPrompt();

  const [base, setBase] = useState<BaseCurrency>("USD_BCV");
  const [rawAmount, setRawAmount] = useState<string>("");
  const [rawAltDivisa, setRawAltDivisa] = useState<string>("");
  const [overrides, setOverrides] = useState<RateOverrides>({});
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const appRef = useRef<HTMLDivElement>(null);

  const amount = parseDecimalInput(rawAmount);
  const altDivisaUsd = parseDecimalInput(rawAltDivisa);

  const effectiveRates = resolveEffectiveRates(ratesQuery.rates, overrides);
  const result = comparePayment({ base, amount, altDivisaUsd }, effectiveRates);

  const handleOverrideChange = (key: RateKey, val: number | null) => {
    setOverrides((prev) => ({ ...prev, [key]: val }));
  };

  const handleResetOverrides = () => {
    setOverrides({});
  };

  useEffect(() => {
    const node = appRef.current;
    if (!node) return;
    if (calculatorOpen) node.setAttribute("inert", "");
    else node.removeAttribute("inert");
    return () => node.removeAttribute("inert");
  }, [calculatorOpen]);

  return (
    <>
      <div
        ref={appRef}
        className={`app-container${result.status !== "empty" ? " is-comparing" : ""}`}
      >
        <Header
          dataState={ratesQuery.dataState}
          savedAt={ratesQuery.savedAt}
          generatedAt={ratesQuery.generatedAt}
          isRefreshing={ratesQuery.isRefreshing}
          onRefresh={ratesQuery.refresh}
          onOpenCalculator={() => setCalculatorOpen(true)}
        />
        <main className="main-layout">
          <section className="comparator-column" aria-label="Comparador de pago">
            <AmountInput
              base={base}
              onBaseChange={setBase}
              rawAmount={rawAmount}
              onAmountChange={setRawAmount}
              rawAltDivisa={rawAltDivisa}
              onAltDivisaChange={setRawAltDivisa}
              rates={ratesQuery.rates}
              overrides={overrides}
              onOverrideChange={handleOverrideChange}
              onResetOverrides={handleResetOverrides}
            />
            <VerdictCard result={result} />
          </section>

          <aside className="rates-column" aria-label="Tasas referenciales y fórmula">
            <RatesTransparency
              rates={ratesQuery.rates}
              generatedAt={ratesQuery.generatedAt}
              result={result}
              base={base}
              amount={amount}
            />
          </aside>
        </main>
        <Footer install={install} />
      </div>
      <CalculatorDrawer
        open={calculatorOpen}
        rates={ratesQuery.rates}
        referenceIso={ratesQuery.generatedAt ?? ratesQuery.savedAt}
        onClose={() => setCalculatorOpen(false)}
      />
    </>
  );
}

export default App;
