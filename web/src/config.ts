export const DEFAULT_API_BASE_URL = "https://bsodivisas.jb1602.workers.dev";

export function resolveApiBaseUrl(explicit: string | undefined, isDev: boolean): string {
  const base = explicit?.trim() || (isDev ? "" : DEFAULT_API_BASE_URL);
  return base.replace(/\/+$/, "");
}

export const API_BASE_URL = resolveApiBaseUrl(
  import.meta.env.VITE_API_BASE_URL,
  import.meta.env.DEV,
);

export const RATES_ENDPOINT = `${API_BASE_URL}/api/rates`;
export const RATES_STORAGE_KEY = "rate-comparator:rates:v1";
export const RATES_STORAGE_VERSION = 1 as const;
export const MAX_RATE = 10_000_000;
export const MAX_INPUT_AMOUNT = 1_000_000_000;
export const TIE_THRESHOLD_USD = 0.005;
export const AUTHOR_NAME = "Jesús Blanco";
export const AUTHOR_GITHUB_URL = "https://github.com/Jesus-1205/bsodivisas";
export const AUTHOR_PORTFOLIO_URL = "https://jesus-blanco.pages.dev";
