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
