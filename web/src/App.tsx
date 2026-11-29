import { useEffect, useState } from "react";
import { fetchRates } from "./lib/api";
import { loadStoredRates, saveStoredRates } from "./lib/storage";
import { parseDecimalInput } from "./lib/parse";
import { resolveEffectiveRates, comparePayment } from "./lib/compare";
import { Header } from "./components/Header";
import { AmountInput } from "./components/AmountInput";
import { VerdictCard } from "./components/VerdictCard";
import { RatesTransparency } from "./components/RatesTransparency";
import { Footer } from "./components/Footer";
import type { BaseCurrency, RateKey, RatesMap, RatesResponse, DataState } from "./types";

export function App() {
  const [rates, setRates] = useState<RatesMap | null>(() => {
    const stored = loadStoredRates();
    return stored?.response.rates ?? null;
  });
  const [meta, setMeta] = useState<RatesResponse["meta"] | null>(() => {
    const stored = loadStoredRates();
    return stored?.response.meta ?? null;
  });
  const [savedAt, setSavedAt] = useState<string | null>(() => {
    const stored = loadStoredRates();
    return stored?.savedAt ?? null;
  });
  const [generatedAt, setGeneratedAt] = useState<string | null>(() => {
    const stored = loadStoredRates();
    return stored?.response.generatedAt ?? null;
  });
  const [dataState, setDataState] = useState<DataState>(() => {
    return loadStoredRates() ? "cached" : "loading";
  });
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [base, setBase] = useState<BaseCurrency>("USD_BCV");
  const [amountRaw, setAmountRaw] = useState("100");
  const [altDivisaRaw, setAltDivisaRaw] = useState("");
  const [overrides, setOverrides] = useState<Record<RateKey, number | null>>({
    officialUsd: null,
    officialEur: null,
    parallel: null,
  });

  const refresh = async () => {
    setIsRefreshing(true);
    try {
      const resp = await fetchRates();
      if (resp) {
        const now = new Date().toISOString();
        saveStoredRates(resp, now);
        setRates(resp.rates);
        setMeta(resp.meta);
        setGeneratedAt(resp.generatedAt);
        setSavedAt(now);
        setDataState(resp.meta.degraded ? "degraded" : resp.meta.cached ? "cached" : "live");
      } else {
        const stored = loadStoredRates();
        setDataState(stored ? "offline" : "error");
      }
    } catch {
      const stored = loadStoredRates();
      setDataState(stored ? "offline" : "error");
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const amount = parseDecimalInput(amountRaw);
  const altDivisaUsd = parseDecimalInput(altDivisaRaw);

  const effectiveRates = resolveEffectiveRates(rates, overrides);
  const compareResult = comparePayment(
    {
      base,
      amount,
      altDivisaUsd,
    },
    effectiveRates
  );

  const handleOverrideChange = (key: RateKey, val: number | null) => {
    setOverrides((prev) => ({ ...prev, [key]: val }));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100svh", width: "100%", boxSizing: "border-box" }}>
      <Header
        dataState={dataState}
        savedAt={savedAt}
        generatedAt={generatedAt}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
      />

      <main style={{ flex: 1, display: "flex", flexDirection: "column", gap: "16px", padding: "20px 16px", maxWidth: "600px", width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
        <AmountInput
          base={base}
          onBaseChange={setBase}
          amountRaw={amountRaw}
          onAmountChange={setAmountRaw}
          altDivisaRaw={altDivisaRaw}
          onAltDivisaChange={setAltDivisaRaw}
          effectiveRates={effectiveRates}
          overrides={overrides}
          onOverrideChange={handleOverrideChange}
        />

        <VerdictCard result={compareResult} />

        <RatesTransparency
          rates={rates}
          overrides={overrides}
          generatedAt={generatedAt}
        />
      </main>

      <Footer />
    </div>
  );
}

export default App;
