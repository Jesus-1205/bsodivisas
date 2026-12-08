import type { RateQuote } from "../types";

export function formatSourceLabel(source: RateQuote["source"]): string {
  if (source === "dolarapi") return "DolarApi";
  if (source === "criptoya") return "CriptoYa";
  return "---";
}
