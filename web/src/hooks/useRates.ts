import { useState, useEffect, useCallback, useRef } from "react";
import { fetchRates } from "../lib/api";
import { loadStoredRates, saveStoredRates } from "../lib/storage";
import type { DataState, RatesMap, RatesResponse } from "../types";

export interface UseRatesDeps {
  fetchFn?: typeof fetch;
}

export interface UseRatesResult {
  rates: RatesMap | null;
  meta: RatesResponse["meta"] | null;
  dataState: DataState;
  savedAt: string | null;
  generatedAt: string | null;
  isRefreshing: boolean;
  refresh: () => void;
}

export function useRates(deps: UseRatesDeps = {}): UseRatesResult {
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

  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const refresh = useCallback(() => {
    const currentId = ++requestIdRef.current;
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setIsRefreshing(true);

    fetchRates({ fetchFn: deps.fetchFn, signal: controller.signal })
      .then((response) => {
        if (currentId !== requestIdRef.current) return;
        setIsRefreshing(false);
        if (response) {
          const nowIso = new Date().toISOString();
          saveStoredRates(response, nowIso);
          setRates(response.rates);
          setMeta(response.meta);
          setGeneratedAt(response.generatedAt);
          setSavedAt(nowIso);

          if (response.meta.degraded) {
            setDataState("degraded");
          } else if (response.meta.cached) {
            setDataState("cached");
          } else {
            setDataState("live");
          }
        } else {
          const stored = loadStoredRates();
          if (stored) {
            setDataState("offline");
          } else {
            setDataState("error");
          }
        }
      })
      .catch((err) => {
        if (currentId !== requestIdRef.current || err.name === "AbortError") return;
        setIsRefreshing(false);
        const stored = loadStoredRates();
        setDataState(stored ? "offline" : "error");
      });
  }, [deps.fetchFn]);

  useEffect(() => {
    refresh();
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, [refresh]);

  return {
    rates,
    meta,
    dataState,
    savedAt,
    generatedAt,
    isRefreshing,
    refresh,
  };
}
