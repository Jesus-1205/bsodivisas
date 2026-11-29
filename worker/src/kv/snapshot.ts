import { SNAPSHOT_KEY, SNAPSHOT_TTL_SECONDS } from "../config";
import { buildQuote, isRecord, isValidRate, toIsoOrNull } from "../lib/validate";
import type { KVStore, RateSource, Snapshot, StoredRate } from "../types";

export function emptyRate(): StoredRate {
  return { ask: null, bid: null, mid: null, asOf: null, fetchedAt: null, source: null };
}

export function emptySnapshot(nowIso: string): Snapshot {
  return {
    version: 1,
    savedAt: nowIso,
    rates: { officialUsd: emptyRate(), officialEur: emptyRate(), parallel: emptyRate() },
  };
}

function sanitizeSource(value: unknown): RateSource | null {
  return value === "dolarapi" || value === "criptoya" ? value : null;
}

function sanitizeRate(value: unknown): StoredRate {
  if (!isRecord(value)) return emptyRate();
  const ask = value.ask;
  if (!isValidRate(ask)) return emptyRate();
  const quote = buildQuote({
    ask,
    bid: isValidRate(value.bid) ? value.bid : null,
    asOf: toIsoOrNull(value.asOf),
  });
  return { ...quote, fetchedAt: toIsoOrNull(value.fetchedAt), source: sanitizeSource(value.source) };
}

export async function readSnapshot(kv: KVStore, nowIso: string): Promise<Snapshot> {
  try {
    const raw = await kv.get(SNAPSHOT_KEY, "json");
    if (!isRecord(raw) || raw.version !== 1 || !isRecord(raw.rates)) return emptySnapshot(nowIso);
    return {
      version: 1,
      savedAt: typeof raw.savedAt === "string" ? raw.savedAt : nowIso,
      rates: {
        officialUsd: sanitizeRate(raw.rates.officialUsd),
        officialEur: sanitizeRate(raw.rates.officialEur),
        parallel: sanitizeRate(raw.rates.parallel),
      },
    };
  } catch {
    return emptySnapshot(nowIso);
  }
}

export async function writeSnapshot(kv: KVStore, snapshot: Snapshot): Promise<boolean> {
  try {
    await kv.put(SNAPSHOT_KEY, JSON.stringify(snapshot), { expirationTtl: SNAPSHOT_TTL_SECONDS });
    return true;
  } catch {
    return false;
  }
}
