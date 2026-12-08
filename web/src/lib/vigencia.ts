import type { RateQuote } from "../types";
import { caracasDateKey, formatCaracasDateShort } from "./format";
import { formatSourceLabel } from "./labels";

export type OfficialVigencia =
  | "ya-publicada"
  | "vigente-hoy"
  | "vigente"
  | "sin-fecha";

const VIGENCIA_LABEL: Record<Exclude<OfficialVigencia, "sin-fecha">, string> = {
  "ya-publicada": "ya publicada",
  "vigente-hoy": "vigente hoy",
  vigente: "vigente",
};

export function getOfficialVigencia(
  asOf: string | null,
  referenceIso: string | null,
): OfficialVigencia {
  const valueDate = caracasDateKey(asOf);
  if (!valueDate) return "sin-fecha";

  const today =
    caracasDateKey(referenceIso) ?? caracasDateKey(new Date().toISOString());
  if (!today) return "vigente";

  if (valueDate > today) return "ya-publicada";
  if (valueDate === today) return "vigente-hoy";
  return "vigente";
}

export function formatOfficialMeta(input: {
  source: RateQuote["source"];
  asOf: string | null;
  referenceIso: string | null;
}): string {
  const source = formatSourceLabel(input.source);
  const vigencia = getOfficialVigencia(input.asOf, input.referenceIso);
  if (vigencia === "sin-fecha") return `${source} · sin fecha valor`;

  const shortDate = formatCaracasDateShort(input.asOf);
  return `${source} · ${VIGENCIA_LABEL[vigencia]} · fecha valor ${shortDate}`;
}
