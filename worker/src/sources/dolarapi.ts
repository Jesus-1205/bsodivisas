import { DOLARAPI_COTIZACIONES_URL, DOLARAPI_PARALELO_URL } from "../config";
import { fetchJson } from "../lib/http";
import { buildQuote, isRecord, isValidRate, toIsoOrNull } from "../lib/validate";
import type { ParsedQuote } from "../types";

function toQuote(item: Record<string, unknown>): ParsedQuote | null {
  const promedio = item.promedio;
  if (!isValidRate(promedio)) return null;
  return buildQuote({
    ask: promedio,
    bid: promedio,
    asOf: toIsoOrNull(item.fechaActualizacion),
  });
}

export async function fetchOfficial(
  fetchFn: typeof fetch = fetch,
): Promise<{ usd: ParsedQuote | null; eur: ParsedQuote | null }> {
  const payload = await fetchJson(DOLARAPI_COTIZACIONES_URL, fetchFn);
  if (!Array.isArray(payload)) return { usd: null, eur: null };

  let usd: ParsedQuote | null = null;
  let eur: ParsedQuote | null = null;
  for (const item of payload) {
    if (!isRecord(item) || item.fuente !== "oficial") continue;
    if (item.moneda === "USD") usd = toQuote(item);
    if (item.moneda === "EUR") eur = toQuote(item);
  }
  return { usd, eur };
}

export async function fetchParallelDolarApi(fetchFn: typeof fetch = fetch): Promise<ParsedQuote | null> {
  const payload = await fetchJson(DOLARAPI_PARALELO_URL, fetchFn);
  if (!isRecord(payload)) return null;
  return toQuote(payload);
}
