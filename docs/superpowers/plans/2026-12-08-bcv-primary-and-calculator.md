# BCV primario y calculadora rápida — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Obtener USD/EUR del BCV como fuente oficial primaria (con DolarApi como respaldo), exponer la fecha valor con semántica de vigencia, y añadir una calculadora offline en drawer que no dependa del backend.

**Architecture:** El Worker sigue siendo una caja negra sin imports del frontend: `sources/bcv.ts` parsea HTML puro, `services/official.ts` compone BCV + DolarApi por moneda, y `services/rates.ts` conserva el snapshot KV y solo escribe si algo vencido se actualizó. El frontend recibe `source: "bcv"`, muestra fecha valor absoluta para oficiales y "hace X" solo para el paralelo; la calculadora vive en un drawer montado bajo demanda y lee exclusivamente `rates` ya hidratadas desde `localStorage`.

**Tech Stack:** Cloudflare Workers, Hono 4, TypeScript `strict`, Workers KV, Vitest (Node); React 19, Vite 8, `vite-plugin-pwa`, Vitest + `jsdom` + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-08-bcv-primary-and-calculator-design.md`

## Global Constraints

- **Independencia del Worker:** `worker/src/**` no importa nada de `web/**`, no usa `window`, `document`, `localStorage` ni tipos del DOM. Toda la lógica nueva es pura o recibe dependencias inyectadas y se prueba en Vitest con entorno `node`.
- **Sin dependencias nuevas de runtime.** Solo `devDependencies` si son imprescindibles.
- TypeScript `strict`. Verificación: `pnpm --filter rate-comparator-worker typecheck` y `pnpm --filter web typecheck`.
- **Las fuentes nunca lanzan:** `fetchJson`, `fetchText`, `fetchOfficialBcv`, `fetchOfficialQuotes`, `parseBcvHtml` y `parseBcvNumber` devuelven `null`/valores parciales ante cualquier error. El parser no lanza.
- **Invariantes de caché:** nunca sobrescribir una tasa válida con `null`; escribir KV solo si al menos una tasa vencida se actualizó con éxito; conservar el último valor bueno durante una caída total; sanear `source: "bcv"` en Worker y Web.
- **Semántica temporal:** `asOf` = fecha valor (`Fecha Valor` del BCV o `fechaActualizacion` de DolarApi); `fetchedAt` = momento real de consulta. `status` mide frescura del pipeline (`fetchedAt`), no vigencia legal. Caracas es UTC-4 fijo, sin DST.
- **Refresco oficial:** Lun–Vie 14:00–19:59 Caracas y fecha valor no futura → 15 min; en cualquier otro caso → 6 h. Paralelo sin cambios: 120 s.
- **Timeouts:** BCV 3000 ms; DolarApi y CriptoYa 4000 ms.
- **UI oficial:** nunca usar edad relativa; mostrar fecha valor absoluta y vigencia en `America/Caracas`, tomando "hoy" de `generatedAt` del servidor. El paralelo conserva `hace X`.
- **Calculadora:** solo `localStorage`/estado ya cargado, sin red, sin persistir montos. Montaje al abrir; desmontaje tras `transitionend` de `transform` o fallback de 320 ms; reapertura durante el cierre cancela el desmontaje. `Escape`, backdrop, foco devuelto, scroll bloqueado, `inert` en el fondo, sin autofocus en móvil.
- **PWA:** no cambiar `vite.config.ts`; el bundle nuevo entra por `globPatterns`. Eliminar `web/public/sw.js`.

## Review Focus

- **BCV inaccesible (TLS, WAF o HTML challenge):** ambas monedas oficiales deben caer a DolarApi, la respuesta sigue `200` y no se escribe `null` en KV. Tests: Tasks 5 y 6.
- **Cruzar medianoche en Caracas estando en otra timezone:** una `asOf` del 09/12 a las 00:00 Caracas debe ser "vigente hoy" a la 01:00 Caracas del 09/12 y "ya publicada" a las 23:00 Caracas del 08/12, sin importar la timezone del dispositivo. Tests: Task 8.
- **Reabrir la calculadora mientras se está cerrando:** debe seguir montada y visible, sin temporizador de desmontaje huérfano ni nodos residuales. Tests: Task 11.
- **Primera carga offline solo con `localStorage`:** la calculadora abre y convierte sin red; sin tasas muestra un empty state, no un crash. Tests: Task 11.
- **Payload oficial parcial o caída de una sola fuente:** actualizar solo la moneda válida, conservar la otra y no perder la procedencia por moneda. Tests: Tasks 5 y 6.

## File Structure

**Worker (no conoce el frontend):**

- `worker/src/config.ts` — URLs, timeouts y ventanas de refresco.
- `worker/src/types.ts` — `RateSource` con `"bcv"`.
- `worker/src/lib/http.ts` — `fetchJson` y nuevo `fetchText`.
- `worker/src/lib/time.ts` — claves de fecha y ventana de publicación en Caracas.
- `worker/src/sources/bcv.ts` — parser puro y fetch del portal BCV.
- `worker/src/sources/dolarapi.ts` — `fetchOfficialDolarApi` (antes `fetchOfficial`) y paralelo.
- `worker/src/services/official.ts` — BCV primaria + DolarApi por moneda.
- `worker/src/services/rates.ts` — snapshot, refresco diferencial, merge y respuesta.
- `worker/src/kv/snapshot.ts` — saneo de `source: "bcv"`.
- `worker/test/fixtures/bcv.html` — fixture real del portal.
- `worker/test/*.test.ts` — pruebas por unidad.

**Frontend:**

- `web/src/types.ts` — `RateSource` con `"bcv"`.
- `web/src/lib/storage.ts` — saneo de `source: "bcv"`.
- `web/src/lib/format.ts` — fechas en Caracas, EUR y helpers de presentación.
- `web/src/lib/labels.ts` — etiqueta de fuente compartida.
- `web/src/lib/vigencia.ts` — `getOfficialVigencia` y `formatOfficialMeta`.
- `web/src/lib/parse.ts` — `parseVenezuelanAmount` para la calculadora.
- `web/src/lib/calculator.ts` — opciones, lectura de tasa y conversión pura.
- `web/src/components/RatesTransparency.tsx` — fecha valor/vigencia oficial.
- `web/src/components/Header.tsx` — botón de calculadora.
- `web/src/components/CalculatorDrawer.tsx` — ciclo de vida, overlay y accesibilidad.
- `web/src/components/CalculatorContent.tsx` — convertidor y estado local.
- `web/src/App.tsx` — estado de apertura, `inert` y montaje del drawer.
- `web/src/index.css` — drawer desktop/móvil y botón de cabecera.

---

### Task 0: Commit de diseño y plan

**Files:**
- Add: `docs/superpowers/specs/2026-12-08-bcv-primary-and-calculator-design.md`
- Add: `docs/superpowers/plans/2026-12-08-bcv-primary-and-calculator.md`

- [ ] **Step 1: Commit inicial de documentos**

```bash
git add docs/superpowers/specs/2026-12-08-bcv-primary-and-calculator-design.md \
        docs/superpowers/plans/2026-12-08-bcv-primary-and-calculator.md
git commit -m "docs: add BCV primary and calculator design/plan"
```

---

### Task 1: Gate 0 — probe real de BCV en Workers

**Files:**
- Modify temporal: `worker/src/index.ts`
- Create temporal: `worker/wrangler.probe.jsonc`
- Create: `docs/superpowers/specs/2026-12-08-bcv-probe-results.md`

**Interfaces:**
- Produces: decisión documentada `https-ok | http-only | blocked`.
- No produce código de producción; la ruta y el config temporal se eliminan al final.

- [ ] **Step 1: Añadir la ruta temporal de diagnóstico**

En `worker/src/index.ts`, antes de `return app;`:

```ts
app.get("/api/debug/bcv", async (c) => {
  const targets = [
    "https://www.bcv.org.ve/",
    "https://bcv.org.ve/",
    "http://www.bcv.org.ve/",
  ];
  const results: unknown[] = [];
  for (const url of targets) {
    const started = Date.now();
    try {
      const response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
        headers: {
          accept: "text/html,application/xhtml+xml",
          "user-agent": "Mozilla/5.0 (compatible; BsODivisasProbe/1.0)",
        },
      });
      const text = await response.text();
      results.push({
        url,
        status: response.status,
        location: response.headers.get("location"),
        ms: Date.now() - started,
        bytes: text.length,
        hasDolar: text.includes('id="dolar"'),
        hasEuro: text.includes('id="euro"'),
        hasFechaValor: /Fecha Valor/i.test(text),
      });
    } catch (error) {
      const err = error as Error & { cause?: unknown };
      results.push({
        url,
        error: { name: err.name, message: err.message, cause: String(err.cause ?? "") },
      });
    }
  }
  return c.json({ now: new Date().toISOString(), results });
});
```

- [ ] **Step 2: Crear config temporal sin assets ni KV**

`worker/wrangler.probe.jsonc`:

```jsonc
{
  "name": "bsodivisas-bcv-probe",
  "main": "src/index.ts",
  "compatibility_date": "2026-11-01"
}
```

- [ ] **Step 3: Verificar tipos y autenticación**

Run: `pnpm --filter rate-comparator-worker typecheck`
Expected: PASS.

Run: `pnpm --filter rate-comparator-worker exec wrangler whoami`
Expected: cuenta autenticada. Si no lo está, detente y pide `wrangler login`; no uses `--local` para este gate.

- [ ] **Step 4: Ejecutar el probe en el edge real**

Run en una terminal: `pnpm --filter rate-comparator-worker exec wrangler dev --remote --config wrangler.probe.jsonc`

En otra terminal:

```bash
curl -sS http://localhost:8787/api/debug/bcv | tee /tmp/bcv-probe.json | jq .
```

- [ ] **Step 5: Documentar el resultado**

Crea `docs/superpowers/specs/2026-12-08-bcv-probe-results.md` con la fecha, la salida de `jq` y una tabla por URL: `status`, `location`, `error.name`, `bytes`, `hasDolar`, `hasEuro`, `hasFechaValor`.

Decisión obligatoria:

- **`https-ok`:** algún hostname HTTPS devuelve `200` con `hasDolar` y `hasEuro` → continuar con el plan. Usa ese hostname como `BCV_URL`.
- **`http-only`:** solo HTTP responde `200` sin redirect → **detente**. No degradar a HTTP en silencio; consulta al humano.
- **`blocked`:** todo falla o devuelve challenge/WAF → **detente**. Aplica la variante "Gate fallida" del final de este plan.

- [ ] **Step 6: Retirar el código temporal y commitear solo la decisión**

Elimina la ruta de `worker/src/index.ts`, borra `worker/wrangler.probe.jsonc` y ejecuta:

```bash
git add docs/superpowers/specs/2026-12-08-bcv-probe-results.md worker/src/index.ts
git commit -m "docs: record BCV Workers probe result"
```

---

### Task 2: Utilidades temporales de Caracas

**Files:**
- Create: `worker/src/lib/time.ts`
- Test: `worker/test/time.test.ts`

**Interfaces:**
- Produces: `caracasDateKey(iso: string | null): string | null` → `"YYYY-MM-DD"` en UTC-4 fijo.
- Produces: `isBcvPublicationWindow(nowMs: number): boolean` → Lun–Vie, 14:00–19:59 Caracas.
- Produces: `isValueDateInFuture(asOf: string | null, nowMs: number): boolean`.

- [ ] **Step 1: Escribir el test que falla**

`worker/test/time.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { caracasDateKey, isBcvPublicationWindow, isValueDateInFuture } from "../src/lib/time";

describe("caracasDateKey", () => {
  it("usa UTC-4 fijo, no la timezone del entorno", () => {
    expect(caracasDateKey("2026-12-08T04:00:00.000Z")).toBe("2026-12-08");
    expect(caracasDateKey("2026-12-09T03:59:59.000Z")).toBe("2026-12-08");
    expect(caracasDateKey("2026-12-09T04:00:00.000Z")).toBe("2026-12-09");
  });

  it("devuelve null para entradas inválidas", () => {
    expect(caracasDateKey(null)).toBeNull();
    expect(caracasDateKey("nope")).toBeNull();
  });
});

describe("isBcvPublicationWindow", () => {
  it("abre de lunes a viernes de 14:00 a 19:59 Caracas", () => {
    expect(isBcvPublicationWindow(Date.parse("2026-12-08T18:00:00.000Z"))).toBe(true); // mar 14:00
    expect(isBcvPublicationWindow(Date.parse("2026-12-08T23:59:00.000Z"))).toBe(true); // mar 19:59
    expect(isBcvPublicationWindow(Date.parse("2026-12-08T13:59:00.000Z"))).toBe(false); // mar 09:59
    expect(isBcvPublicationWindow(Date.parse("2026-12-09T00:00:00.000Z"))).toBe(false); // mar 20:00
  });

  it("cierra sábado y domingo", () => {
    expect(isBcvPublicationWindow(Date.parse("2026-12-12T18:00:00.000Z"))).toBe(false);
    expect(isBcvPublicationWindow(Date.parse("2026-12-13T18:00:00.000Z"))).toBe(false);
  });
});

describe("isValueDateInFuture", () => {
  const now = Date.parse("2026-12-08T17:00:00.000Z"); // mar 13:00 Caracas

  it("compara claves de fecha en Caracas", () => {
    expect(isValueDateInFuture("2026-12-09T04:00:00.000Z", now)).toBe(true);
    expect(isValueDateInFuture("2026-12-08T04:00:00.000Z", now)).toBe(false);
    expect(isValueDateInFuture("2026-12-07T04:00:00.000Z", now)).toBe(false);
    expect(isValueDateInFuture(null, now)).toBe(false);
  });
});
```

- [ ] **Step 2: Ejecutar el test para verlo fallar**

Run: `pnpm --filter rate-comparator-worker exec vitest run test/time.test.ts`
Expected: FAIL con "Cannot find module '../src/lib/time'".

- [ ] **Step 3: Implementar `worker/src/lib/time.ts`**

```ts
const CARACAS_OFFSET_MS = -4 * 60 * 60 * 1000;

function caracasParts(ms: number) {
  const date = new Date(ms + CARACAS_OFFSET_MS);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    weekday: date.getUTCDay(),
    hour: date.getUTCHours(),
  };
}

const pad = (value: number) => String(value).padStart(2, "0");

export function caracasDateKey(iso: string | null): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const { year, month, day } = caracasParts(ms);
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function isBcvPublicationWindow(nowMs: number): boolean {
  const { weekday, hour } = caracasParts(nowMs);
  return weekday >= 1 && weekday <= 5 && hour >= 14 && hour < 20;
}

export function isValueDateInFuture(asOf: string | null, nowMs: number): boolean {
  const today = caracasDateKey(new Date(nowMs).toISOString());
  const valueDate = caracasDateKey(asOf);
  return today !== null && valueDate !== null && valueDate > today;
}
```

- [ ] **Step 4: Verificar que pasa**

Run: `pnpm --filter rate-comparator-worker exec vitest run test/time.test.ts`
Expected: PASS (3 archivos de test, 6 tests).

- [ ] **Step 5: Commit**

```bash
git add worker/src/lib/time.ts worker/test/time.test.ts
git commit -m "feat(worker): add Caracas time helpers"
```

---

### Task 3: Parser y fuente BCV

**Files:**
- Move: `bcv-org-ve-example.html` → `worker/test/fixtures/bcv.html`
- Create: `worker/test/raw.d.ts`
- Modify: `worker/src/config.ts`
- Modify: `worker/src/lib/http.ts`
- Create: `worker/src/sources/bcv.ts`
- Test: `worker/test/bcv.test.ts`
- Test: `worker/test/http.test.ts`

**Interfaces:**
- Produces: `parseBcvNumber(raw: string): number | null`
- Produces: `parseBcvHtml(html: string): { usd: ParsedQuote | null; eur: ParsedQuote | null }`
- Produces: `fetchOfficialBcv(fetchFn?: typeof fetch): Promise<{ usd: ParsedQuote | null; eur: ParsedQuote | null } | null>`
- Produces: `fetchText(url: string, fetchFn?: typeof fetch, timeoutMs?: number): Promise<string | null>`
- Produces constants: `BCV_URL`, `BCV_FETCH_TIMEOUT_MS`.

- [ ] **Step 1: Mover el fixture y declarar imports `?raw`**

```bash
mkdir -p worker/test/fixtures
mv bcv-org-ve-example.html worker/test/fixtures/bcv.html
```

`worker/test/raw.d.ts`:

```ts
declare module "*?raw" {
  const content: string;
  export default content;
}
```

- [ ] **Step 2: Escribir el test que falla**

`worker/test/bcv.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import bcvHtml from "./fixtures/bcv.html?raw";
import { fetchOfficialBcv, parseBcvHtml, parseBcvNumber } from "../src/sources/bcv";

describe("parseBcvNumber", () => {
  it("normaliza el formato venezolano", () => {
    expect(parseBcvNumber("936,96040000")).toBe(936.9604);
    expect(parseBcvNumber("1.017,39845034")).toBe(1017.39845034);
    expect(parseBcvNumber("1.017.398")).toBe(1017398);
    expect(parseBcvNumber("1017.398")).toBe(1017.398);
  });

  it("rechaza valores inválidos", () => {
    expect(parseBcvNumber("abc")).toBeNull();
    expect(parseBcvNumber("0")).toBeNull();
    expect(parseBcvNumber("-1")).toBeNull();
    expect(parseBcvNumber("")).toBeNull();
  });
});

describe("parseBcvHtml", () => {
  it("extrae USD, EUR y fecha valor del HTML real", () => {
    const result = parseBcvHtml(bcvHtml);
    expect(result.usd).toEqual({
      ask: 936.9604,
      bid: 936.9604,
      mid: 936.9604,
      asOf: "2026-12-08T04:00:00.000Z",
    });
    expect(result.eur?.ask).toBe(1017.39845034);
    expect(result.eur?.asOf).toBe("2026-12-08T04:00:00.000Z");
  });

  it("devuelve null en HTML sin nodos o challenge", () => {
    expect(parseBcvHtml("<html><body>Just a moment...</body></html>")).toEqual({
      usd: null,
      eur: null,
    });
  });

  it("conserva la moneda que sí parsea", () => {
    const onlyUsd =
      '<div id="dolar"><strong>936,96040000</strong></div>' +
      '<span>Fecha Valor: <span content="2026-12-08T00:00:00-04:00"></span></span>';
    const result = parseBcvHtml(onlyUsd);
    expect(result.usd?.ask).toBe(936.9604);
    expect(result.eur).toBeNull();
  });
});

describe("fetchOfficialBcv", () => {
  const respond = (body: string, status = 200): typeof fetch =>
    (async () => new Response(body, { status })) as unknown as typeof fetch;

  it("devuelve null si el HTTP falla o el fetch lanza", async () => {
    await expect(fetchOfficialBcv(respond("", 503))).resolves.toBeNull();
    const throwing = (async () => {
      throw new Error("tls");
    }) as unknown as typeof fetch;
    await expect(fetchOfficialBcv(throwing)).resolves.toBeNull();
  });

  it("devuelve null si el HTML no tiene tasas", async () => {
    await expect(fetchOfficialBcv(respond("<html></html>"))).resolves.toBeNull();
  });
});
```

Añade a `worker/test/http.test.ts`:

```ts
it("fetchText devuelve texto y null en errores", async () => {
  const ok = (async () => new Response("<html>ok</html>", { status: 200 })) as unknown as typeof fetch;
  await expect(fetchText("https://example.com", ok)).resolves.toBe("<html>ok</html>");

  const bad = (async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
  await expect(fetchText("https://example.com", bad)).resolves.toBeNull();

  const throwing = (async () => {
    throw new Error("down");
  }) as unknown as typeof fetch;
  await expect(fetchText("https://example.com", throwing)).resolves.toBeNull();
});
```

- [ ] **Step 3: Ejecutar los tests para verlos fallar**

Run: `pnpm --filter rate-comparator-worker exec vitest run test/bcv.test.ts test/http.test.ts`
Expected: FAIL con "Cannot find module '../src/sources/bcv'" y "fetchText is not a function".

- [ ] **Step 4: Implementar constantes y `fetchText`**

En `worker/src/config.ts` añade:

```ts
export const BCV_URL = "https://www.bcv.org.ve/";
export const BCV_FETCH_TIMEOUT_MS = 3000;
```

En `worker/src/lib/http.ts` añade:

```ts
export async function fetchText(
  url: string,
  fetchFn: typeof fetch = fetch,
  timeoutMs: number = FETCH_TIMEOUT_MS,
): Promise<string | null> {
  try {
    const response = await fetchFn(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        accept: "text/html,application/xhtml+xml",
        "user-agent": "Mozilla/5.0 (compatible; BsODivisas/1.0)",
      },
    });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
}
```

- [ ] **Step 5: Implementar `worker/src/sources/bcv.ts`**

```ts
import { BCV_FETCH_TIMEOUT_MS, BCV_URL } from "../config";
import { fetchText } from "../lib/http";
import { buildQuote, isValidRate } from "../lib/validate";
import type { ParsedQuote } from "../types";

export function parseBcvNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s/g, "");
  if (!/^\d[\d.,]*$/.test(cleaned)) return null;

  let normalized: string;
  if (cleaned.includes(",")) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, "");
  } else {
    normalized = cleaned;
  }

  const value = Number(normalized);
  return isValidRate(value) ? value : null;
}

function extractRate(html: string, id: string): number | null {
  const pattern = new RegExp(
    `id="${id}"[\\s\\S]*?<strong[^>]*>\\s*([\\d.,]+)\\s*</strong>`,
    "i",
  );
  const match = html.match(pattern);
  return match?.[1] ? parseBcvNumber(match[1]) : null;
}

function extractValueDate(html: string): string | null {
  const match = html.match(/Fecha Valor:\s*<span[^>]*content="([^"]+)"/i);
  if (!match?.[1]) return null;
  const ms = Date.parse(match[1]);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export function parseBcvHtml(html: string): {
  usd: ParsedQuote | null;
  eur: ParsedQuote | null;
} {
  const asOf = extractValueDate(html);
  const usd = extractRate(html, "dolar");
  const eur = extractRate(html, "euro");
  return {
    usd: usd === null ? null : buildQuote({ ask: usd, bid: usd, asOf }),
    eur: eur === null ? null : buildQuote({ ask: eur, bid: eur, asOf }),
  };
}

export async function fetchOfficialBcv(
  fetchFn: typeof fetch = fetch,
): Promise<{ usd: ParsedQuote | null; eur: ParsedQuote | null } | null> {
  const html = await fetchText(BCV_URL, fetchFn, BCV_FETCH_TIMEOUT_MS);
  if (!html) return null;

  const parsed = parseBcvHtml(html);
  return parsed.usd === null && parsed.eur === null ? null : parsed;
}
```

- [ ] **Step 6: Verificar que pasan**

Run: `pnpm --filter rate-comparator-worker exec vitest run test/bcv.test.ts test/http.test.ts`
Expected: PASS.

Run: `pnpm --filter rate-comparator-worker typecheck`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add worker/src/config.ts worker/src/lib/http.ts worker/src/sources/bcv.ts \
        worker/test/fixtures/bcv.html worker/test/raw.d.ts \
        worker/test/bcv.test.ts worker/test/http.test.ts
git commit -m "feat(worker): parse and fetch BCV official rates"
```

---

### Task 4: Modelo de fuente BCV en el snapshot

**Files:**
- Modify: `worker/src/types.ts:1`
- Modify: `worker/src/kv/snapshot.ts:17-19`
- Modify: `worker/src/config.ts`
- Test: `worker/test/snapshot.test.ts`

**Interfaces:**
- Produces: `RateSource = "dolarapi" | "criptoya" | "bcv"`.
- Produces constant: `BCV_REFRESH_MS = 15 * 60 * 1000`.
- Consumes: `sanitizeRate` existente.

- [ ] **Step 1: Añadir el test que falla**

En `worker/test/snapshot.test.ts`, añade:

```ts
it("conserva source bcv al leer el snapshot", async () => {
  const { kv } = memoryKv();
  const snapshot = emptySnapshot(NOW);
  snapshot.rates.officialUsd = {
    ask: 936.96,
    bid: 936.96,
    mid: 936.96,
    asOf: "2026-12-08T04:00:00.000Z",
    fetchedAt: NOW,
    source: "bcv",
  };
  await writeSnapshot(kv, snapshot);

  const loaded = await readSnapshot(kv, NOW);
  expect(loaded.rates.officialUsd.source).toBe("bcv");
});

it("descarta sources desconocidos", async () => {
  const { kv } = memoryKv();
  const snapshot = emptySnapshot(NOW);
  snapshot.rates.parallel = {
    ask: 1084,
    bid: 1087,
    mid: 1085.5,
    asOf: NOW,
    fetchedAt: NOW,
    source: "otra" as never,
  };
  await writeSnapshot(kv, snapshot);

  const loaded = await readSnapshot(kv, NOW);
  expect(loaded.rates.parallel.source).toBeNull();
});
```

- [ ] **Step 2: Ejecutar para verlo fallar**

Run: `pnpm --filter rate-comparator-worker exec vitest run test/snapshot.test.ts`
Expected: FAIL en "conserva source bcv" con `source: null`.

- [ ] **Step 3: Implementar**

`worker/src/types.ts:1`:

```ts
export type RateSource = "dolarapi" | "criptoya" | "bcv";
```

`worker/src/kv/snapshot.ts`:

```ts
function sanitizeSource(value: unknown): RateSource | null {
  return value === "dolarapi" || value === "criptoya" || value === "bcv" ? value : null;
}
```

En `worker/src/config.ts` añade:

```ts
export const BCV_REFRESH_MS = 15 * 60 * 1000;
```

- [ ] **Step 4: Verificar**

Run: `pnpm --filter rate-comparator-worker exec vitest run test/snapshot.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add worker/src/types.ts worker/src/kv/snapshot.ts worker/src/config.ts \
        worker/test/snapshot.test.ts
git commit -m "feat(worker): accept bcv rate source in snapshot"
```

---

### Task 5: Composición oficial BCV + DolarApi

**Files:**
- Modify: `worker/src/sources/dolarapi.ts`
- Modify: `worker/test/dolarapi.test.ts`
- Create: `worker/src/services/official.ts`
- Test: `worker/test/official.test.ts`

**Interfaces:**
- Consumes: `fetchOfficialBcv(fetchFn?): Promise<{ usd; eur } | null>`.
- Produces: `fetchOfficialDolarApi(fetchFn?: typeof fetch): Promise<{ usd: ParsedQuote | null; eur: ParsedQuote | null }>` (renombrada desde `fetchOfficial`).
- Produces: `OfficialQuote = { quote: ParsedQuote; source: "bcv" | "dolarapi" }`.
- Produces: `OfficialQuotes = { usd: OfficialQuote | null; eur: OfficialQuote | null }`.
- Produces: `fetchOfficialQuotes(fetchFn?: typeof fetch): Promise<OfficialQuotes>`.

- [ ] **Step 1: Escribir el test que falla**

`worker/test/official.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { fetchOfficialQuotes } from "../src/services/official";

const BCV_URL = "https://www.bcv.org.ve/";
const DOLARAPI_URL = "https://ve.dolarapi.com/v1/cotizaciones";

const BCV_HTML =
  '<div id="dolar"><strong>936,96040000</strong></div>' +
  '<div id="euro"><strong>1.017,39845034</strong></div>' +
  '<span>Fecha Valor: <span content="2026-12-08T00:00:00-04:00"></span></span>';

const BCV_ONLY_USD =
  '<div id="dolar"><strong>936,96040000</strong></div>' +
  '<span>Fecha Valor: <span content="2026-12-08T00:00:00-04:00"></span></span>';

const DOLARAPI_BODY = [
  {
    moneda: "USD",
    fuente: "oficial",
    promedio: 900,
    fechaActualizacion: "2026-12-08T00:00:00-04:00",
  },
  {
    moneda: "EUR",
    fuente: "oficial",
    promedio: 1000,
    fechaActualizacion: "2026-12-08T00:00:00-04:00",
  },
];

function routedFetch(input: { bcvHtml?: string | null; fail?: string[] } = {}) {
  const calls: string[] = [];
  const fetchFn = (async (url: string) => {
    const target = String(url);
    calls.push(target);
    if (input.fail?.includes(target)) throw new Error(`fail ${target}`);
    if (target === BCV_URL) {
      return new Response(input.bcvHtml ?? BCV_HTML, { status: 200 });
    }
    return new Response(JSON.stringify(DOLARAPI_BODY), { status: 200 });
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

describe("fetchOfficialQuotes", () => {
  it("prefiere BCV por moneda y consulta ambas fuentes en paralelo", async () => {
    const { fetchFn, calls } = routedFetch();
    const result = await fetchOfficialQuotes(fetchFn);

    expect(result.usd).toMatchObject({ source: "bcv", quote: { ask: 936.9604 } });
    expect(result.eur).toMatchObject({ source: "bcv", quote: { ask: 1017.39845034 } });
    expect(calls).toEqual([BCV_URL, DOLARAPI_URL]);
  });

  it("usa DolarApi solo para la moneda que falta en BCV", async () => {
    const { fetchFn } = routedFetch({ bcvHtml: BCV_ONLY_USD });
    const result = await fetchOfficialQuotes(fetchFn);

    expect(result.usd).toMatchObject({ source: "bcv", quote: { ask: 936.9604 } });
    expect(result.eur).toMatchObject({ source: "dolarapi", quote: { ask: 1000 } });
  });

  it("cae completamente a DolarApi si BCV falla", async () => {
    const { fetchFn } = routedFetch({ fail: [BCV_URL] });
    const result = await fetchOfficialQuotes(fetchFn);

    expect(result.usd).toMatchObject({ source: "dolarapi", quote: { ask: 900 } });
    expect(result.eur).toMatchObject({ source: "dolarapi", quote: { ask: 1000 } });
  });

  it("devuelve null por moneda si ambas fuentes fallan", async () => {
    const { fetchFn } = routedFetch({ fail: [BCV_URL, DOLARAPI_URL] });
    await expect(fetchOfficialQuotes(fetchFn)).resolves.toEqual({ usd: null, eur: null });
  });
});
```

- [ ] **Step 2: Ejecutar para verlo fallar**

Run: `pnpm --filter rate-comparator-worker exec vitest run test/official.test.ts`
Expected: FAIL con "Cannot find module '../src/services/official'".

- [ ] **Step 3: Renombrar `fetchOfficial` a `fetchOfficialDolarApi`**

En `worker/src/sources/dolarapi.ts` cambia el nombre de la función exportada y actualiza `worker/test/dolarapi.test.ts` (import y `describe`). No cambies su lógica.

- [ ] **Step 4: Implementar `worker/src/services/official.ts`**

```ts
import type { ParsedQuote } from "../types";
import { fetchOfficialBcv } from "../sources/bcv";
import { fetchOfficialDolarApi } from "../sources/dolarapi";

export interface OfficialQuote {
  quote: ParsedQuote;
  source: "bcv" | "dolarapi";
}

export interface OfficialQuotes {
  usd: OfficialQuote | null;
  eur: OfficialQuote | null;
}

export async function fetchOfficialQuotes(
  fetchFn: typeof fetch = fetch,
): Promise<OfficialQuotes> {
  const [bcvResult, dolarResult] = await Promise.allSettled([
    fetchOfficialBcv(fetchFn),
    fetchOfficialDolarApi(fetchFn),
  ]);

  const bcv = bcvResult.status === "fulfilled" ? bcvResult.value : null;
  const dolar =
    dolarResult.status === "fulfilled"
      ? dolarResult.value
      : { usd: null, eur: null };

  return {
    usd: bcv?.usd
      ? { quote: bcv.usd, source: "bcv" }
      : dolar.usd
        ? { quote: dolar.usd, source: "dolarapi" }
        : null,
    eur: bcv?.eur
      ? { quote: bcv.eur, source: "bcv" }
      : dolar.eur
        ? { quote: dolar.eur, source: "dolarapi" }
        : null,
  };
}
```

- [ ] **Step 5: Verificar**

Run: `pnpm --filter rate-comparator-worker exec vitest run test/official.test.ts test/dolarapi.test.ts`
Expected: PASS.

Run: `pnpm --filter rate-comparator-worker typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add worker/src/sources/dolarapi.ts worker/src/services/official.ts \
        worker/test/dolarapi.test.ts worker/test/official.test.ts
git commit -m "feat(worker): compose BCV primary with DolarApi fallback"
```

---

### Task 6: Refresco oficial consciente de la ventana BCV

**Files:**
- Modify: `worker/src/services/rates.ts`
- Modify: `worker/test/rates.test.ts`

**Interfaces:**
- Consumes: `fetchOfficialQuotes`, `isBcvPublicationWindow`, `isValueDateInFuture`, `BCV_REFRESH_MS`.
- Produces: `officialRefreshMs(nowMs: number, rates: Snapshot["rates"]): number` (exportada para test directo).
- Mantiene: `RatesService.getRates(deps)`, `RatesDeps`, `RatesResult` sin cambios.

- [ ] **Step 1: Reescribir el harness de `worker/test/rates.test.ts`**

Cambia `T0` a un martes en ventana:

```ts
import bcvHtml from "./fixtures/bcv.html?raw";
import { BCV_REFRESH_MS, OFFICIAL_REFRESH_MS } from "../src/config";
import { emptyRate } from "../src/kv/snapshot";
import { officialRefreshMs } from "../src/services/rates";

const T0 = Date.parse("2026-12-08T18:00:00.000Z"); // martes 14:00 Caracas
```

Actualiza `OFFICIAL_BODY` para que use `fechaActualizacion: "2026-12-08T00:00:00-04:00"` y añade `BCV_URL`:

```ts
const BCV_URL = "https://www.bcv.org.ve/";
```

Sustituye `routedFetch` por:

```ts
function routedFetch(
  fail: string[] = [],
  options: { bcvHtml?: string; officialBody?: unknown } = {},
) {
  const calls: string[] = [];
  const fetchFn = (async (input: string) => {
    const url = String(input);
    calls.push(url);
    if (fail.includes(url)) throw new Error(`fail ${url}`);
    if (url === BCV_URL) {
      return new Response(options.bcvHtml ?? bcvHtml, { status: 200 });
    }
    const body =
      url === CRIPTOYA_URL
        ? CRIPTOYA_BODY
        : url === PARALLEL_URL
          ? PARALLEL_BODY
          : (options.officialBody ?? OFFICIAL_BODY);
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}
```

En `snapshotWith`, usa `source: "bcv"` por defecto para las oficiales.

Actualiza además los tests existentes que cambian de comportamiento:

- Primer test "consulta las tres fuentes": `officialUsd` pasa a `{ ask: 936.9604, asOf: "2026-12-08T04:00:00.000Z", source: "bcv", status: "fresh" }`, `calls` pasa a `toHaveLength(4)` (BCV + DolarApi oficial + CriptoYa + DolarApi paralelo) y sigue `state.puts === 1`.
- Test "sirve de caché dentro de la ventana": `calls` pasa a `toHaveLength(4)`.
- Test "responde 503 cuando no hay snapshot y fallan todas las fuentes": añade `BCV_URL` a la lista de fallos.
- El resto de tests del paralelo no cambian.

- [ ] **Step 2: Añadir los tests de ventana y fallback**

Añade a `worker/test/rates.test.ts`:

```ts
describe("officialRefreshMs", () => {
  const snapshotRates = (usdAsOf: string | null, eurAsOf: string | null = null) => {
    const officialUsd = emptyRate();
    const officialEur = emptyRate();
    officialUsd.asOf = usdAsOf;
    officialEur.asOf = eurAsOf;
    return { officialUsd, officialEur, parallel: emptyRate() };
  };

  it("usa 15 min en ventana si la fecha valor no es futura", () => {
    expect(officialRefreshMs(T0, snapshotRates("2026-12-08T04:00:00.000Z"))).toBe(BCV_REFRESH_MS);
  });

  it("vuelve a 6 h cuando ya publicó la fecha futura", () => {
    expect(officialRefreshMs(T0, snapshotRates("2026-12-09T04:00:00.000Z"))).toBe(OFFICIAL_REFRESH_MS);
  });

  it("usa 6 h fuera de la ventana", () => {
    const before = Date.parse("2026-12-08T13:00:00.000Z");
    expect(officialRefreshMs(before, snapshotRates(null))).toBe(OFFICIAL_REFRESH_MS);
  });
});
```

Y estos tests de servicio:

```ts
it("usa BCV como fuente oficial y expone la fecha valor", async () => {
  const { kv } = memoryKv();
  const { fetchFn } = routedFetch();
  const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });

  if (!result.ok) throw new Error("expected ok");
  expect(result.body.rates.officialUsd).toMatchObject({
    ask: 936.9604,
    asOf: "2026-12-08T04:00:00.000Z",
    source: "bcv",
    status: "fresh",
  });
  expect(result.body.rates.officialEur).toMatchObject({
    ask: 1017.39845034,
    source: "bcv",
  });
});

it("usa DolarApi cuando BCV falla", async () => {
  const { kv } = memoryKv();
  const { fetchFn } = routedFetch([BCV_URL]);
  const result = await createRatesService().getRates({ kv, fetchFn, now: () => T0 });

  if (!result.ok) throw new Error("expected ok");
  expect(result.body.rates.officialUsd).toMatchObject({
    source: "dolarapi",
    asOf: "2026-12-08T04:00:00.000Z",
  });
});

it("reintenta BCV cada 15 min en ventana mientras la fecha valor no sea futura", async () => {
  const { kv } = memoryKv();
  const { fetchFn, calls } = routedFetch([BCV_URL]);
  const service = createRatesService();
  await service.getRates({ kv, fetchFn, now: () => T0 });
  const before = calls.length;

  await service.getRates({ kv, fetchFn, now: () => T0 + BCV_REFRESH_MS + 1 });
  expect(calls.slice(before)).toContain(BCV_URL);
});

it("deja de insistir cuando BCV ya publicó la fecha futura", async () => {
  const futureHtml = bcvHtml.replace(
    'content="2026-12-08T00:00:00-04:00"',
    'content="2026-12-09T00:00:00-04:00"',
  );
  const { kv } = memoryKv();
  const { fetchFn, calls } = routedFetch([], { bcvHtml: futureHtml });
  const service = createRatesService();
  await service.getRates({ kv, fetchFn, now: () => T0 });
  const before = calls.length;

  await service.getRates({ kv, fetchFn, now: () => T0 + BCV_REFRESH_MS + 1 });
  expect(calls.slice(before)).toEqual([CRIPTOYA_URL, PARALLEL_URL]);
});

it("conserva la tasa oficial previa y no escribe KV si ambas fuentes oficiales fallan", async () => {
  const official = stored(926.3592, 926.3592, iso(T0), "bcv");
  official.asOf = "2026-12-08T04:00:00.000Z";
  const { kv, state } = memoryKv(
    snapshotWith(stored(1084, 1087, iso(T0), "criptoya"), official, official),
  );
  const { fetchFn } = routedFetch([
    BCV_URL,
    OFFICIAL_URL,
    CRIPTOYA_URL,
    PARALLEL_URL,
  ]);
  const result = await createRatesService().getRates({
    kv,
    fetchFn,
    now: () => T0 + 16 * 60_000,
  });

  if (!result.ok) throw new Error("expected ok");
  expect(result.body.rates.officialUsd).toMatchObject({ ask: 926.3592, source: "bcv" });
  expect(state.puts).toBe(0);
});
```

- [ ] **Step 3: Ejecutar para verlo fallar**

Run: `pnpm --filter rate-comparator-worker exec vitest run test/rates.test.ts`
Expected: FAIL porque el servicio aún usa `fetchOfficial` y `OFFICIAL_REFRESH_MS`.

- [ ] **Step 4: Implementar el refresco y el merge**

En `worker/src/services/rates.ts`:

```ts
import { BCV_REFRESH_MS, OFFICIAL_REFRESH_MS } from "../config";
import { isBcvPublicationWindow, isValueDateInFuture } from "../lib/time";
import { fetchOfficialQuotes, type OfficialQuotes } from "./official";
```

Elimina el import de `fetchOfficial` desde `../sources/dolarapi`; solo debe quedar `fetchParallelDolarApi`.

Añade:

```ts
export function officialRefreshMs(nowMs: number, rates: Snapshot["rates"]): number {
  const alreadyPublished =
    isValueDateInFuture(rates.officialUsd.asOf, nowMs) ||
    isValueDateInFuture(rates.officialEur.asOf, nowMs);
  return isBcvPublicationWindow(nowMs) && !alreadyPublished
    ? BCV_REFRESH_MS
    : OFFICIAL_REFRESH_MS;
}
```

Sustituye el cálculo de `officialDue`:

```ts
const officialRefresh = officialRefreshMs(nowMs, snapshot.rates);
const officialDue =
  isDue(snapshot.rates.officialUsd, nowMs, officialRefresh) ||
  isDue(snapshot.rates.officialEur, nowMs, officialRefresh);
```

Sustituye la promesa oficial:

```ts
const officialPromise: Promise<OfficialQuotes | null> = officialDue
  ? fetchOfficialQuotes(fetchFn)
  : Promise.resolve(null);
```

Sustituye el merge oficial:

```ts
const officialResult = official.status === "fulfilled" ? official.value : null;
if (officialDue && officialResult) {
  if (officialResult.usd) {
    rates.officialUsd = applyQuote(
      officialResult.usd.quote,
      officialResult.usd.source,
      nowIso,
    );
    updated = true;
  }
  if (officialResult.eur) {
    rates.officialEur = applyQuote(
      officialResult.eur.quote,
      officialResult.eur.source,
      nowIso,
    );
    updated = true;
  }
}
```

No cambies el flujo del paralelo, ni `toRateQuote`, ni la condición de 503, ni `cached`/`degraded`.

- [ ] **Step 5: Verificar toda la suite del Worker**

Run: `pnpm --filter rate-comparator-worker test`
Expected: PASS.

Run: `pnpm --filter rate-comparator-worker typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add worker/src/services/rates.ts worker/test/rates.test.ts
git commit -m "feat(worker): refresh official rates on BCV schedule"
```

---

### Task 7: Fuente BCV en el contrato del frontend

**Files:**
- Modify: `web/src/types.ts:1`
- Modify: `web/src/lib/storage.ts:28`
- Test: `web/test/storage.test.ts`

**Interfaces:**
- Produces: `RateSource = "dolarapi" | "criptoya" | "bcv"` en el frontend.
- Consumes: `sanitizeRateQuote` existente.

- [ ] **Step 1: Añadir el test que falla**

En `web/test/storage.test.ts`:

```ts
it("conserva source bcv al sanear", () => {
  const response: RatesResponse = {
    ...mockResponse,
    rates: {
      ...mockResponse.rates,
      officialUsd: {
        ...mockResponse.rates.officialUsd,
        source: "bcv",
        asOf: "2026-12-08T04:00:00.000Z",
      },
    },
  };

  expect(sanitizeRatesResponse(response)?.rates.officialUsd.source).toBe("bcv");
});
```

- [ ] **Step 2: Ejecutar para verlo fallar**

Run: `pnpm --filter web exec vitest run test/storage.test.ts`
Expected: FAIL de TypeScript o `source: null`.

- [ ] **Step 3: Implementar**

`web/src/types.ts:1`:

```ts
export type RateSource = "dolarapi" | "criptoya" | "bcv";
```

`web/src/lib/storage.ts`:

```ts
const source =
  obj.source === "dolarapi" || obj.source === "criptoya" || obj.source === "bcv"
    ? obj.source
    : null;
```

- [ ] **Step 4: Verificar**

Run: `pnpm --filter web exec vitest run test/storage.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/types.ts web/src/lib/storage.ts web/test/storage.test.ts
git commit -m "feat(web): accept bcv source in stored rates"
```

---

### Task 8: Formato de fecha valor, etiquetas y parser venezolano

**Files:**
- Modify: `web/src/lib/format.ts`
- Create: `web/src/lib/labels.ts`
- Create: `web/src/lib/vigencia.ts`
- Modify: `web/src/lib/parse.ts`
- Test: `web/test/format.test.ts`
- Test: `web/test/vigencia.test.ts`
- Test: `web/test/parse.test.ts`

**Interfaces:**
- Produces: `formatCaracasDateShort(isoDate: string | null): string | null` → `"08/12"`.
- Produces: `formatCaracasDateLong(isoDate: string | null): string | undefined`.
- Produces: `caracasDateKey(isoDate: string | null): string | null`.
- Produces: `formatEur(value: number): string` y `formatDivisa(value: number, currency: "USD" | "EUR"): string`.
- Modifica: `formatExactDate(isoDate, timeZone?)`.
- Produces: `formatSourceLabel(source: RateQuote["source"]): string`.
- Produces: `OfficialVigencia`, `getOfficialVigencia(asOf, referenceIso)`, `formatOfficialMeta({ source, asOf, referenceIso })`.
- Produces: `parseVenezuelanAmount(raw: string): number | null`.

- [ ] **Step 1: Escribir los tests que fallan**

Añade a `web/test/format.test.ts`:

```ts
import { formatCaracasDateShort, formatDivisa, formatEur } from "../src/lib/format";

it("formatea fechas en Caracas, no en la timezone del entorno", () => {
  expect(formatCaracasDateShort("2026-12-08T04:00:00.000Z")).toBe("08/12");
  expect(formatCaracasDateShort("2026-12-09T03:59:59.000Z")).toBe("08/12");
  expect(formatCaracasDateShort("2026-12-09T04:00:00.000Z")).toBe("09/12");
  expect(formatCaracasDateShort(null)).toBeNull();
});

it("formatea divisas EUR y USD", () => {
  expect(formatEur(3.44)).toBe("EUR 3,44");
  expect(formatDivisa(3.44, "EUR")).toBe("EUR 3,44");
  expect(formatDivisa(3.44, "USD")).toBe("USD 3,44");
});
```

`web/test/vigencia.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { formatOfficialMeta, getOfficialVigencia } from "../src/lib/vigencia";

const REF = "2026-12-08T17:00:00.000Z"; // martes 13:00 Caracas

describe("getOfficialVigencia", () => {
  it("distingue hoy, futura y pasada", () => {
    expect(getOfficialVigencia("2026-12-08T04:00:00.000Z", REF)).toBe("vigente-hoy");
    expect(getOfficialVigencia("2026-12-09T04:00:00.000Z", REF)).toBe("ya-publicada");
    expect(getOfficialVigencia("2026-12-05T04:00:00.000Z", REF)).toBe("vigente");
    expect(getOfficialVigencia(null, REF)).toBe("sin-fecha");
  });

  it("usa la fecha de Caracas, no UTC", () => {
    expect(
      getOfficialVigencia("2026-12-09T04:00:00.000Z", "2026-12-09T03:00:00.000Z"),
    ).toBe("ya-publicada");
    expect(
      getOfficialVigencia("2026-12-09T04:00:00.000Z", "2026-12-09T05:00:00.000Z"),
    ).toBe("vigente-hoy");
  });
});

describe("formatOfficialMeta", () => {
  it("incluye fuente, vigencia y fecha valor corta", () => {
    expect(
      formatOfficialMeta({
        source: "bcv",
        asOf: "2026-12-08T04:00:00.000Z",
        referenceIso: REF,
      }),
    ).toBe("BCV · vigente hoy · fecha valor 08/12");

    expect(
      formatOfficialMeta({
        source: "bcv",
        asOf: "2026-12-09T04:00:00.000Z",
        referenceIso: REF,
      }),
    ).toBe("BCV · ya publicada · fecha valor 09/12");
  });

  it("no inventa una fecha si falta", () => {
    expect(
      formatOfficialMeta({ source: "dolarapi", asOf: null, referenceIso: REF }),
    ).toBe("DolarApi · sin fecha valor");
  });
});
```

Añade a `web/test/parse.test.ts`:

```ts
import { parseVenezuelanAmount } from "../src/lib/parse";

describe("parseVenezuelanAmount", () => {
  it("acepta separadores de miles y coma decimal", () => {
    expect(parseVenezuelanAmount("3.500")).toBe(3500);
    expect(parseVenezuelanAmount("3.500,50")).toBe(3500.5);
    expect(parseVenezuelanAmount("3,5")).toBe(3.5);
    expect(parseVenezuelanAmount("3500")).toBe(3500);
  });

  it("rechaza entradas ambiguas o vacías", () => {
    expect(parseVenezuelanAmount("")).toBeNull();
    expect(parseVenezuelanAmount("1.2.3")).toBeNull();
    expect(parseVenezuelanAmount("abc")).toBeNull();
  });
});
```

- [ ] **Step 2: Ejecutar para verlos fallar**

Run: `pnpm --filter web exec vitest run test/format.test.ts test/vigencia.test.ts test/parse.test.ts`
Expected: FAIL por módulos/funciones inexistentes.

- [ ] **Step 3: Implementar `format.ts`**

Añade (y agrega el parámetro opcional `timeZone` a `formatExactDate`, pasándolo a los tres `Intl.DateTimeFormat`):

```ts
export function formatCaracasDateShort(isoDate: string | null): string | null {
  if (!isoDate) return null;
  const ms = Date.parse(isoDate);
  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms - 4 * 60 * 60 * 1000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}`;
}

export function formatCaracasDateLong(isoDate: string | null): string | undefined {
  if (!isoDate) return undefined;
  const date = new Date(isoDate);
  if (!Number.isFinite(date.getTime())) return undefined;
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function caracasDateKey(isoDate: string | null): string | null {
  if (!isoDate) return null;
  const ms = Date.parse(isoDate);
  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms - 4 * 60 * 60 * 1000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function formatEur(value: number): string {
  return new Intl.NumberFormat("es-VE", {
    style: "currency",
    currency: "EUR",
  }).format(value).replace(/\u00A0/g, " ");
}

export function formatDivisa(value: number, currency: "USD" | "EUR"): string {
  return currency === "EUR" ? formatEur(value) : formatUsd(value);
}
```

- [ ] **Step 4: Implementar `labels.ts` y `vigencia.ts`**

`web/src/lib/labels.ts`:

```ts
import type { RateQuote } from "../types";

export function formatSourceLabel(source: RateQuote["source"]): string {
  if (source === "bcv") return "BCV";
  if (source === "dolarapi") return "DolarApi";
  if (source === "criptoya") return "CriptoYa";
  return "---";
}
```

`web/src/lib/vigencia.ts`:

```ts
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
```

- [ ] **Step 5: Implementar `parseVenezuelanAmount` en `parse.ts`**

```ts
export function parseVenezuelanAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;

  const cleaned = trimmed.replace(/\s/g, "");
  if (!/^\d[\d.,]*$/.test(cleaned)) return null;

  let normalized: string;
  if (cleaned.includes(",")) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, "");
  } else {
    normalized = cleaned;
  }

  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0 || value > MAX_INPUT_AMOUNT) return null;
  return value;
}
```

- [ ] **Step 6: Verificar**

Run: `pnpm --filter web exec vitest run test/format.test.ts test/vigencia.test.ts test/parse.test.ts`
Expected: PASS.

Run: `pnpm --filter web typecheck`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add web/src/lib/format.ts web/src/lib/labels.ts web/src/lib/vigencia.ts \
        web/src/lib/parse.ts web/test/format.test.ts web/test/vigencia.test.ts \
        web/test/parse.test.ts
git commit -m "feat(web): format BCV value dates and Venezuelan amounts"
```

---

### Task 9: Tarjeta de tasas con fecha valor y vigencia

**Files:**
- Modify: `web/src/components/RatesTransparency.tsx`
- Test: `web/test/RatesTransparency.test.tsx`

**Interfaces:**
- Consumes: `formatOfficialMeta`, `formatCaracasDateLong`, `formatExactDate(iso, "America/Caracas")`, `formatSourceLabel`.
- Mantiene: props `{ rates, generatedAt, result, base, amount }`.

- [ ] **Step 1: Escribir el test que falla**

`web/test/RatesTransparency.test.tsx`:

```tsx
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { RatesTransparency } from "../src/components/RatesTransparency";
import type { RatesMap } from "../src/types";

function ratesWith(overrides: Partial<RatesMap["officialUsd"]> = {}): RatesMap {
  return {
    officialUsd: {
      ask: 936.9604,
      bid: 936.9604,
      mid: 936.9604,
      asOf: "2026-12-08T04:00:00.000Z",
      fetchedAt: "2026-12-08T17:00:00.000Z",
      source: "bcv",
      status: "fresh",
      ...overrides,
    },
    officialEur: {
      ask: 1017.39845034,
      bid: 1017.39845034,
      mid: 1017.39845034,
      asOf: "2026-12-08T04:00:00.000Z",
      fetchedAt: "2026-12-08T17:00:00.000Z",
      source: "bcv",
      status: "fresh",
    },
    parallel: {
      ask: 1084,
      bid: 1087,
      mid: 1085.5,
      asOf: new Date(Date.now() - 12_000).toISOString(),
      fetchedAt: new Date().toISOString(),
      source: "criptoya",
      status: "fresh",
    },
  };
}

const GENERATED_AT = "2026-12-08T17:00:00.000Z";

function renderCard(rates: RatesMap) {
  return render(
    <RatesTransparency
      rates={rates}
      generatedAt={GENERATED_AT}
      result={{ status: "empty" }}
      base="USD_BCV"
      amount={null}
    />,
  );
}

describe("RatesTransparency", () => {
  it("muestra fecha valor y vigencia para la tasa oficial", () => {
    renderCard(ratesWith());
    // USD y EUR comparten la misma fecha valor; ambas filas muestran la etiqueta.
    expect(
      screen.getAllByText("BCV · vigente hoy · fecha valor 08/12"),
    ).toHaveLength(2);
    expect(screen.queryByText(/BCV · hace/)).not.toBeInTheDocument();
  });

  it("avisa cuando la fecha valor ya es del siguiente día", () => {
    renderCard(ratesWith({ asOf: "2026-12-09T04:00:00.000Z" }));
    expect(
      screen.getByText("BCV · ya publicada · fecha valor 09/12"),
    ).toBeInTheDocument();
  });

  it("conserva la edad relativa solo para el paralelo", () => {
    renderCard(ratesWith());
    expect(screen.getByText(/CriptoYa/)).toBeInTheDocument();
    expect(screen.getByText(/hace/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Ejecutar para verlo fallar**

Run: `pnpm --filter web exec vitest run test/RatesTransparency.test.tsx`
Expected: FAIL; la fila oficial sigue mostrando "hace X".

- [ ] **Step 3: Implementar**

En `RatesTransparency.tsx`:

- Elimina la función local `formatSourceLabel`; importa `formatSourceLabel` desde `../lib/labels`.
- Importa `formatCaracasDateLong` y `formatOfficialMeta`.
- Para cada oficial:

```tsx
const meta = formatOfficialMeta({
  source: rate.source,
  asOf: rate.asOf,
  referenceIso: generatedAt ?? null,
});

const valueDateLong = formatCaracasDateLong(rate.asOf);
const fetchedLong = formatExactDate(rate.fetchedAt, "America/Caracas");
const title = [
  valueDateLong ? `Fecha valor: ${valueDateLong}` : null,
  fetchedLong ? `Consultada: ${fetchedLong}` : null,
]
  .filter(Boolean)
  .join(" · ") || undefined;
```

- Renderiza:

```tsx
<div className="rate-row-meta">
  <span title={title}>{meta}</span>
</div>
```

- Deja intacta la fila del paralelo (`formatRelativeAge` + `formatSourceLabel`).

- [ ] **Step 4: Verificar**

Run: `pnpm --filter web exec vitest run test/RatesTransparency.test.tsx`
Expected: PASS.

Run: `pnpm --filter web typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/components/RatesTransparency.tsx web/test/RatesTransparency.test.tsx
git commit -m "feat(web): show BCV value date and validity"
```

---

### Task 10: Lógica pura de la calculadora

**Files:**
- Create: `web/src/lib/calculator.ts`
- Test: `web/test/calculator.test.ts`

**Interfaces:**
- Produces: `CalculatorRateKey = "officialUsd" | "officialEur" | "parallel"`.
- Produces: `CalculatorDirection = "divisa-to-ves" | "ves-to-divisa"`.
- Produces: `CalculatorOption = { key; label; currency: "USD" | "EUR" }`.
- Produces: `CALCULATOR_OPTIONS` con exactamente `USD BCV`, `EUR BCV`, `Paralelo`.
- Produces: `getCalculatorRate(rates: RatesMap | null, key: CalculatorRateKey): number | null`.
- Produces: `convertAmount(amount: number | null, rate: number | null, direction: CalculatorDirection): number | null`.

- [ ] **Step 1: Escribir el test que falla**

`web/test/calculator.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  CALCULATOR_OPTIONS,
  convertAmount,
  getCalculatorRate,
} from "../src/lib/calculator";
import type { RatesMap } from "../src/types";

const rates: RatesMap = {
  officialUsd: {
    ask: 936.9604,
    bid: 936.9604,
    mid: 936.9604,
    asOf: "2026-12-08T04:00:00.000Z",
    fetchedAt: "2026-12-08T17:00:00.000Z",
    source: "bcv",
    status: "fresh",
  },
  officialEur: {
    ask: 1017.39845034,
    bid: 1017.39845034,
    mid: 1017.39845034,
    asOf: "2026-12-08T04:00:00.000Z",
    fetchedAt: "2026-12-08T17:00:00.000Z",
    source: "bcv",
    status: "fresh",
  },
  parallel: {
    ask: 1084,
    bid: 1087,
    mid: 1085.5,
    asOf: "2026-12-08T17:00:00.000Z",
    fetchedAt: "2026-12-08T17:00:00.000Z",
    source: "criptoya",
    status: "fresh",
  },
};

describe("CALCULATOR_OPTIONS", () => {
  it("expone exactamente las tres tasas de la app", () => {
    expect(CALCULATOR_OPTIONS.map((option) => option.label)).toEqual([
      "USD BCV",
      "EUR BCV",
      "Paralelo",
    ]);
  });
});

describe("getCalculatorRate", () => {
  it("lee el ask de la tasa seleccionada", () => {
    expect(getCalculatorRate(rates, "officialUsd")).toBe(936.9604);
    expect(getCalculatorRate(rates, "officialEur")).toBe(1017.39845034);
    expect(getCalculatorRate(rates, "parallel")).toBe(1084);
  });

  it("devuelve null si no hay tasas o la tasa es inválida", () => {
    expect(getCalculatorRate(null, "officialUsd")).toBeNull();
    expect(
      getCalculatorRate(
        { ...rates, parallel: { ...rates.parallel, ask: 0 } },
        "parallel",
      ),
    ).toBeNull();
  });
});

describe("convertAmount", () => {
  it("convierte divisa a bolívares", () => {
    expect(convertAmount(3.5, 936.9604, "divisa-to-ves")).toBeCloseTo(3279.3614, 4);
    expect(convertAmount(3.5, 1084, "divisa-to-ves")).toBe(3794);
  });

  it("convierte bolívares a divisa", () => {
    expect(convertAmount(3500, 936.9604, "ves-to-divisa")).toBeCloseTo(3.7354, 4);
  });

  it("nunca produce NaN ni Infinity", () => {
    expect(convertAmount(null, 936.96, "divisa-to-ves")).toBeNull();
    expect(convertAmount(3.5, null, "divisa-to-ves")).toBeNull();
    expect(convertAmount(3.5, 0, "divisa-to-ves")).toBeNull();
    expect(convertAmount(-1, 936.96, "divisa-to-ves")).toBeNull();
    expect(convertAmount(Number.NaN, 936.96, "divisa-to-ves")).toBeNull();
  });
});
```

- [ ] **Step 2: Ejecutar para verlo fallar**

Run: `pnpm --filter web exec vitest run test/calculator.test.ts`
Expected: FAIL con "Cannot find module '../src/lib/calculator'".

- [ ] **Step 3: Implementar `web/src/lib/calculator.ts`**

```ts
import { isValidPositiveRate } from "./parse";
import type { RatesMap } from "../types";

export type CalculatorRateKey = "officialUsd" | "officialEur" | "parallel";
export type CalculatorDirection = "divisa-to-ves" | "ves-to-divisa";

export interface CalculatorOption {
  key: CalculatorRateKey;
  label: string;
  currency: "USD" | "EUR";
}

export const CALCULATOR_OPTIONS: readonly CalculatorOption[] = [
  { key: "officialUsd", label: "USD BCV", currency: "USD" },
  { key: "officialEur", label: "EUR BCV", currency: "EUR" },
  { key: "parallel", label: "Paralelo", currency: "USD" },
];

export function getCalculatorRate(
  rates: RatesMap | null,
  key: CalculatorRateKey,
): number | null {
  const value = rates?.[key]?.ask;
  return isValidPositiveRate(value) ? value : null;
}

export function convertAmount(
  amount: number | null,
  rate: number | null,
  direction: CalculatorDirection,
): number | null {
  if (
    amount === null ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    rate === null ||
    !Number.isFinite(rate) ||
    rate <= 0
  ) {
    return null;
  }

  const result = direction === "divisa-to-ves" ? amount * rate : amount / rate;
  return Number.isFinite(result) ? result : null;
}
```

- [ ] **Step 4: Verificar**

Run: `pnpm --filter web exec vitest run test/calculator.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/calculator.ts web/test/calculator.test.ts
git commit -m "feat(web): add pure quick-calculator logic"
```

---

### Task 11: Drawer y convertidor de la calculadora

**Files:**
- Create: `web/src/components/CalculatorContent.tsx`
- Create: `web/src/components/CalculatorDrawer.tsx`
- Modify: `web/test/setup.ts`
- Test: `web/test/CalculatorDrawer.test.tsx`

**Interfaces:**
- Produces: `CalculatorDrawerProps = { open: boolean; rates: RatesMap | null; referenceIso: string | null; onClose: () => void }`.
- Produces: `CalculatorContentProps = { rates: RatesMap | null; referenceIso: string | null; amountInputRef?: React.RefObject<HTMLInputElement | null> }`.
- Consumes: `CALCULATOR_OPTIONS`, `getCalculatorRate`, `convertAmount`, `parseVenezuelanAmount`, `formatVes`, `formatDivisa`, `formatRate`, `formatOfficialMeta`, `formatSourceLabel`, `formatRelativeAge`.

- [ ] **Step 1: Asegurar `requestAnimationFrame` en jsdom**

Añade a `web/test/setup.ts`:

```ts
if (!window.requestAnimationFrame) {
  window.requestAnimationFrame = ((cb: FrameRequestCallback) =>
    window.setTimeout(() => cb(performance.now()), 0)) as typeof window.requestAnimationFrame;
  window.cancelAnimationFrame = ((id: number) =>
    window.clearTimeout(id)) as typeof window.cancelAnimationFrame;
}
```

- [ ] **Step 2: Escribir los tests que fallan**

`web/test/CalculatorDrawer.test.tsx`:

```tsx
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CalculatorContent } from "../src/components/CalculatorContent";
import { CalculatorDrawer } from "../src/components/CalculatorDrawer";
import type { RatesMap } from "../src/types";

const REF = "2026-12-08T17:00:00.000Z";

const rates: RatesMap = {
  officialUsd: {
    ask: 936.9604,
    bid: 936.9604,
    mid: 936.9604,
    asOf: "2026-12-08T04:00:00.000Z",
    fetchedAt: REF,
    source: "bcv",
    status: "fresh",
  },
  officialEur: {
    ask: 1017.39845034,
    bid: 1017.39845034,
    mid: 1017.39845034,
    asOf: "2026-12-08T04:00:00.000Z",
    fetchedAt: REF,
    source: "bcv",
    status: "fresh",
  },
  parallel: {
    ask: 1084,
    bid: 1087,
    mid: 1085.5,
    asOf: REF,
    fetchedAt: REF,
    source: "criptoya",
    status: "fresh",
  },
};

function advance(ms = 0) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("CalculatorDrawer lifecycle", () => {
  it("no renderiza nada cerrado y monta al abrir", () => {
    const { rerender } = render(
      <CalculatorDrawer open={false} rates={rates} referenceIso={REF} onClose={() => {}} />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    rerender(<CalculatorDrawer open rates={rates} referenceIso={REF} onClose={() => {}} />);
    advance(0);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("desmonta al terminar la transición de cierre", () => {
    const { rerender } = render(
      <CalculatorDrawer open rates={rates} referenceIso={REF} onClose={() => {}} />,
    );
    advance(0);

    rerender(<CalculatorDrawer open={false} rates={rates} referenceIso={REF} onClose={() => {}} />);
    fireEvent.transitionEnd(screen.getByRole("dialog"), { propertyName: "transform" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("usa un fallback de 320 ms si no llega transitionend", () => {
    const { rerender } = render(
      <CalculatorDrawer open rates={rates} referenceIso={REF} onClose={() => {}} />,
    );
    advance(0);

    rerender(<CalculatorDrawer open={false} rates={rates} referenceIso={REF} onClose={() => {}} />);
    advance(320);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("cancela el desmontaje si se reabre durante el cierre", () => {
    const { rerender } = render(
      <CalculatorDrawer open rates={rates} referenceIso={REF} onClose={() => {}} />,
    );
    advance(0);

    rerender(<CalculatorDrawer open={false} rates={rates} referenceIso={REF} onClose={() => {}} />);
    advance(100);
    rerender(<CalculatorDrawer open rates={rates} referenceIso={REF} onClose={() => {}} />);
    advance(0);
    advance(320);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("cierra con Escape y con click en el backdrop", () => {
    const onClose = vi.fn();
    render(<CalculatorDrawer open rates={rates} referenceIso={REF} onClose={onClose} />);
    advance(0);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(document.querySelector(".drawer-backdrop") as Element);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("devuelve el foco al elemento que abrió el drawer", () => {
    const trigger = document.createElement("button");
    document.body.appendChild(trigger);
    trigger.focus();

    const { unmount } = render(
      <CalculatorDrawer open rates={rates} referenceIso={REF} onClose={() => {}} />,
    );
    advance(0);
    unmount();

    expect(trigger).toHaveFocus();
    trigger.remove();
  });
});

describe("CalculatorContent", () => {
  it("muestra empty state sin tasas", () => {
    render(<CalculatorContent rates={null} referenceIso={REF} />);
    expect(screen.getByText(/Sin tasas guardadas/i)).toBeInTheDocument();
  });

  it("convierte USD BCV a bolívares con tasas cacheadas", () => {
    render(<CalculatorContent rates={rates} referenceIso={REF} />);
    fireEvent.change(screen.getByLabelText(/Monto en divisa/i), {
      target: { value: "3,5" },
    });
    expect(screen.getByText("3.279,36 Bs")).toBeInTheDocument();
  });

  it("convierte bolívares a divisa y permite cambiar de tasa", () => {
    render(<CalculatorContent rates={rates} referenceIso={REF} />);
    fireEvent.click(screen.getByRole("button", { name: "EUR BCV" }));
    fireEvent.click(screen.getByRole("button", { name: "Bs → Divisa" }));
    fireEvent.change(screen.getByLabelText(/Monto en bolívares/i), {
      target: { value: "3.500" },
    });
    expect(screen.getByText("EUR 3,44")).toBeInTheDocument();
  });

  it("deshabilita tasas no disponibles", () => {
    render(
      <CalculatorContent
        rates={{ ...rates, parallel: { ...rates.parallel, ask: null } }}
        referenceIso={REF}
      />,
    );
    expect(screen.getByRole("button", { name: "Paralelo" })).toBeDisabled();
  });
});
```

- [ ] **Step 3: Ejecutar para verlos fallar**

Run: `pnpm --filter web exec vitest run test/CalculatorDrawer.test.tsx`
Expected: FAIL por componentes inexistentes.

- [ ] **Step 4: Implementar `CalculatorContent.tsx`**

Estructura obligatoria:

```tsx
const [rawAmount, setRawAmount] = useState("");
const [rateKey, setRateKey] = useState<CalculatorRateKey>("officialUsd");
const [direction, setDirection] = useState<CalculatorDirection>("divisa-to-ves");

const available = CALCULATOR_OPTIONS.filter(
  (option) => getCalculatorRate(rates, option.key) !== null,
);

useEffect(() => {
  if (getCalculatorRate(rates, rateKey) !== null) return;
  const next = CALCULATOR_OPTIONS.find(
    (item) => getCalculatorRate(rates, item.key) !== null,
  );
  if (next) setRateKey(next.key);
}, [rates, rateKey]);

const option = CALCULATOR_OPTIONS.find((item) => item.key === rateKey) ?? CALCULATOR_OPTIONS[0];
const rate = getCalculatorRate(rates, option.key);
const amount = parseVenezuelanAmount(rawAmount);
const result = convertAmount(amount, rate, direction);
```

Reglas de render:

- Envuelve todo en `<div className="calculator-content">...</div>`.
- Si `available.length === 0`: `<p className="calculator-empty">Sin tasas guardadas. Conéctate una vez para usar la calculadora offline.</p>`.
- Selector de tasa: botones `aria-pressed={option.key === item.key}`, `disabled={getCalculatorRate(rates, item.key) === null}`.
- Selector de dirección: botones con nombres exactos `"Divisa → Bs"` y `"Bs → Divisa"`, `aria-pressed`.
- Input: `aria-label={direction === "divisa-to-ves" ? "Monto en divisa" : "Monto en bolívares"}`, `inputMode="decimal"`, `placeholder="0,00"`, `value={rawAmount}`, `onChange`.
- Resultado: `aria-live="polite"`.
  - `amount === null` → `"—"`.
  - `result === null` → `"Tasa no disponible"`.
  - `divisa-to-ves` → `formatVes(result)`.
  - `ves-to-divisa` → `formatDivisa(result, option.currency)`.
- Contexto:
  - `const selected = rates?.[option.key] ?? null;`
  - Oficial: `formatOfficialMeta({ source: selected?.source ?? null, asOf: selected?.asOf ?? null, referenceIso })`.
  - Paralelo: `formatSourceLabel("criptoya") + " · " + formatRelativeAge(selected?.asOf ?? selected?.fetchedAt ?? null, nowMs)`, con `nowMs` calculado desde `referenceIso` y fallback a `Date.now()` si es inválido.
  - Línea: `1 {option.currency} = {formatRate(rate)} · {meta}`.
- Pasa `amountInputRef` al `<input>`.

- [ ] **Step 5: Implementar `CalculatorDrawer.tsx`**

Requisitos exactos:

```tsx
const [mounted, setMounted] = useState(open);
const [visible, setVisible] = useState(false);
const panelRef = useRef<HTMLDivElement>(null);
const closeButtonRef = useRef<HTMLButtonElement>(null);
const amountInputRef = useRef<HTMLInputElement>(null);
const previousFocusRef = useRef<HTMLElement | null>(null);
```

- Efecto `[open]`:

```tsx
useEffect(() => {
  if (open) {
    setMounted(true);
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }

  setVisible(false);
  const timer = window.setTimeout(() => setMounted(false), 320);
  return () => window.clearTimeout(timer);
}, [open]);
```

- `if (!mounted) return null;`
- Efecto `[mounted]` para scroll lock y foco:

```tsx
useEffect(() => {
  if (!mounted) return;
  previousFocusRef.current = document.activeElement as HTMLElement | null;
  const previousOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";

  return () => {
    document.body.style.overflow = previousOverflow;
    previousFocusRef.current?.focus?.();
  };
}, [mounted]);
```

- Efecto `[mounted, onClose]` para `Escape`.
- Efecto `[visible]` para enfocar: si `matchMedia("(min-width: 860px)").matches`, `amountInputRef.current?.focus()`; si no, `closeButtonRef.current?.focus()`.
- `handleTransitionEnd`: si `event.target !== panelRef.current` o `event.propertyName !== "transform"` o `open`, retorna; si no, `setMounted(false)`.
- `handlePanelKeyDown`: trap simple de `Tab` entre el primer y último focusable del panel.
- Markup:

```tsx
<div className={`calculator-layer${visible ? " is-open" : ""}`}>
  <div className="drawer-backdrop" onClick={onClose} aria-hidden="true" />
  <div
    ref={panelRef}
    className="calculator-panel"
    role="dialog"
    aria-modal="true"
    aria-labelledby="calculator-title"
    onTransitionEnd={handleTransitionEnd}
    onKeyDown={handlePanelKeyDown}
  >
    <header className="calculator-header">
      <h2 id="calculator-title" className="calculator-title">
        Calculadora rápida
      </h2>
      <button
        ref={closeButtonRef}
        type="button"
        className="drawer-close"
        onClick={onClose}
        aria-label="Cerrar calculadora"
      >
        ×
      </button>
    </header>
    <CalculatorContent
      rates={rates}
      referenceIso={referenceIso}
      amountInputRef={amountInputRef}
    />
  </div>
</div>
```

- [ ] **Step 6: Verificar**

Run: `pnpm --filter web exec vitest run test/CalculatorDrawer.test.tsx`
Expected: PASS.

Run: `pnpm --filter web typecheck`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add web/src/components/CalculatorContent.tsx \
        web/src/components/CalculatorDrawer.tsx \
        web/test/CalculatorDrawer.test.tsx web/test/setup.ts
git commit -m "feat(web): add offline calculator drawer"
```

---

### Task 12: Integración en Header/App y estilos del drawer

**Files:**
- Modify: `web/src/components/Header.tsx`
- Modify: `web/src/App.tsx`
- Modify: `web/src/index.css`
- Test: `web/test/App.test.tsx`

**Interfaces:**
- `HeaderProps` añade `onOpenCalculator: () => void`.
- `App` mantiene `calculatorOpen` y monta `<CalculatorDrawer>` fuera del contenedor `inert`.
- Consumes: `CalculatorDrawer`.

- [ ] **Step 1: Añadir el test de integración que falla**

En `web/test/App.test.tsx`:

```tsx
it("abre la calculadora desde el header y usa las tasas cargadas", async () => {
  vi.spyOn(api, "fetchRates").mockResolvedValue(mockResponse);
  render(<App />);

  await waitFor(() => {
    expect(screen.getByText(/En vivo/i)).toBeInTheDocument();
  });

  fireEvent.click(
    screen.getByRole("button", { name: /Abrir calculadora rápida/i }),
  );

  expect(await screen.findByRole("dialog")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/Monto en divisa/i), {
    target: { value: "3,5" },
  });
  expect(screen.getByText("3.242,26 Bs")).toBeInTheDocument();
});
```

- [ ] **Step 2: Ejecutar para verlo fallar**

Run: `pnpm --filter web exec vitest run test/App.test.tsx`
Expected: FAIL; no existe el botón "Abrir calculadora rápida".

- [ ] **Step 3: Implementar el botón en `Header.tsx`**

- Añade `onOpenCalculator` a `HeaderProps` y a la desestructuración.
- Envuelve los botones en `<div className="header-actions">`.
- Antes de "Refrescar", añade:

```tsx
<button
  type="button"
  className="icon-pill"
  onClick={onOpenCalculator}
  aria-label="Abrir calculadora rápida"
  title="Calculadora rápida"
>
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="4" y="2.5" width="16" height="19" rx="2.5" />
    <path d="M7.5 6.5h9M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h.01M16 19h.01" />
  </svg>
</button>
```

- [ ] **Step 4: Integrar en `App.tsx`**

- `const [calculatorOpen, setCalculatorOpen] = useState(false);`
- `const appRef = useRef<HTMLDivElement>(null);`
- Efecto:

```tsx
useEffect(() => {
  const node = appRef.current;
  if (!node) return;
  if (calculatorOpen) node.setAttribute("inert", "");
  else node.removeAttribute("inert");
  return () => node.removeAttribute("inert");
}, [calculatorOpen]);
```

- Pasa `onOpenCalculator={() => setCalculatorOpen(true)}` al `Header`.
- Envuelve el retorno en un fragmento `<>...</>`.
- Añade `ref={appRef}` al `<div className="app-container...">`.
- Después del `</div>` del contenedor, monta:

```tsx
<CalculatorDrawer
  open={calculatorOpen}
  rates={ratesQuery.rates}
  referenceIso={ratesQuery.generatedAt ?? ratesQuery.savedAt}
  onClose={() => setCalculatorOpen(false)}
/>
```

- Importa `useEffect` y `useRef` desde React.

- [ ] **Step 5: Añadir estilos en `index.css`**

Incluye, como mínimo:

```css
.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.icon-pill {
  width: 44px;
  height: 44px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background-color: var(--surface-subtle);
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.icon-pill:hover {
  color: var(--text-main);
  background-color: var(--surface-elevated);
  border-color: var(--border-hover);
}

.calculator-layer {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  justify-content: flex-end;
  pointer-events: none;
}

.calculator-layer.is-open {
  pointer-events: auto;
}

.drawer-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  opacity: 0;
  transition: opacity 200ms ease;
}

.calculator-layer.is-open .drawer-backdrop {
  opacity: 1;
}

.calculator-panel {
  position: relative;
  width: min(420px, 100%);
  height: 100%;
  overflow-y: auto;
  padding: 20px;
  background: var(--card-bg);
  border-left: 1px solid var(--border);
  transform: translateX(100%);
  transition: transform 240ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.calculator-layer.is-open .calculator-panel {
  transform: translateX(0);
}

.calculator-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}

.calculator-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.drawer-close {
  width: 40px;
  height: 40px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface-subtle);
  color: var(--text-muted);
  font-size: 22px;
  line-height: 1;
}

.calculator-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.calculator-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.calculator-result {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px;
  border-radius: 12px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
}

.calculator-result-value {
  font-size: 28px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.calculator-result-context,
.calculator-empty {
  font-size: 12px;
  color: var(--text-muted);
}

@media (max-width: 859px) {
  .calculator-layer {
    align-items: flex-end;
    justify-content: center;
  }

  .calculator-panel {
    width: 100%;
    height: auto;
    max-height: 85dvh;
    border-left: none;
    border-top: 1px solid var(--border);
    border-radius: 16px 16px 0 0;
    padding-bottom: max(20px, env(safe-area-inset-bottom));
    transform: translateY(100%);
  }

  .calculator-layer.is-open .calculator-panel {
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .drawer-backdrop,
  .calculator-panel {
    transition-duration: 0.01ms;
  }
}
```

Ajusta los nombres de clases internos (`calculator-content`, `calculator-field`, etc.) a los que uses en `CalculatorContent.tsx`.

- [ ] **Step 6: Verificar**

Run: `pnpm --filter web exec vitest run test/App.test.tsx test/CalculatorDrawer.test.tsx`
Expected: PASS.

Run: `pnpm --filter web typecheck`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add web/src/components/Header.tsx web/src/App.tsx web/src/index.css \
        web/test/App.test.tsx
git commit -m "feat(web): wire calculator trigger and drawer"
```

---

### Task 13: Limpieza, PWA y verificación final

**Files:**
- Delete: `web/public/sw.js`
- Delete: `probando.ts`
- Modify: `web/test/App.test.tsx:34`

- [ ] **Step 1: Corregir el test base rojo**

En `web/test/App.test.tsx` sustituye:

```tsx
expect(screen.getByText(/CONVIENE PAGAR BOLÍVARES/i)).toBeInTheDocument();
```

por:

```tsx
expect(screen.getByText(/CONVIENE PAGAR/i)).toBeInTheDocument();
expect(screen.getByText("BOLÍVARES")).toBeInTheDocument();
```

- [ ] **Step 2: Eliminar el Service Worker stub y el prototipo**

```bash
git rm web/public/sw.js
rm -f probando.ts
```

- [ ] **Step 3: Verificar que el Worker sigue independiente**

Run:

```bash
grep -R "web/src\|from \"\.\./\.\./\.\./web\|window\.\|document\." worker/src || true
```

Expected: sin salida. Si aparece algo, el Worker dejó de ser independiente; corrígelo antes de continuar.

- [ ] **Step 4: Ejecutar toda la verificación**

Run: `pnpm --filter rate-comparator-worker test`
Expected: PASS (7 archivos, ≥59 tests).

Run: `pnpm --filter rate-comparator-worker typecheck`
Expected: PASS.

Run: `pnpm --filter web test`
Expected: PASS (todos los archivos, incluido `App.test.tsx`).

Run: `pnpm --filter web typecheck`
Expected: PASS.

Run: `pnpm --filter web build`
Expected: PASS; `web/dist/sw.js` generado por `vite-plugin-pwa`.

- [ ] **Step 5: Comprobar la PWA**

Run:

```bash
test -f web/dist/sw.js && echo "sw ok"
grep -R "Calculator" web/dist/assets | head -1
```

Expected: `sw ok` y al menos una coincidencia en el bundle; el drawer no queda en un chunk separado ni fuera del precache.

- [ ] **Step 6: Commit final**

```bash
git add -A
git commit -m "chore: clean up legacy sw and fix base test"
```

---

## Verificación de aceptación

- [ ] `GET /api/rates` devuelve `source: "bcv"` y `asOf` con la fecha valor cuando el scrape funciona.
- [ ] Si BCV falla, DolarApi cubre las monedas faltantes y el contrato no cambia.
- [ ] Si ambas fuentes oficiales fallan, se conserva el último valor bueno y no se escribe KV por esa falla.
- [ ] La tarjeta oficial no muestra "hace X"; el paralelo sí.
- [ ] Una fecha valor futura se muestra como "ya publicada".
- [ ] La calculadora funciona offline con `localStorage`, abre/cierra con animación y no deja nodos tras cerrar.
- [ ] `worker` y `web` pasan tests, typecheck y build; la PWA genera su service worker.
- [ ] `worker/src/**` no importa ni usa nada de `web/**` ni APIs del DOM.

## Gate fallida: variante sin scrape directo

Si Task 1 devuelve `blocked` o `http-only` y el humano no aprueba un relay:

- **No ejecutes** las partes de BCV de Tasks 3–6 que dependen del portal (`sources/bcv.ts`, `fetchOfficialBcv`, `services/official.ts` y la ventana de 15 min).
- Mantén DolarApi como única fuente oficial. El campo `asOf` sigue siendo `fechaActualizacion`, así que **sí ejecuta** Tasks 7–13 completas: la UI de fecha valor/vigencia y la calculadora no dependen del scrape.
- En Task 8, el prefijo de fuente será `DolarApi`; la lógica de `getOfficialVigencia` y `formatOfficialMeta` es idéntica.
- En Task 9, las pruebas deben usar `source: "dolarapi"` y esperar `DolarApi · vigente hoy · ...`.
- Documenta en `2026-12-08-bcv-probe-results.md` que el scrape directo quedó descartado y por qué.

## Deuda separada (no incluir en este plan)

- Unificar `parseDecimalInput` del comparador con `parseVenezuelanAmount` para aceptar "3.500" también en el formulario principal.
- Eliminar el estado muerto de `overrides` en `AmountInput`/`App`.
- Cron Trigger para refresco proactivo del BCV.
- Relay/VPS si el TLS de BCV resulta imposible desde Workers.

