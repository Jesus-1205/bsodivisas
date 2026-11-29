import { useState } from "react";
import { useRates } from "./hooks/useRates";
import { useInstallPrompt } from "./hooks/useInstallPrompt";
import { parseDecimalInput } from "./lib/parse";
import { resolveEffectiveRates, comparePayment } from "./lib/compare";
import { Header } from "./components/Header";
import { AmountInput } from "./components/AmountInput";
import { VerdictCard } from "./components/VerdictCard";
import { RatesTransparency } from "./components/RatesTransparency";
import { Footer } from "./components/Footer";
import type { BaseCurrency, RateOverrides } from "./types";
import "./index.css";

export function App() {
  const ratesQuery = useRates();
  const install = useInstallPrompt();

  const [base, setBase] = useState<BaseCurrency>("USD_BCV");
  const [rawAmount, setRawAmount] = useState<string>("100");
  const [rawAltDivisa, setRawAltDivisa] = useState<string>("");
  const [overrides, setOverrides] = useState<RateOverrides>({});

  const amount = parseDecimalInput(rawAmount);
  const altDivisaUsd = parseDecimalInput(rawAltDivisa);

  const effectiveRates = resolveEffectiveRates(ratesQuery.rates, overrides);
  const result = comparePayment({ base, amount, altDivisaUsd }, effectiveRates);

  const handleOverrideChange = (key: keyof RateOverrides, val: number | null) => {
    setOverrides((prev) => ({ ...prev, [key]: val }));
  };

  const handleResetOverrides = () => {
    setOverrides({});
  };

  return (
    <>
      <Header
        dataState={ratesQuery.dataState}
        savedAt={ratesQuery.savedAt}
        isRefreshing={ratesQuery.isRefreshing}
        onRefresh={ratesQuery.refresh}
      />
      <main className="main-container">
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
        <RatesTransparency rates={ratesQuery.rates} />
      </main>
      <Footer install={install} />
    </>
  );
}

export default App;
