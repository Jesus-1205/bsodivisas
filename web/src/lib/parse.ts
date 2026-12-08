import { MAX_INPUT_AMOUNT, MAX_RATE } from "../config";

export function isValidPositiveRate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= MAX_RATE;
}

export function parseDecimalInput(raw: string, max: number = MAX_INPUT_AMOUNT): number | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;

  // Reject ambiguous separators like "1.2.3", "1,2,3", "10,2.3"
  // Must match optional digits, optional single dot or comma, followed by digits
  const normalized = trimmed.replace(",", ".");
  if (!/^\d*(?:\.\d*)?$/.test(normalized)) return null;

  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0 || num > max) return null;

  // Check if it's purely punctuation or empty around dot
  if (normalized === "." || normalized === "") return null;

  return num;
}

export function parseVenezuelanAmount(raw: string, max: number = MAX_INPUT_AMOUNT): number | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/\s/g, "");
  if (cleaned === "") return null;
  if (!/^\d[\d.,]*$/.test(cleaned)) return null;

  let normalized: string;
  if (cleaned.includes(",")) {
    // Formato venezolano: punto como miles, coma como decimal
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    // "3.500" sin coma => miles
    normalized = cleaned.replace(/\./g, "");
  } else {
    // Sin coma: tratamos el punto como decimal ("3.5")
    normalized = cleaned;
  }

  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0 || value > max) return null;
  return value;
}
