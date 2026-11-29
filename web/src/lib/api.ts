import { RATES_ENDPOINT } from "../config";
import type { RatesResponse } from "../types";
import { sanitizeRatesResponse } from "./storage";

export async function fetchRates(options?: {
  fetchFn?: typeof fetch;
  signal?: AbortSignal;
}): Promise<RatesResponse | null> {
  const fetcher = options?.fetchFn ?? fetch;
  try {
    const res = await fetcher(RATES_ENDPOINT, {
      signal: options?.signal,
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const json = await res.json();
    return sanitizeRatesResponse(json);
  } catch {
    return null;
  }
}
