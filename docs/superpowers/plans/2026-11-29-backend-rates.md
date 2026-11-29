# Backend de tasas (`worker/`) — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar `GET /api/rates` en `worker/` con snapshot KV, refresco diferencial, fallback entre fuentes y validación estricta, sin lógica de montos.

**Architecture:** Un snapshot único en KV (`rates:snapshot:v1`) guarda las tres tasas con su `fetchedAt`. En cada request se lee, se refresca solo lo vencido (oficial 6 h, paralelo 120 s) con tres fetches concurrentes de 4 s, se mergea y se escribe únicamente si alguna fuente vencida respondió con éxito.

**Tech Stack:** Cloudflare Workers, Hono 4, TypeScript strict, Workers KV, Vitest (entorno `node`).

**Spec:** `docs/superpowers/specs/2026-11-29-backend-rates-design.md`

## Global Constraints

- TypeScript `strict`; sin dependencias nuevas de runtime. Vitest solo como `devDependency`.
- Timeout por fuente: `AbortSignal.timeout(4000)`; las tres fuentes se consultan con `Promise.allSettled`.
- Refresco: oficial `6 h`; paralelo `120 s`. Staleness: oficial `24 h`; paralelo `10 min`.
- Snapshot KV: key `rates:snapshot:v1`, `expirationTtl` de 30 días.
- Escribir KV solo si al menos una fuente vencida respondió con éxito; nunca durante una caída total.
- `ask` es el número de cabecera; `mid = (ask + bid) / 2` cuando ambos son válidos.
- Un spread cruzado (`ask < bid`) es válido: se expone tal cual, sin rechazar el payload.
- `200` si al menos una tasa tiene `ask`; `503` solo si las tres están `unavailable`.
- CriptoYa es primaria para el paralelo; DolarApi `/v1/dolares/paralelo` es respaldo.

## Review Focus

- **Snapshot corrupto o con `mid` inconsistente:** debe sanearse y recalcularse, nunca producir un `500`.
- **Spread cruzado (`ask < bid`):** debe aceptarse y mantener `mid` calculado.
- **Fin de semana con BCV sin publicar:** `asOf` del viernes pero `fetchedAt` reciente debe ser `fresh`, no `stale`.
- **Payload oficial parcial (USD válido, EUR inválido):** actualizar solo la moneda válida y conservar la otra.
- **Caída total:** con snapshot previo debe responder `200` con `stale` y no escribir KV; sin snapshot debe responder `503`.

---

### Task 1: Base de tests, tipos y validación

**Files:**
- Create: `worker/vitest.config.ts`
- Modify: `worker/package.json`
- Modify: `worker/tsconfig.json`
- Create: `worker/src/config.ts`
- Create: `worker/src/types.ts`
- Create: `worker/src/lib/validate.ts`
- Test: `worker/test/validate.test.ts`

**Interfaces:**
- Produces: `MAX_RATE`, `isValidRate(value: unknown): value is number`, `isRecord(value: unknown): value is Record<string, unknown>`, `toIsoFromUnixSeconds(value: unknown): string | null`, `toIsoOrNull(value: unknown): string | null`, `buildQuote(input: { ask: number; bid?: number | null; asOf?: string | null }): ParsedQuote`.
- Produces: tipos `RateSource`, `RateStatus`, `RateKind`, `ParsedQuote`, `StoredRate`, `RateQuote`, `Snapshot`, `RatesResponse`, `ErrorResponse`, `KVStore`.
- Produces: constantes `SNAPSHOT_KEY`, `SNAPSHOT_TTL_SECONDS`, `FETCH_TIMEOUT_MS`, `OFFICIAL_REFRESH_MS`, `PARALLEL_REFRESH_MS`, `OFFICIAL_STALE_MS`, `PARALLEL_STALE_MS`, `DOLARAPI_COTIZACIONES_URL`, `DOLARAPI_PARALELO_URL`, `CRIPTOYA_PARALELO_URL`.

- [ ] **Step 1: Inicializar git (el directorio aún no es un repo)**

```bash
git init
git add -A
git commit -m "chore: initialize repository"
```

- [ ] **Step 2: Añadir Vitest y scripts**

Run: `pnpm --filter rate-comparator-worker add -D vitest`

Edita `worker/package.json` para dejar:

```json
"scripts": {
  "dev": "wrangler dev",
  "deploy": "wrangler deploy",
  "cf-typegen": "wrangler types",
  "test": "vitest run",
  "test:watch": "vitest",
  "typecheck": "tsc --noEmit"
}
```

Crea `worker/vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
  },
});
```

Añade `"test/**/*"` al `include` de `worker/tsconfig.json`.

- [ ] **Step 3: Escribir el test que falla**

`worker/test/validate.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildQuote, isValidRate, toIsoFromUnixSeconds, toIsoOrNull } from "../src/lib/validate";

describe("isValidRate", () => {
  it("acepta tasas positivas y finitas", () => {
    expect(isValidRate(926.3592)).toBe(true);
    expect(isValidRate(10_000_000)).toBe(true);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, "926", null, undefined, 10_000_001])(
    "rechaza %s",
    (value) => expect(isValidRate(value)).toBe(false),
  );
});

describe("toIsoFromUnixSeconds", () => {
  it("convierte los segundos de CriptoYa a ISO", () => {
    expect(toIsoFromUnixSeconds(1795981739)).toBe("2026-11-29T19:48:59.000Z");
  });

  it.each([0, -1, "1795981739", null, Number.NaN])("devuelve null para %s", (value) => {
    expect(toIsoFromUnixSeconds(value)).toBeNull();
  });
});

describe("toIsoOrNull", () => {
  it("normaliza el offset de DolarApi a UTC", () => {
    expect(toIsoOrNull("2026-11-27T00:00:00-04:00")).toBe("2026-11-27T04:00:00.000Z");
  });

  it.each(["", "not-a-date", 123, null])("devuelve null para %s", (value) => {
    expect(toIsoOrNull(value)).toBeNull();
  });
});

describe("buildQuote", () => {
  it("calcula mid desde ask y bid", () => {
    expect(buildQuote({ ask: 1087, bid: 1083.5 })).toEqual({
      ask: 1087,
      bid: 1083.5,
      mid: 1085.25,
      asOf: null,
    });
  });

  it("acepta un spread cruzado y calcula mid igual", () => {
    expect(buildQuote({ ask: 1084, bid: 1087 })).toMatchObject({ ask: 1084, bid: 1087, mid: 1085.5 });
  });

  it("deja bid y mid en null cuando falta bid", () => {
    expect(buildQuote({ ask: 1084 })).toMatchObject({ bid: null, mid: null });
  });

  it("usa el mismo valor para ask y bid en la tasa oficial", () => {
    expect(buildQuote({ ask: 926.3592, bid: 926.3592, asOf: "2026-11-27T04:00:00.000Z" })).toEqual({
      ask: 926.3592,
      bid: 926.3592,
      mid: 926.3592,
      asOf: "2026-11-27T04:00:00.000Z",
    });
  });
});
```

- [ ] **Step 4: Ejecutar el test y verificar que falla**

Run: `pnpm --filter rate-comparator-worker test`
Expected: FAIL con "Failed to resolve import ../src/lib/validate".

- [ ] **Step 5: Implementar `config.ts`, `types.ts` y `lib/validate.ts`**

`worker/src/types.ts`:

```ts
export type RateSource = "dolarapi" | "criptoya";
export type RateStatus = "fresh" | "stale" | "unavailable";
export type RateKind = "official" | "parallel";

export interface ParsedQuote {
  ask: number;
  bid: number | null;
  mid: number | null;
  asOf: string | null;
}

export interface StoredRate {
  ask: number | null;
  bid: number | null;
  mid: number | null;
  asOf: string | null;
  fetchedAt: string | null;
  source: RateSource | null;
}

export interface RateQuote extends StoredRate {
  status: RateStatus;
}

export interface Snapshot {
  version: 1;
  savedAt: string;
  rates: {
    officialUsd: StoredRate;
    officialEur: StoredRate;
    parallel: StoredRate;
  };
}

export interface RatesResponse {
  generatedAt: string;
  base: "VES";
  rates: {
    officialUsd: RateQuote;
    officialEur: RateQuote;
    parallel: RateQuote;
  };
  meta: { cached: boolean; degraded: boolean };
}

export interface ErrorResponse {
  error: { code: "RATES_UNAVAILABLE"; message: string };
}

export interface KVStore {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}
```

`worker/src/config.ts`:

```ts
export const SNAPSHOT_KEY = "rates:snapshot:v1";
export const SNAPSHOT_TTL_SECONDS = 60 * 60 * 24 * 30;
export const FETCH_TIMEOUT_MS = 4000;
export const OFFICIAL_REFRESH_MS = 6 * 60 * 60 * 1000;
export const PARALLEL_REFRESH_MS = 120 * 1000;
export const OFFICIAL_STALE_MS = 24 * 60 * 60 * 1000;
export const PARALLEL_STALE_MS = 10 * 60 * 1000;
export const DOLARAPI_COTIZACIONES_URL = "https://ve.dolarapi.com/v1/cotizaciones";
export const DOLARAPI_PARALELO_URL = "https://ve.dolarapi.com/v1/dolares/paralelo";
export const CRIPTOYA_PARALELO_URL = "https://criptoya.com/api/binancep2p/USDT/VES/50";
```

`worker/src/lib/validate.ts`:

```ts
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
```

- [ ] **Step 6: Ejecutar el test y verificar que pasa**

Run: `pnpm --filter rate-comparator-worker test`
Expected: PASS (todos los tests de `validate.test.ts`).

- [ ] **Step 7: Commit**

```bash
git add worker/package.json worker/tsconfig.json worker/vitest.config.ts worker/src/config.ts worker/src/types.ts worker/src/lib/validate.ts worker/test/validate.test.ts pnpm-lock.yaml
git commit -m "test: add vitest setup and rate validation helpers"
```

---

### Task 2: Helper HTTP con timeout

**Files:**
- Create: `worker/src/lib/http.ts`
- Test: `worker/test/http.test.ts`

**Interfaces:**
- Consumes: `FETCH_TIMEOUT_MS` de `config.ts`.
- Produces: `fetchJson(url: string, fetchFn?: typeof fetch): Promise<unknown | null>`.

- [ ] **Step 1: Escribir el test que falla**

`worker/test/http.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";
import { fetchJson } from "../src/lib/http";

const ok = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

describe("fetchJson", () => {
  it("devuelve el JSON y usa un AbortSignal", async () => {
    const fetchFn = vi.fn(async () => ok({ hello: "world" })) as unknown as typeof fetch;
    await expect(fetchJson("https://example.test/x", fetchFn)).resolves.toEqual({ hello: "world" });
    expect(fetchFn).toHaveBeenCalledWith(
      "https://example.test/x",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("devuelve null en una respuesta no-2xx", async () => {
    const fetchFn = (async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
    await expect(fetchJson("https://example.test/x", fetchFn)).resolves.toBeNull();
  });

  it("devuelve null cuando fetch rechaza", async () => {
    const fetchFn = (async () => {
      throw new Error("network");
    }) as unknown as typeof fetch;
    await expect(fetchJson("https://example.test/x", fetchFn)).resolves.toBeNull();
  });

  it("devuelve null con un body que no es JSON", async () => {
    const fetchFn = (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch;
    await expect(fetchJson("https://example.test/x", fetchFn)).resolves.toBeNull();
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `pnpm --filter rate-comparator-worker test -- http`
Expected: FAIL con "Failed to resolve import ../src/lib/http".

- [ ] **Step 3: Implementar `fetchJson`**

`worker/src/lib/http.ts`:

```ts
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
```

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: `pnpm --filter rate-comparator-worker test -- http`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add worker/src/lib/http.ts worker/test/http.test.ts
git commit -m "feat: add fetch helper with 4s timeout"
```

---

### Task 3: Snapshot en KV

**Files:**
- Create: `worker/src/kv/snapshot.ts`
- Test: `worker/test/snapshot.test.ts`

**Interfaces:**
- Consumes: `KVStore`, `Snapshot`, `StoredRate` de `types.ts`; `buildQuote`, `isRecord`, `isValidRate`, `toIsoOrNull` de `validate.ts`; `SNAPSHOT_KEY`, `SNAPSHOT_TTL_SECONDS` de `config.ts`.
- Produces: `emptyRate(): StoredRate`, `emptySnapshot(nowIso: string): Snapshot`, `readSnapshot(kv: KVStore, nowIso: string): Promise<Snapshot>`, `writeSnapshot(kv: KVStore, snapshot: Snapshot): Promise<boolean>`.

- [ ] **Step 1: Escribir el test que falla**

`worker/test/snapshot.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { SNAPSHOT_KEY, SNAPSHOT_TTL_SECONDS } from "../src/config";
import { emptySnapshot, readSnapshot, writeSnapshot } from "../src/kv/snapshot";
import type { KVStore, Snapshot } from "../src/types";

const NOW = "2026-11-29T20:00:00.000Z";

function memoryKv(initial: unknown = null) {
  const state = {
    stored: initial,
    puts: 0,
    lastKey: "",
    lastOptions: undefined as { expirationTtl?: number } | undefined,
  };
  const kv: KVStore = {
    async get() {
      return state.stored;
    },
    async put(key, value, options) {
      state.puts += 1;
      state.lastKey = key;
      state.lastOptions = options;
      state.stored = JSON.parse(value);
    },
  };
  return { kv, state };
}

describe("snapshot", () => {
  it("hace roundtrip de un snapshot", async () => {
    const { kv } = memoryKv();
    const snapshot: Snapshot = emptySnapshot(NOW);
    snapshot.rates.parallel = {
      ask: 1084,
      bid: 1087,
      mid: 1085.5,
      asOf: NOW,
      fetchedAt: NOW,
      source: "criptoya",
    };

    await expect(writeSnapshot(kv, snapshot)).resolves.toBe(true);
    await expect(readSnapshot(kv, NOW)).resolves.toEqual(snapshot);
  });

  it("devuelve un snapshot vacío si no hay valor o la versión no coincide", async () => {
    const { kv } = memoryKv({ version: 2, rates: {} });
    const snapshot = await readSnapshot(kv, NOW);
    expect(snapshot.rates.officialUsd.ask).toBeNull();
    expect(snapshot.rates.parallel.ask).toBeNull();
  });

  it("sanea números inválidos y recalcula mid", async () => {
    const { kv } = memoryKv({
      version: 1,
      savedAt: NOW,
      rates: {
        officialUsd: { ask: "926", bid: 926, mid: 926, asOf: null, fetchedAt: NOW, source: "dolarapi" },
        officialEur: { ask: 1016.86, bid: 1016.86, mid: 999, asOf: NOW, fetchedAt: NOW, source: "dolarapi" },
        parallel: { ask: 1084, bid: 1087, mid: 1, asOf: NOW, fetchedAt: NOW, source: "criptoya" },
      },
    });

    const snapshot = await readSnapshot(kv, NOW);
    expect(snapshot.rates.officialUsd.ask).toBeNull();
    expect(snapshot.rates.officialEur.mid).toBe(1016.86);
    expect(snapshot.rates.parallel.mid).toBe(1085.5);
  });

  it("escribe con la key y el TTL configurados", async () => {
    const { kv, state } = memoryKv();
    await writeSnapshot(kv, emptySnapshot(NOW));
    expect(state.lastKey).toBe(SNAPSHOT_KEY);
    expect(state.lastOptions).toEqual({ expirationTtl: SNAPSHOT_TTL_SECONDS });
  });

  it("devuelve un snapshot vacío si la lectura de KV falla", async () => {
    const kv: KVStore = {
      async get() {
        throw new Error("kv down");
      },
      async put() {},
    };
    await expect(readSnapshot(kv, NOW)).resolves.toEqual(emptySnapshot(NOW));
  });

  it("devuelve false si la escritura de KV falla", async () => {
    const kv: KVStore = {
      async get() {
        return null;
      },
      async put() {
        throw new Error("kv down");
      },
    };
    await expect(writeSnapshot(kv, emptySnapshot(NOW))).resolves.toBe(false);
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `pnpm --filter rate-comparator-worker test -- snapshot`
Expected: FAIL con "Failed to resolve import ../src/kv/snapshot".

- [ ] **Step 3: Implementar `snapshot.ts`**

`worker/src/kv/snapshot.ts`:

```ts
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
```

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: `pnpm --filter rate-comparator-worker test -- snapshot`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add worker/src/kv/snapshot.ts worker/test/snapshot.test.ts
git commit -m "feat: add validated KV snapshot storage"
```

---

### Task 4: Fuente DolarApi (oficial y respaldo paralelo)

**Files:**
- Create: `worker/src/sources/dolarapi.ts`
- Test: `worker/test/dolarapi.test.ts`

**Interfaces:**
- Consumes: `fetchJson` de `lib/http.ts`; `buildQuote`, `isRecord`, `isValidRate`, `toIsoOrNull` de `lib/validate.ts`; URLs de `config.ts`; `ParsedQuote`.
- Produces: `fetchOfficial(fetchFn?: typeof fetch): Promise<{ usd: ParsedQuote | null; eur: ParsedQuote | null }>`, `fetchParallelDolarApi(fetchFn?: typeof fetch): Promise<ParsedQuote | null>`.

- [ ] **Step 1: Escribir el test que falla**

`worker/test/dolarapi.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { fetchOfficial, fetchParallelDolarApi } from "../src/sources/dolarapi";

const OFFICIAL = [
  {
    moneda: "USD",
    fuente: "oficial",
    nombre: "Dólar",
    compra: null,
    venta: null,
    promedio: 926.3592,
    fechaActualizacion: "2026-11-27T00:00:00-04:00",
  },
  {
    moneda: "EUR",
    fuente: "oficial",
    nombre: "Euro",
    compra: null,
    venta: null,
    promedio: 1016.86449384,
    fechaActualizacion: "2026-11-27T00:00:00-04:00",
  },
];

const respond = (body: unknown): typeof fetch =>
  (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;

describe("fetchOfficial", () => {
  it("parsea USD y EUR con semántica BCV", async () => {
    const result = await fetchOfficial(respond(OFFICIAL));
    expect(result.usd).toEqual({
      ask: 926.3592,
      bid: 926.3592,
      mid: 926.3592,
      asOf: "2026-11-27T04:00:00.000Z",
    });
    expect(result.eur).toEqual({
      ask: 1016.86449384,
      bid: 1016.86449384,
      mid: 1016.86449384,
      asOf: "2026-11-27T04:00:00.000Z",
    });
  });

  it("conserva la moneda válida cuando la otra está malformada", async () => {
    const result = await fetchOfficial(respond([OFFICIAL[0], { ...OFFICIAL[1], promedio: "1016" }]));
    expect(result.usd?.ask).toBe(926.3592);
    expect(result.eur).toBeNull();
  });

  it("ignora entradas que no son oficiales y payloads que no son arrays", async () => {
    const result = await fetchOfficial(respond([{ ...OFFICIAL[0], fuente: "paralelo" }]));
    expect(result).toEqual({ usd: null, eur: null });
    await expect(fetchOfficial(respond({}))).resolves.toEqual({ usd: null, eur: null });
  });
});

describe("fetchParallelDolarApi", () => {
  it("mapea promedio a ask, bid y mid", async () => {
    const body = {
      moneda: "USD",
      fuente: "paralelo",
      nombre: "Paralelo",
      compra: null,
      venta: null,
      promedio: 1084.746939,
      fechaActualizacion: "2026-11-29T18:01:10.837Z",
    };
    await expect(fetchParallelDolarApi(respond(body))).resolves.toEqual({
      ask: 1084.746939,
      bid: 1084.746939,
      mid: 1084.746939,
      asOf: "2026-11-29T18:01:10.837Z",
    });
  });

  it("devuelve null con payloads malformados", async () => {
    await expect(fetchParallelDolarApi(respond({ promedio: 0 }))).resolves.toBeNull();
    await expect(fetchParallelDolarApi(respond(null))).resolves.toBeNull();
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `pnpm --filter rate-comparator-worker test -- dolarapi`
Expected: FAIL con "Failed to resolve import ../src/sources/dolarapi".

- [ ] **Step 3: Implementar `dolarapi.ts`**

`worker/src/sources/dolarapi.ts`:

```ts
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
```

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: `pnpm --filter rate-comparator-worker test -- dolarapi`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add worker/src/sources/dolarapi.ts worker/test/dolarapi.test.ts
git commit -m "feat: add DolarApi official and parallel fallback sources"
```

---

### Task 5: Fuente CriptoYa (P2P primaria)

**Files:**
- Create: `worker/src/sources/criptoya.ts`
- Test: `worker/test/criptoya.test.ts`

**Interfaces:**
- Consumes: `fetchJson`; `buildQuote`, `isRecord`, `isValidRate`, `toIsoFromUnixSeconds`; `CRIPTOYA_PARALELO_URL`; `ParsedQuote`.
- Produces: `fetchParallelCriptoYa(fetchFn?: typeof fetch): Promise<ParsedQuote | null>`.

- [ ] **Step 1: Escribir el test que falla**

`worker/test/criptoya.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { fetchParallelCriptoYa } from "../src/sources/criptoya";

const BODY = { ask: 1084, totalAsk: 1084, bid: 1087, totalBid: 1087, time: 1795981739 };

const respond = (body: unknown): typeof fetch =>
  (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;

describe("fetchParallelCriptoYa", () => {
  it("mapea totalAsk/totalBid y el time unix", async () => {
    await expect(fetchParallelCriptoYa(respond(BODY))).resolves.toEqual({
      ask: 1084,
      bid: 1087,
      mid: 1085.5,
      asOf: "2026-11-29T19:48:59.000Z",
    });
  });

  it("acepta un spread cruzado", async () => {
    await expect(
      fetchParallelCriptoYa(respond({ ...BODY, totalAsk: 1087, totalBid: 1084 })),
    ).resolves.toMatchObject({ ask: 1087, bid: 1084, mid: 1085.5 });
  });

  it("usa ask/bid cuando faltan los totales", async () => {
    await expect(
      fetchParallelCriptoYa(respond({ ask: 1084, bid: 1087, time: 1795981739 })),
    ).resolves.toMatchObject({ ask: 1084, bid: 1087, mid: 1085.5 });
  });

  it("exige un ask válido", async () => {
    await expect(fetchParallelCriptoYa(respond({ totalAsk: 0, bid: 1087 }))).resolves.toBeNull();
  });

  it("deja bid y mid en null cuando falta bid", async () => {
    await expect(fetchParallelCriptoYa(respond({ totalAsk: 1084 }))).resolves.toMatchObject({
      ask: 1084,
      bid: null,
      mid: null,
    });
  });

  it("mantiene la cotización si el time es inválido", async () => {
    await expect(fetchParallelCriptoYa(respond({ ...BODY, time: "x" }))).resolves.toMatchObject({
      ask: 1084,
      asOf: null,
    });
  });

  it("devuelve null en una respuesta no-2xx", async () => {
    const fetchFn = (async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
    await expect(fetchParallelCriptoYa(fetchFn)).resolves.toBeNull();
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `pnpm --filter rate-comparator-worker test -- criptoya`
Expected: FAIL con "Failed to resolve import ../src/sources/criptoya".

- [ ] **Step 3: Implementar `criptoya.ts`**

`worker/src/sources/criptoya.ts`:

```ts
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
```

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: `pnpm --filter rate-comparator-worker test -- criptoya`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add worker/src/sources/criptoya.ts worker/test/criptoya.test.ts
git commit -m "feat: add CriptoYa P2P primary source"
```

---

### Task 6: Servicio de tasas (refresco, merge y escritura condicional)

**Files:**
- Create: `worker/src/services/rates.ts`
- Test: `worker/test/rates.test.ts`

**Interfaces:**
- Consumes: `readSnapshot`, `writeSnapshot`; `fetchOfficial`, `fetchParallelDolarApi`, `fetchParallelCriptoYa`; constantes de refresco/staleness; `RateQuote`, `RatesResponse`, `ErrorResponse`, `KVStore`, `Snapshot`, `StoredRate`.
- Produces: `RatesDeps`, `RatesResult`, `RatesService`, `createRatesService(): RatesService`.

```ts
export interface RatesDeps {
  kv: KVStore;
  fetchFn?: typeof fetch;
  now?: () => number;
}

export type RatesResult =
  | { ok: true; body: RatesResponse }
  | { ok: false; body: ErrorResponse };

export interface RatesService {
  getRates(deps: RatesDeps): Promise<RatesResult>;
}
```

- [ ] **Step 1: Escribir el test que falla**

`worker/test/rates.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { emptySnapshot } from "../src/kv/snapshot";
import { createRatesService } from "../src/services/rates";
import type { KVStore, Snapshot, StoredRate } from "../src/types";

const T0 = Date.parse("2026-11-29T20:00:00.000Z");
const iso = (ms: number) => new Date(ms).toISOString();

const OFFICIAL_URL = "https://ve.dolarapi.com/v1/cotizaciones";
const PARALLEL_URL = "https://ve.dolarapi.com/v1/dolares/paralelo";
const CRIPTOYA_URL = "https://criptoya.com/api/binancep2p/USDT/VES/50";

const OFFICIAL_BODY = [
  {
    moneda: "USD",
    fuente: "oficial",
    promedio: 926.3592,
    fechaActualizacion: "2026-11-27T00:00:00-04:00",
  },
  {
    moneda: "EUR",
    fuente: "oficial",
    promedio: 1016.86449384,
    fechaActualizacion: "2026-11-27T00:00:00-04:00",
  },
];

const PARALLEL_BODY = {
  moneda: "USD",
  fuente: "paralelo",
  promedio: 1084.746939,
  fechaActualizacion: "2026-11-29T18:01:10.837Z",
};

const CRIPTOYA_BODY = { ask: 1084, totalAsk: 1084, bid: 1087, totalBid: 1087, time: 1795981739 };

function memoryKv(initial: unknown = null) {
  const state = { stored: initial, puts: 0 };
  const kv: KVStore = {
    async get() {
      return state.stored;
    },
    async put(_key, value) {
      state.puts += 1;
      state.stored = JSON.parse(value);
    },
  };
  return { kv, state };
}

function routedFetch(fail: string[] = []) {
  const calls: string[] = [];
  const fetchFn = (async (input: string) => {
    const url = String(input);
    calls.push(url);
    if (fail.includes(url)) throw new Error(`fail ${url}`);
    const body = url === CRIPTOYA_URL ? CRIPTOYA_BODY : url === PARALLEL_URL ? PARALLEL_BODY : OFFICIAL_BODY;
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

function stored(ask: number, bid: number, fetchedAt: string, source: StoredRate["source"]): StoredRate {
  return { ask, bid, mid: (ask + bid) / 2, asOf: fetchedAt, fetchedAt, source };
}

function snapshotWith(
  parallel: StoredRate,
  officialUsd = stored(926.3592, 926.3592, iso(T0), "dolarapi"),
  officialEur = stored(1016.86449384, 1016.86449384, iso(T0), "dolarapi"),
): Snapshot {
  return {
    version: 1,
    savedAt: iso(T0),
    rates: { officialUsd, officialEur, parallel },
  };
}

describe("createRatesService", () => {
  it("consulta las tres fuentes y escribe un snapshot", async () => {
    const { kv, state } = memoryKv();
    const { fetchFn, calls } = routedFetch();
    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });

    if (!result.ok) throw new Error("expected ok");
    expect(result.body.rates.officialUsd).toMatchObject({ ask: 926.3592, source: "dolarapi", status: "fresh" });
    expect(result.body.rates.parallel).toMatchObject({
      ask: 1084,
      bid: 1087,
      mid: 1085.5,
      source: "criptoya",
      status: "fresh",
    });
    expect(result.body.meta).toEqual({ cached: false, degraded: false });
    expect(calls).toHaveLength(3);
    expect(state.puts).toBe(1);
  });

  it("sirve de caché dentro de la ventana de refresco", async () => {
    const { kv, state } = memoryKv();
    const { fetchFn, calls } = routedFetch();
    const service = createRatesService();

    await service.getRates({ kv, fetchFn, now: () => T0 });
    const result = await service.getRates({ kv, fetchFn, now: () => T0 + 30_000 });

    if (!result.ok) throw new Error("expected ok");
    expect(result.body.meta.cached).toBe(true);
    expect(calls).toHaveLength(3);
    expect(state.puts).toBe(1);
  });

  it("refresca solo el paralelo a los 120 segundos", async () => {
    const { kv, state } = memoryKv();
    const { fetchFn, calls } = routedFetch();
    const service = createRatesService();

    await service.getRates({ kv, fetchFn, now: () => T0 });
    const before = calls.length;
    await service.getRates({ kv, fetchFn, now: () => T0 + 121_000 });

    expect(calls.slice(before)).toEqual([CRIPTOYA_URL, PARALLEL_URL]);
    expect(state.puts).toBe(2);
  });

  it("usa DolarApi como respaldo cuando CriptoYa falla", async () => {
    const { kv } = memoryKv();
    const { fetchFn } = routedFetch([CRIPTOYA_URL]);
    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });

    if (!result.ok) throw new Error("expected ok");
    expect(result.body.rates.parallel).toMatchObject({
      ask: 1084.746939,
      bid: 1084.746939,
      mid: 1084.746939,
      source: "dolarapi",
    });
  });

  it("conserva el último valor bueno y lo marca stale durante una caída total del paralelo", async () => {
    const { kv, state } = memoryKv(snapshotWith(stored(1084, 1087, iso(T0), "criptoya")));
    const { fetchFn } = routedFetch([CRIPTOYA_URL, PARALLEL_URL]);
    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 + 11 * 60_000 });

    if (!result.ok) throw new Error("expected ok");
    expect(result.body.rates.parallel).toMatchObject({ ask: 1084, status: "stale", source: "criptoya" });
    expect(state.puts).toBe(0);
  });

  it("responde 503 cuando no hay snapshot y fallan todas las fuentes", async () => {
    const { kv, state } = memoryKv();
    const { fetchFn } = routedFetch([OFFICIAL_URL, CRIPTOYA_URL, PARALLEL_URL]);
    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });

    if (result.ok) throw new Error("expected failure");
    expect(result.body.error.code).toBe("RATES_UNAVAILABLE");
    expect(state.puts).toBe(0);
  });

  it("actualiza solo la moneda oficial válida en un payload parcial", async () => {
    const { kv } = memoryKv();
    const fetchFn = (async (input: string) => {
      const url = String(input);
      const body =
        url === OFFICIAL_URL
          ? [OFFICIAL_BODY[0], { ...OFFICIAL_BODY[1], promedio: "bad" }]
          : url === CRIPTOYA_URL
            ? CRIPTOYA_BODY
            : PARALLEL_BODY;
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;

    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });
    if (!result.ok) throw new Error("expected ok");
    expect(result.body.rates.officialUsd.ask).toBe(926.3592);
    expect(result.body.rates.officialEur.ask).toBeNull();
  });

  it("mantiene fresh la tasa oficial en fin de semana", async () => {
    const official = stored(926.3592, 926.3592, iso(T0 - 60 * 60_000), "dolarapi");
    official.asOf = "2026-11-27T04:00:00.000Z";
    const { kv } = memoryKv(snapshotWith(stored(1084, 1087, iso(T0), "criptoya"), official, official));
    const { fetchFn } = routedFetch();

    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });
    if (!result.ok) throw new Error("expected ok");
    expect(result.body.rates.officialUsd.status).toBe("fresh");
  });

  it("sigue respondiendo 200 si la escritura de KV falla", async () => {
    const kv: KVStore = {
      async get() {
        return null;
      },
      async put() {
        throw new Error("kv down");
      },
    };
    const { fetchFn } = routedFetch();
    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });
    expect(result.ok).toBe(true);
  });

  it("consulta las fuentes si la lectura de KV falla", async () => {
    const kv: KVStore = {
      async get() {
        throw new Error("kv down");
      },
      async put() {},
    };
    const { fetchFn } = routedFetch();
    const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });

    if (!result.ok) throw new Error("expected ok");
    expect(result.body.rates.parallel.source).toBe("criptoya");
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `pnpm --filter rate-comparator-worker test -- rates`
Expected: FAIL con "Failed to resolve import ../src/services/rates".

- [ ] **Step 3: Implementar `rates.ts`**

`worker/src/services/rates.ts`:

```ts
import {
  OFFICIAL_REFRESH_MS,
  OFFICIAL_STALE_MS,
  PARALLEL_REFRESH_MS,
  PARALLEL_STALE_MS,
} from "../config";
import { readSnapshot, writeSnapshot } from "../kv/snapshot";
import { fetchParallelCriptoYa } from "../sources/criptoya";
import { fetchOfficial, fetchParallelDolarApi } from "../sources/dolarapi";
import type {
  ErrorResponse,
  KVStore,
  ParsedQuote,
  RateKind,
  RateQuote,
  RateSource,
  RatesResponse,
  Snapshot,
  StoredRate,
} from "../types";

export interface RatesDeps {
  kv: KVStore;
  fetchFn?: typeof fetch;
  now?: () => number;
}

export type RatesResult = { ok: true; body: RatesResponse } | { ok: false; body: ErrorResponse };

export interface RatesService {
  getRates(deps: RatesDeps): Promise<RatesResult>;
}

function isDue(rate: StoredRate, nowMs: number, refreshMs: number): boolean {
  if (!rate.fetchedAt) return true;
  const fetchedMs = Date.parse(rate.fetchedAt);
  return !Number.isFinite(fetchedMs) || nowMs - fetchedMs >= refreshMs;
}

function applyQuote(quote: ParsedQuote, source: RateSource, fetchedAt: string): StoredRate {
  return { ...quote, fetchedAt, source };
}

function toRateQuote(rate: StoredRate, nowMs: number, kind: RateKind): RateQuote {
  const staleMs = kind === "official" ? OFFICIAL_STALE_MS : PARALLEL_STALE_MS;
  const fetchedMs = rate.fetchedAt ? Date.parse(rate.fetchedAt) : Number.NaN;
  const status =
    rate.ask === null
      ? "unavailable"
      : !Number.isFinite(fetchedMs) || nowMs - fetchedMs > staleMs
        ? "stale"
        : "fresh";
  return { ...rate, status };
}

async function runGetRates(deps: RatesDeps): Promise<RatesResult> {
  const fetchFn = deps.fetchFn ?? fetch;
  const nowMs = (deps.now ?? Date.now)();
  const nowIso = new Date(nowMs).toISOString();
  const snapshot = await readSnapshot(deps.kv, nowIso);

  const officialDue =
    isDue(snapshot.rates.officialUsd, nowMs, OFFICIAL_REFRESH_MS) ||
    isDue(snapshot.rates.officialEur, nowMs, OFFICIAL_REFRESH_MS);
  const parallelDue = isDue(snapshot.rates.parallel, nowMs, PARALLEL_REFRESH_MS);

  const officialPromise: Promise<{ usd: ParsedQuote | null; eur: ParsedQuote | null } | null> = officialDue
    ? fetchOfficial(fetchFn)
    : Promise.resolve(null);
  const criptoPromise: Promise<ParsedQuote | null> = parallelDue
    ? fetchParallelCriptoYa(fetchFn)
    : Promise.resolve(null);
  const dolarPromise: Promise<ParsedQuote | null> = parallelDue
    ? fetchParallelDolarApi(fetchFn)
    : Promise.resolve(null);

  const [official, cripto, dolar] = await Promise.allSettled([
    officialPromise,
    criptoPromise,
    dolarPromise,
  ] as const);

  const rates = { ...snapshot.rates };
  let updated = false;

  const officialResult = official.status === "fulfilled" ? official.value : null;
  if (officialDue && officialResult) {
    if (officialResult.usd) {
      rates.officialUsd = applyQuote(officialResult.usd, "dolarapi", nowIso);
      updated = true;
    }
    if (officialResult.eur) {
      rates.officialEur = applyQuote(officialResult.eur, "dolarapi", nowIso);
      updated = true;
    }
  }

  if (parallelDue) {
    const criptoQuote = cripto.status === "fulfilled" ? cripto.value : null;
    const dolarQuote = dolar.status === "fulfilled" ? dolar.value : null;
    if (criptoQuote) {
      rates.parallel = applyQuote(criptoQuote, "criptoya", nowIso);
      updated = true;
    } else if (dolarQuote) {
      rates.parallel = applyQuote(dolarQuote, "dolarapi", nowIso);
      updated = true;
    }
  }

  if (updated) {
    const next: Snapshot = { version: 1, savedAt: nowIso, rates };
    const saved = await writeSnapshot(deps.kv, next);
    if (!saved) console.error("Failed to persist rates snapshot");
  }

  const quotes = {
    officialUsd: toRateQuote(rates.officialUsd, nowMs, "official"),
    officialEur: toRateQuote(rates.officialEur, nowMs, "official"),
    parallel: toRateQuote(rates.parallel, nowMs, "parallel"),
  };

  if (Object.values(quotes).every((quote) => quote.status === "unavailable")) {
    return {
      ok: false,
      body: { error: { code: "RATES_UNAVAILABLE", message: "No hay tasas disponibles." } },
    };
  }

  return {
    ok: true,
    body: {
      generatedAt: nowIso,
      base: "VES",
      rates: quotes,
      meta: {
        cached: !updated,
        degraded: Object.values(quotes).some((quote) => quote.status !== "fresh"),
      },
    },
  };
}

export function createRatesService(): RatesService {
  let inFlight: Promise<RatesResult> | null = null;

  return {
    getRates(deps: RatesDeps): Promise<RatesResult> {
      if (inFlight) return inFlight;
      inFlight = runGetRates(deps).finally(() => {
        inFlight = null;
      });
      return inFlight;
    },
  };
}
```

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: `pnpm --filter rate-comparator-worker test -- rates`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add worker/src/services/rates.ts worker/test/rates.test.ts
git commit -m "feat: add rate refresh service with differential caching"
```

---

### Task 7: Rutas HTTP y verificación manual

**Files:**
- Modify: `worker/src/index.ts`
- Test: `worker/test/api.test.ts`

**Interfaces:**
- Consumes: `createRatesService`, `KVStore`, `Snapshot`.
- Produces: `Env`, `AppDeps`, `createApp(deps?: AppDeps)`, default export `app`.

- [ ] **Step 1: Escribir el test que falla**

`worker/test/api.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { createApp } from "../src/index";
import type { KVStore, Snapshot } from "../src/types";

const T0 = Date.parse("2026-11-29T20:00:00.000Z");
const iso = (ms: number) => new Date(ms).toISOString();

function memoryKv(initial: unknown = null): KVStore {
  return {
    async get() {
      return initial;
    },
    async put() {},
  };
}

const freshSnapshot: Snapshot = {
  version: 1,
  savedAt: iso(T0),
  rates: {
    officialUsd: {
      ask: 926.3592,
      bid: 926.3592,
      mid: 926.3592,
      asOf: "2026-11-27T04:00:00.000Z",
      fetchedAt: iso(T0),
      source: "dolarapi",
    },
    officialEur: {
      ask: 1016.86449384,
      bid: 1016.86449384,
      mid: 1016.86449384,
      asOf: "2026-11-27T04:00:00.000Z",
      fetchedAt: iso(T0),
      source: "dolarapi",
    },
    parallel: {
      ask: 1084,
      bid: 1087,
      mid: 1085.5,
      asOf: iso(T0),
      fetchedAt: iso(T0),
      source: "criptoya",
    },
  },
};

describe("GET /api/health", () => {
  it("responde ok", async () => {
    const response = await createApp().request("/api/health");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });
});

describe("GET /api/rates", () => {
  it("devuelve el contrato desde un snapshot fresco", async () => {
    const app = createApp({ now: () => T0 });
    const response = await app.request("/api/rates", {}, { RATES_KV: memoryKv(freshSnapshot) });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");

    const body = (await response.json()) as {
      rates: { parallel: Record<string, unknown> };
      meta: Record<string, unknown>;
    };
    expect(body.rates.parallel).toMatchObject({
      ask: 1084,
      bid: 1087,
      mid: 1085.5,
      status: "fresh",
    });
    expect(body.meta).toEqual({ cached: true, degraded: false });
  });

  it("devuelve 503 con Retry-After cuando fallan todas las fuentes", async () => {
    const fetchFn = (async () => {
      throw new Error("down");
    }) as unknown as typeof fetch;
    const app = createApp({ fetchFn, now: () => T0 });
    const response = await app.request("/api/rates", {}, { RATES_KV: memoryKv() });

    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("30");

    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("RATES_UNAVAILABLE");
  });
});
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `pnpm --filter rate-comparator-worker test -- api`
Expected: FAIL porque `createApp` no existe.

- [ ] **Step 3: Implementar `worker/src/index.ts`**

```ts
import { Hono } from "hono";
import { createRatesService } from "./services/rates";
import type { KVStore } from "./types";

export interface Env {
  RATES_KV: KVStore;
}

export interface AppDeps {
  fetchFn?: typeof fetch;
  now?: () => number;
}

export function createApp(deps: AppDeps = {}) {
  const rates = createRatesService();
  const app = new Hono<{ Bindings: Env }>();

  app.get("/api/health", (c) => c.json({ ok: true }));

  app.get("/api/rates", async (c) => {
    const result = await rates.getRates({
      kv: c.env.RATES_KV,
      fetchFn: deps.fetchFn,
      now: deps.now,
    });

    c.header("Cache-Control", "no-store");
    if (!result.ok) {
      c.header("Retry-After", "30");
      return c.json(result.body, 503);
    }
    return c.json(result.body);
  });

  return app;
}

export default createApp();
```

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: `pnpm --filter rate-comparator-worker test`
Expected: PASS (todas las suites).

- [ ] **Step 5: Typecheck**

Run: `pnpm --filter rate-comparator-worker typecheck`
Expected: sin errores.

- [ ] **Step 6: Verificación manual contra las fuentes reales**

```bash
# wrangler.jsonc sirve ./web/dist; genéralo si aún no existe
pnpm --filter web build
pnpm --filter rate-comparator-worker dev
```

En otra terminal:

```bash
curl -s http://localhost:8787/api/health
curl -s http://localhost:8787/api/rates
```

Expected: `{"ok":true}` y un JSON con `officialUsd`, `officialEur` y `parallel`; `parallel.source` debe ser `"criptoya"` y `parallel.status` `"fresh"`. La primera llamada puede tardar hasta ~4 s.

- [ ] **Step 7: Commit**

```bash
git add worker/src/index.ts worker/test/api.test.ts
git commit -m "feat: expose GET /api/rates with 503 handling"
```

---

## Nota de despliegue (no es una tarea de código)

Antes de `wrangler deploy`, crear el namespace real y reemplazar `LOCAL_DEV_KV_ID` en `wrangler.jsonc`:

```bash
pnpm --filter rate-comparator-worker exec wrangler kv namespace create RATES_KV
```
