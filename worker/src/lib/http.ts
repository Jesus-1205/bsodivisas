import { FETCH_TIMEOUT_MS } from "../config";

export async function fetchJson(url: string, fetchFn: typeof fetch = fetch): Promise<unknown | null> {
  try {
    const response = await fetchFn(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}
