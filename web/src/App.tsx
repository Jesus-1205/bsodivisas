import { useState } from "react";
import { Header } from "./components/Header";
import { AmountInput } from "./components/AmountInput";
import { VerdictCard } from "./components/VerdictCard";
import { RatesTransparency } from "./components/RatesTransparency";
import { Footer } from "./components/Footer";
import { useRates } from "./hooks/useRates";
import { useInstallPrompt } from "./hooks/useInstallPrompt";
import { comparePayment, resolveEffectiveRates } from "./lib/compare";
import { parseDecimalInput } from "./lib/parse";
import type { BaseCurrency, RateOverrides } from "./types";

export function App() {
  const { rates, dataState, isRefreshing, refresh } = useRates();
  const install = useInstallPrompt();

  const [base, setBase] = useState<BaseCurrency>("USD_BCV");
  const [amountStr, setAmountStr] = useState("100");
  const [altDivisaStr, setAltDivisaStr] = useState("");
  const [overrides, setOverrides] = useState<RateOverrides>({
    officialUsd: null,
    officialEur: null,
    parallel: null,
  });

  const amount = parseDecimalInput(amountStr);
  const altDivisaUsd = parseDecimalInput(altDivisaStr);

  const effectiveRates = resolveEffectiveRates(rates?.rates ?? null, overrides);
  const compareResult = comparePayment(
    { base, amount, altDivisaUsd },
    effectiveRates
  );

  return (
    <div className="app-container">
      <Header
        dataState={dataState}
        generatedAt={rates?.generatedAt ?? null}
        savedAt={null}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
      />
      <main className="main-container" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <AmountInput
          base={base}
          onBaseChange={setBase}
          amountStr={amountStr}
          onAmountChange={setAmountStr}
          altDivisaStr={altDivisaStr}
          onAltDivisaChange={setAltDivisaStr}
          overrides={overrides}
          onOverridesChange={setOverrides}
        />
        <VerdictCard result={compareResult} />
        <RatesTransparency rates={rates?.rates ?? null} overrides={overrides} />
      </main>
      <Footer install={install} />
    </div>
  );
}

export default App;
