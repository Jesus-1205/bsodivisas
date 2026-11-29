import { CRIPTOYA_PARALELO_URL } from "../config";
import { fetchJson } from "../lib/http";
import { buildQuote, isRecord, isValidRate, toIsoFromUnixSeconds } from "../lib/validate";
import type { ParsedQuote } from "../types";

export async function fetchParallelCriptoYa(fetchFn: typeof fetch = fetch): Promise<ParsedQuote | null> {
  const payload = await fetchJson(CRIPTOYA_PARALELO_URL, fetchFn);
  if (!isRecord(payload)) return null;

  const ask = isValidRate(payload.totalAsk)
    ? payload.totalAsk
    : isValidRate(payload.ask)
      ? payload.ask
      : null;
  if (ask === null) return null;

  const bid = isValidRate(payload.totalBid)
    ? payload.totalBid
    : isValidRate(payload.bid)
      ? payload.bid
      : null;

  return buildQuote({ ask, bid, asOf: toIsoFromUnixSeconds(payload.time) });
}
