import type { ParsedQuote } from "../types";

export const MAX_RATE = 10_000_000;

export function isValidRate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= MAX_RATE;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function toIsoFromUnixSeconds(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  const date = new Date(value * 1000);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function toIsoOrNull(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

export function buildQuote(input: { ask: number; bid?: number | null; asOf?: string | null }): ParsedQuote {
  const bid = isValidRate(input.bid) ? input.bid : null;
  return {
    ask: input.ask,
    bid,
    mid: bid === null ? null : (input.ask + bid) / 2,
    asOf: input.asOf ?? null,
  };
}
