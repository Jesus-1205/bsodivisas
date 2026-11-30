# Frontend SPA (`web/`) — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir la SPA *mobile-first* en `web/` para comparar al instante si conviene pagar en Bolívares (tasa BCV USD/EUR) o en Divisas (paralelo `ask` o precio alternativo), con respaldo offline en `localStorage`, estética mate oscura y PWA instalable, sin modificar `worker/`.

**Architecture:** Motor matemático puro y determinista en `web/src/lib/` separado del estado React; hidratación inmediata desde `localStorage` combinada con un único `GET /api/rates` al montar y refresco manual con `AbortController` (sin polling automático); Service Worker mínimo en `web/public/sw.js` solo para el shell estático, dejando `localStorage` como única fuente offline de tasas.

**Tech Stack:** React 19, Vite 8, TypeScript `strict`, CSS custom tokens (sin Tailwind ni librerías UI), Vitest + `jsdom` + Testing Library (`devDependencies`).

**Spec:** `docs/superpowers/specs/2026-11-29-frontend-web-design.md`

## Global Constraints

- **No tocar `worker/`:** el backend y el contrato de `GET /api/rates` y `GET /api/health` están cerrados.
- **TypeScript `strict`:** activar `"strict": true` en `web/tsconfig.app.json` y verificar con `tsc -b`.
- **Cero dependencias nuevas de runtime:** solo `react` y `react-dom` en `dependencies`. Vitest, `jsdom`, `@testing-library/react` y `@testing-library/jest-dom` van únicamente en `devDependencies`.
- **Tasa paralela por defecto:** usar `parallel.ask` (con soporte de sobrescritura manual por tasa).
- **Sin polling automático:** solo fetch inicial al montar + botón manual de refresco.
- **PWA sencilla sin plugins externos:** `manifest.webmanifest` + iconos SVG + `public/sw.js` que excluya `/api/*`.
- **Estética:** fondo negro mate (`#09090b`) con dot-grid sutil, bordes `1px`, `tabular-nums`, paleta monocromática con acento esmeralda (`#10b981`) para opción ganadora / estado `En vivo` y ámbar (`#f59e0b`) para `stale` / `offline` / tasa sobrescrita.

## Review Focus

- **Comas, puntos y separadores ambiguos (`"100,50"`, `"1.2.3"`, `"10,2.3"`, `"-5"`, `"0"`, `"9999999999999"`):** `parseDecimalInput` debe aceptar un único `.` o `,` y rechazar cadenas ambiguas, negativas o desbordadas para nunca producir `NaN`, `Infinity` o multiplicaciones silenciosas ×1000. (Verificado en Task 2).
- **Snapshot corrupto o parcial en `localStorage`:** JSON malformado, versión incompatible o tasas con strings/negativos deben sanearse o descartarse sin lanzar excepciones al arrancar la app. (Verificado en Task 3).
- **Respuesta parcial/degradada (`officialEur` `unavailable` mientras `officialUsd` y `parallel` están `fresh`):** seleccionar `EUR BCV` debe mostrar estado `unavailable` explícito en lugar de dividir por cero o usar `officialUsd` silenciosamente. (Verificado en Task 2 y Task 5).
- **Refrescos manuales rápidos / condición de carrera:** pulsar refrescar varias veces seguidas debe abortar el request previo e ignorar respuestas tardías para no sobrescribir estado más reciente. (Verificado en Task 4).
- **Bypass de `/api/*` en el Service Worker:** `sw.js` no debe interceptar ni cachear `/api/rates` ni `/api/health`, preservando `localStorage` y su marca real de antigüedad offline. (Verificado en Task 6).

---

### Task 1: Base de TypeScript estricto, Vitest (`jsdom`), configuración y tipos

**Files:**
- Modify: `web/package.json`
- Modify: `web/tsconfig.json`
- Modify: `web/tsconfig.app.json`
- Create: `web/tsconfig.vitest.json`
- Create: `web/vitest.config.ts`
- Create: `web/test/setup.ts`
- Create: `web/src/config.ts`
- Create: `web/src/types.ts`
- Test: `web/test/types.test.ts`

**Interfaces:**
- Produces in `web/src/config.ts`: `RATES_ENDPOINT`, `RATES_STORAGE_KEY`, `RATES_STORAGE_VERSION`, `MAX_RATE`, `MAX_INPUT_AMOUNT`, `TIE_THRESHOLD_USD`, `AUTHOR_NAME`, `AUTHOR_GITHUB_URL`.
- Produces in `web/src/types.ts`: `RateSource`, `RateStatus`, `RateQuote`, `RatesMap`, `RatesResponse`, `BaseCurrency`, `RateKey`, `RateOverrides`, `EffectiveRate`, `EffectiveRates`, `CompareInput`, `PaymentWinner`, `CompareResult`, `StoredRatesEntry`, `DataState`.

- [ ] **Step 1: Instalar devDependencies de test en `web/`**

Run: `pnpm --filter web add -D vitest@^5.1.2 jsdom @testing-library/react @testing-library/jest-dom`

- [ ] **Step 2: Configurar scripts, `strict: true` y Vitest**

Actualiza `web/package.json` para añadir `"test": "vitest run"`, `"test:watch": "vitest"`, `"typecheck": "tsc -b"`.
Añade `"strict": true` en `web/tsconfig.app.json`.
Crea `web/tsconfig.vitest.json` (con `"strict": true`, `"include": ["src", "test"]`, `"types": ["vite/client", "vitest/globals"]` o `@testing-library/jest-dom`) y refiérelo en `web/tsconfig.json`.
Crea `web/vitest.config.ts` con `environment: "jsdom"`, `include: ["test/**/*.test.{ts,tsx}"]`, `setupFiles: ["./test/setup.ts"]`.
Crea `web/test/setup.ts` importando `"@testing-library/jest-dom/vitest"`.

- [ ] **Step 3: Escribir el test que falla (`web/test/types.test.ts`)**

Verifica que las constantes de `web/src/config.ts` tengan los valores del contrato (`RATES_ENDPOINT === "/api/rates"`, `RATES_STORAGE_KEY === "rate-comparator:rates:v1"`, `TIE_THRESHOLD_USD === 0.005`, `MAX_RATE === 10_000_000`) y que `document` existe en `jsdom`.

- [ ] **Step 4: Ejecutar y verificar que falla**

Run: `pnpm --filter web test`
Expected: FAIL con "Failed to resolve import ../src/config".

- [ ] **Step 5: Implementar `web/src/config.ts` y `web/src/types.ts`**

`web/src/config.ts`:
- `RATES_ENDPOINT = "/api/rates"`
- `RATES_STORAGE_KEY = "rate-comparator:rates:v1"`
- `RATES_STORAGE_VERSION = 1 as const`
- `MAX_RATE = 10_000_000`
- `MAX_INPUT_AMOUNT = 1_000_000_000`
- `TIE_THRESHOLD_USD = 0.005`
- `AUTHOR_NAME = "Jesús Blanco"`
- `AUTHOR_GITHUB_URL = "https://github.com/jesusenriqueblanco/rate-comparator"`

`web/src/types.ts`:

```ts
export type RateSource = "dolarapi" | "criptoya";
export type RateStatus = "fresh" | "stale" | "unavailable";

export interface RateQuote {
  ask: number | null;
  bid: number | null;
  mid: number | null;
  asOf: string | null;
  fetchedAt: string | null;
  source: RateSource | null;
  status: RateStatus;
}

export interface RatesMap {
  officialUsd: RateQuote;
  officialEur: RateQuote;
  parallel: RateQuote;
}

export interface RatesResponse {
  generatedAt: string;
  base: "VES";
  rates: RatesMap;
  meta: { cached: boolean; degraded: boolean };
}

export type BaseCurrency = "USD_BCV" | "EUR_BCV" | "VES";
export type RateKey = "officialUsd" | "officialEur" | "parallel";
export type RateOverrides = Partial<Record<RateKey, number | null>>;

export interface EffectiveRate {
  value: number | null;
  isOverride: boolean;
  status: RateStatus;
}

export type EffectiveRates = Record<RateKey, EffectiveRate>;

export interface CompareInput {
  base: BaseCurrency;
  amount: number | null;
  altDivisaUsd?: number | null;
}

export type PaymentWinner = "bolivares" | "divisas" | "empate";

export type CompareResult =
  | { status: "empty" }
  | { status: "unavailable"; missingRate: "officialUsd" | "officialEur" | "parallel" }
  | {
      status: "ready";
      winner: PaymentWinner;
      vesToPay: number;
      parallelCostUsd: number;
      divisaCostUsd: number;
      savingsUsd: number;
      savingsPercent: number;
      officialRateUsed: number | null;
      parallelRateUsed: number;
      usedDefaultDivisaAssumption: boolean;
    };

export interface StoredRatesEntry {
  version: 1;
  savedAt: string;
  response: RatesResponse;
}

export type DataState = "loading" | "live" | "cached" | "degraded" | "offline" | "error";
```

- [ ] **Step 6: Ejecutar tests y typecheck**

Run: `pnpm --filter web test && pnpm --filter web typecheck`
Expected: PASS y `tsc -b` sin errores.

- [ ] **Step 7: Commit**

```bash
git add web/package.json web/tsconfig.json web/tsconfig.app.json web/tsconfig.vitest.json web/vitest.config.ts web/test/setup.ts web/test/types.test.ts web/src/config.ts web/src/types.ts pnpm-lock.yaml
git commit -m "chore(web): configure strict typescript, vitest jsdom, and rate types"
```

---

### Task 2: Parseo decimal, motor matemático puro y formateadores

**Files:**
- Create: `web/src/lib/parse.ts`
- Create: `web/src/lib/compare.ts`
- Create: `web/src/lib/format.ts`
- Test: `web/test/parse.test.ts`
- Test: `web/test/compare.test.ts`
- Test: `web/test/format.test.ts`

**Interfaces:**
- Consumes: `MAX_RATE`, `MAX_INPUT_AMOUNT`, `TIE_THRESHOLD_USD` de `config.ts`; `BaseCurrency`, `CompareInput`, `CompareResult`, `EffectiveRates`, `RateOverrides`, `RatesMap` de `types.ts`.
- Produces in `web/src/lib/parse.ts`: `isValidPositiveRate(value: unknown): value is number`, `parseDecimalInput(raw: string, max?: number): number | null`.
- Produces in `web/src/lib/compare.ts`: `resolveEffectiveRates(rates: RatesMap | null, overrides?: RateOverrides): EffectiveRates`, `comparePayment(input: CompareInput, effectiveRates: EffectiveRates): CompareResult`.
- Produces in `web/src/lib/format.ts`: `formatUsd(value: number): string`, `formatVes(value: number): string`, `formatRate(value: number): string`, `formatPercent(value: number): string`, `formatRelativeAge(isoDate: string | null, nowMs?: number): string`.

- [ ] **Step 1: Escribir tests que fallan (`parse.test.ts`, `compare.test.ts`, `format.test.ts`)**

En `web/test/parse.test.ts`:
- Acepta `"100"`, `" 24,50 "`, `"24.5"`, `",5"`, `".75"`, `"0"`.
- Rechaza (devuelve `null`): `""`, `"   "`, `"-10"`, `"abc"`, `"12abc"`, `"1.2.3"`, `"1,2,3"`, `"10,2.3"`, `"Infinity"`, `"NaN"`, `"9999999999999"` (mayor a `MAX_INPUT_AMOUNT`).
- `isValidPositiveRate`: acepta `926.3592` y `10_000_000`; rechaza `0`, `-1`, `NaN`, `Infinity`, `"926"`, `10_000_001`.

En `web/test/compare.test.ts` (cubriendo los 4 casos de la spec + EUR + VES + overrides + empate):
- **Caso 1 (`USD_BCV`, `amount = 100`, `officialUsd = 926.3592`, `parallel.ask = 1084`):** `winner: "bolivares"`, `vesToPay` cercano a `92635.92`, `parallelCostUsd` cercano a `85.45749`, `divisaCostUsd: 100`, `savingsUsd` cercano a `14.5425`, `savingsPercent` cercano a `14.5425`.
- **Caso 1 paramétrico con `parallel = 1086.1505`:** `parallelCostUsd` cercano a `85.2883`, `savingsUsd` cercano a `14.7117`, `savingsPercent` cercano a `14.7117`.
- **Caso 2 (`USD_BCV`, `amount = 24`, `altDivisaUsd = 20`, `parallel.ask = 1084`):** `winner: "divisas"`, `vesToPay` cercano a `22232.6208`, `parallelCostUsd` cercano a `20.5098`, `savingsUsd` cercano a `0.5098`, `savingsPercent` cercano a `2.4856`.
- **Caso 3 (`USD_BCV`, `amount = 45`, `altDivisaUsd = 40`, `parallel.ask = 1084`):** `winner: "bolivares"`, `vesToPay` cercano a `41686.164`, `parallelCostUsd` cercano a `38.4559`, `savingsUsd` cercano a `1.5441`, `savingsPercent` cercano a `3.8603`.
- **Caso `EUR_BCV`:** `amount = 100`, `officialEur = 1016.86449384`, `parallel = 1084` -> `vesToPay` cercano a `101686.449`, `parallelCostUsd` cercano a `93.8067`, `winner: "bolivares"`; con `altDivisaUsd = 90` -> `winner: "divisas"`.
- **Caso `VES`:** `amount = 50000`, `officialUsd = 926.3592`, `parallel = 1084` sin `altDivisaUsd` -> compara `50000/1084` vs `50000/926.3592` (`winner: "bolivares"`, `usedDefaultDivisaAssumption: true`); con `altDivisaUsd = 45` -> compara `46.1255` vs `45` (`winner: "divisas"`).
- **Empate:** cuando `Math.abs(divisaCostUsd - parallelCostUsd) < 0.005`, `winner: "empate"`, `savingsUsd: 0`, `savingsPercent: 0`.
- **Caso 4 (entradas borde & degradación parcial):** `amount = null` o `amount <= 0` o `NaN` -> `{ status: "empty" }`; `officialEur.status === "unavailable"` en modo `EUR_BCV` -> `{ status: "unavailable", missingRate: "officialEur" }` (sin fallback a USD ni división por cero); `altDivisaUsd <= 0` se ignora o vuelve a default/inválido? Define explícitamente: si `altDivisaUsd !== null && altDivisaUsd <= 0` se trata como `null` (sin oferta alternativa válida) o `comparePayment` recibe `altDivisaUsd: number | null` ya validado `> 0`.
- **Overrides manuales:** `resolveEffectiveRates` prioriza el override positivo válido sobre la tasa API y marca `isOverride: true`, incluso si la API estaba `unavailable`.

En `web/test/format.test.ts`:
- `formatUsd(85.457)` -> `"$85,46"`, `formatVes(92635.92)` -> `"92.635,92 Bs"`, `formatPercent(14.54)` -> `"14,5 %"`, `formatRate(926.3592)` -> `"926,36 Bs"`, `formatRelativeAge` para segundos (`"hace unos segundos"`), minutos (`"hace 5 min"`), horas (`"hace 3 h"`), días (`"hace 2 d"`) y `null` (`"sin fecha"`).

- [ ] **Step 2: Ejecutar y verificar que fallan**

Run: `pnpm --filter web test`
Expected: FAIL por módulos faltantes.

- [ ] **Step 3: Implementar `parse.ts`, `compare.ts` y `format.ts`**

Reglas exactas:
- `parseDecimalInput(raw, max = MAX_INPUT_AMOUNT)`: limpia espacios, acepta solo `/^\d*(?:[.,]\d*)?$/` con al menos un dígito (`/^\d+(?:[.,]\d*)?$|^\d*[.,]\d+$/`), reemplaza `,` por `.`, convierte con `Number()`, exige `Number.isFinite(n)` y `n <= max`. Devuelve `null` en cualquier otro caso.
- `resolveEffectiveRates`: para cada clave (`officialUsd`, `officialEur`, `parallel`), si `overrides?.[key]` es `isValidPositiveRate`, usa `{ value: override, isOverride: true, status: "fresh" }`; si no, toma `rates?.[key].ask` si es válido con su `status`, o `{ value: null, isOverride: false, status: "unavailable" }`.
- `comparePayment`:
  - Si `input.amount === null || !Number.isFinite(input.amount) || input.amount <= 0`, devuelve `{ status: "empty" }`.
  - Si `!effectiveRates.parallel.value`, devuelve `{ status: "unavailable", missingRate: "parallel" }`.
  - En `USD_BCV`: exige `effectiveRates.officialUsd.value`.
  - En `EUR_BCV`: exige `effectiveRates.officialEur.value`.
  - En `VES` sin `altDivisaUsd` positivo: exige `effectiveRates.officialUsd.value` para calcular el equivalente BCV; con `altDivisaUsd > 0`, no requiere `officialUsd`.
  - Aplica `TIE_THRESHOLD_USD` (`0.005`) y garantiza que ningún campo retornado sea `NaN` o `!Number.isFinite`.
- `format.ts`: usa `Intl.NumberFormat("es-VE", ...)` para consistencia de separadores decimales/miles (coma decimal, punto de miles).

- [ ] **Step 4: Ejecutar tests y verificar que pasan**

Run: `pnpm --filter web test`
Expected: PASS en `parse.test.ts`, `compare.test.ts`, `format.test.ts`.

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/parse.ts web/src/lib/compare.ts web/src/lib/format.ts web/test/parse.test.ts web/test/compare.test.ts web/test/format.test.ts
git commit -m "feat(web): add strict decimal parser, payment comparison engine, and formatters"
```

---

### Task 3: Cliente `/api/rates`, validación de contrato y persistencia offline en `localStorage`

**Files:**
- Create: `web/src/lib/storage.ts`
- Create: `web/src/lib/api.ts`
- Test: `web/test/storage.test.ts`
- Test: `web/test/api.test.ts`

**Interfaces:**
- Consumes: `RATES_ENDPOINT`, `RATES_STORAGE_KEY`, `RATES_STORAGE_VERSION` de `config.ts`; `isValidPositiveRate` de `parse.ts`; `RateQuote`, `RateSource`, `RateStatus`, `RatesResponse`, `StoredRatesEntry` de `types.ts`.
- Produces in `web/src/lib/storage.ts`: `sanitizeRatesResponse(raw: unknown): RatesResponse | null`, `loadStoredRates(storage?: Storage): StoredRatesEntry | null`, `saveStoredRates(response: RatesResponse, nowIso: string, storage?: Storage): StoredRatesEntry | null`.
- Produces in `web/src/lib/api.ts`: `fetchRates(options?: { fetchFn?: typeof fetch; signal?: AbortSignal }): Promise<RatesResponse | null>`.

- [ ] **Step 1: Escribir tests que fallan (`storage.test.ts`, `api.test.ts`)**

En `web/test/storage.test.ts`:
- Hace roundtrip completo de `RatesResponse` válido en `localStorage`.
- Devuelve `null` ante JSON corrupto, versión distinta (`version: 2`), `base !== "VES"`, o si las tres tasas quedan `unavailable`.
- Sanea tasas parcialmente corruptas (`officialEur.ask: "bad"` pasa a `{ ...unavailable }` conservando `officialUsd` y `parallel`, recalculando `meta.degraded = true` o conservando un quote válido).
- No lanza si `storage.getItem` o `storage.setItem` arrojan `SecurityError` / `QuotaExceededError`.

En `web/test/api.test.ts`:
- Devuelve `RatesResponse` saneado en HTTP `200` y reenvía `signal` y `Accept: application/json`.
- Devuelve `null` en `503` (`RATES_UNAVAILABLE`), `500`, JSON inválido, payload con contrato roto o rechazo de red / `AbortError`.

- [ ] **Step 2: Ejecutar y verificar que fallan**

Run: `pnpm --filter web test -- storage api`
Expected: FAIL por módulos faltantes.

- [ ] **Step 3: Implementar `web/src/lib/storage.ts` y `web/src/lib/api.ts`**

- `sanitizeRatesResponse`: verifica objeto plano, `base === "VES"`, `typeof generatedAt === "string"`, sanea `officialUsd`, `officialEur`, `parallel` (`ask` validado con `isValidPositiveRate`, `bid`/`mid` saneados o `null`, `status` validado en `["fresh", "stale", "unavailable"]`, si `ask === null` fuerza `status: "unavailable"`). Si las tres quedan `unavailable`, retorna `null`.
- `loadStoredRates`: lee `RATES_STORAGE_KEY`, parsea JSON, valida `version === RATES_STORAGE_VERSION`, `typeof savedAt === "string"` y `sanitizeRatesResponse(raw.response)`. Captura errores y retorna `null`.
- `saveStoredRates`: guarda `{ version: 1, savedAt: nowIso, response }` y captura errores devolviendo `null` si falla.
- `fetchRates`: llama `fetchFn(RATES_ENDPOINT, { signal, headers: { accept: "application/json" } })`, verifica `response.ok`, parsea JSON y pasa por `sanitizeRatesResponse`. Captura cualquier error y devuelve `null`.

- [ ] **Step 4: Ejecutar tests y verificar que pasan**

Run: `pnpm --filter web test -- storage api`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/storage.ts web/src/lib/api.ts web/test/storage.test.ts web/test/api.test.ts
git commit -m "feat(web): add validated /api/rates client and localStorage offline persistence"
```

---

### Task 4: Hooks de estado (`useRates` y `useInstallPrompt`)

**Files:**
- Create: `web/src/hooks/useRates.ts`
- Create: `web/src/hooks/useInstallPrompt.ts`
- Test: `web/test/useRates.test.ts`
- Test: `web/test/useInstallPrompt.test.ts`

**Interfaces:**
- Consumes: `fetchRates` de `api.ts`; `loadStoredRates`, `saveStoredRates` de `storage.ts`; `DataState`, `RatesResponse` de `types.ts`.
- Produces in `web/src/hooks/useRates.ts`: `UseRatesDeps`, `UseRatesResult` (`rates`, `meta`, `dataState`, `savedAt`, `generatedAt`, `isRefreshing`, `refresh`), `useRates(deps?: UseRatesDeps): UseRatesResult`.
- Produces in `web/src/hooks/useInstallPrompt.ts`: `BeforeInstallPromptEvent`, `InstallPlatformHint` (`"native" | "ios" | "manual" | "installed"`), `UseInstallPromptResult` (`platformHint`, `isInstalled`, `promptInstall`), `useInstallPrompt(): UseInstallPromptResult`.

- [ ] **Step 1: Escribir tests que fallan (`useRates.test.ts`, `useInstallPrompt.test.ts`)**

En `web/test/useRates.test.ts`:
- Al montar con `localStorage` previo y red exitosa: hidrata al instante desde `localStorage`, luego actualiza a `"live"` (o `"cached"` / `"degraded"` según `meta`) y persiste en `localStorage`.
- Al montar sin red (`fetchRates` devuelve `null`) pero con `localStorage` previo: conserva las tasas guardadas y queda en `dataState: "offline"` con `savedAt` del snapshot.
- Al montar sin `localStorage` y sin red: termina en `dataState: "error"` y `rates: null`.
- Refrescos manuales rápidos (`refresh()` llamado dos veces seguidas antes de que resuelva el primero): aborta la señal del primer request y el estado final corresponde únicamente al segundo request (sin condición de carrera).
- No registra ningún `setInterval` (solo 1 fetch al montar + fetches explícitos al llamar `refresh()`).

En `web/test/useInstallPrompt.test.ts`:
- Captura evento `beforeinstallprompt`, expone `platformHint === "native"` y ejecuta `prompt()` al invocar `promptInstall()`.
- Detecta iOS Safari (por `userAgent` sin `standalone`) -> `"ios"`; navegador desktop/Android sin evento -> `"manual"`; `matchMedia("(display-mode: standalone)")` -> `"installed"`.

- [ ] **Step 2: Ejecutar y verificar que fallan**

Run: `pnpm --filter web test -- useRates useInstallPrompt`
Expected: FAIL por módulos faltantes.

- [ ] **Step 3: Implementar `useRates.ts` y `useInstallPrompt.ts`**

- `useRates`: usa `useRef` para `requestIdRef` y `abortRef` (`AbortController`). En `useEffect` de montaje ejecuta `refresh()`, y en el cleanup aborta el `AbortController` activo. Clasifica `dataState`: `!meta.degraded && !meta.cached -> "live"`, `!meta.degraded && meta.cached -> "cached"`, `meta.degraded -> "degraded"`.
- `useInstallPrompt`: escucha `beforeinstallprompt` y `appinstalled`, limpia listeners en unmount.

- [ ] **Step 4: Ejecutar tests y verificar que pasan**

Run: `pnpm --filter web test -- useRates useInstallPrompt`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/hooks/useRates.ts web/src/hooks/useInstallPrompt.ts web/test/useRates.test.ts web/test/useInstallPrompt.test.ts
git commit -m "feat(web): add useRates with abort race-guard and useInstallPrompt hook"
```

---

### Task 5: Estética mate oscura (`index.css`), componentes y `App.tsx`

**Files:**
- Delete: `web/src/App.css`, `web/src/assets/hero.png`, `web/src/assets/react.svg`, `web/src/assets/vite.svg`
- Modify: `web/src/index.css`
- Create: `web/src/components/Header.tsx`
- Create: `web/src/components/AmountInput.tsx`
- Create: `web/src/components/VerdictCard.tsx`
- Create: `web/src/components/RatesTransparency.tsx`
- Create: `web/src/components/Footer.tsx`
- Modify: `web/src/App.tsx`
- Test: `web/test/App.test.tsx`

**Interfaces:**
- Consumes: `useRates`, `useInstallPrompt`; `parseDecimalInput` de `parse.ts`; `resolveEffectiveRates`, `comparePayment` de `compare.ts`; `formatUsd`, `formatVes`, `formatRate`, `formatPercent`, `formatRelativeAge` de `format.ts`; `AUTHOR_NAME`, `AUTHOR_GITHUB_URL` de `config.ts`.
- Produces: UI SPA completa en `App` (`export function App()` y `export default App`).

- [ ] **Step 1: Escribir tests de integración de `App.tsx` que fallan (`web/test/App.test.tsx`)**

Casos obligatorios en `App.test.tsx`:
- Renderiza header con pill `"En vivo"` cuando la API responde `cached: false, degraded: false`, y botón manual de refresco que dispara un nuevo fetch al pulsarlo.
- **Caso 1 en UI:** escribir `"100"` en `USD BCV` muestra veredicto `"Paga en Bolívares"`, `"92.635,92 Bs"`, `"$85,46"` y ahorro `"$14,54"` (`"14,5 %"`).
- **Caso 2 con coma decimal:** escribir `"24"` en monto principal y `"20,00"` en oferta alternativa en divisa muestra `"Paga en Divisas"`, `"$20,00"` y ahorro `"$0,51"`.
- **Cambio de base a `EUR BCV` con EUR `unavailable`:** muestra aviso explícito de tasa EUR no disponible sin `NaN` ni `Infinity`, mientras que ingresar una tasa manual de EUR en el panel de ajuste desbloquea el cálculo inmediatamente.
- **Modo offline desde `localStorage`:** cuando `fetch` rechaza pero `localStorage` tiene snapshot previo, muestra pill `"Offline · Guardado"` y permite calcular con las tasas guardadas.
- **Transparencia:** el `<details>` muestra la fórmula aplicada y las tres tasas (`officialUsd`, `officialEur`, `parallel` con `ask`/`bid`/`mid` y fuente).
- **Footer:** incluye botón de instalación PWA (o guía de 2 pasos), firma `"Hecho por Jesús Blanco"` y enlace a GitHub.

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `pnpm --filter web test -- App`
Expected: FAIL (App actual sigue siendo la plantilla de Vite).

- [ ] **Step 3: Implementar estilos mate oscuros, componentes y `App.tsx`**

- `web/src/index.css`:
  - Fondo `#09090b` con grilla de puntos (`radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px)` cada `24px`), tarjetas `#111113`, borde `1px solid rgba(255, 255, 255, 0.08)`, texto `#fafafa` / `#a1a1aa` / `#71717a`.
  - Tipografía sans limpia, acento serif cursivo sobrio (`Georgia, "Times New Roman", serif; font-style: italic`) en el subtítulo/marca, `font-variant-numeric: tabular-nums` en montos y tasas.
  - Variables `--emerald: #10b981` (ganador / en vivo) y `--amber: #f59e0b` (`stale` / `offline` / tasa manual).
  - Contenedor móvil centrado (`max-width: 480px`), botones táctiles `>= 44px`, foco accesible `:focus-visible`.
- Componentes:
  - `Header.tsx`: título, pill de estado con punto esmeralda/ámbar/neutro y botón refrescar (`aria-label="Actualizar tasas"`).
  - `AmountInput.tsx`: selector de base (`USD BCV`, `EUR BCV`, `Bs`), input grande (`inputMode="decimal"`, botón limpiar `×`), input opcional de oferta alternativa en divisa (`inputMode="decimal"`), y bloque discreto desplegable `"Ajustar tasas manualmente"` con inputs para `officialUsd`, `officialEur`, `parallel` y botón `"Restablecer"`.
  - `VerdictCard.tsx`: estados `empty`, `unavailable` y `ready` (resaltando ganador con borde/acento esmeralda, monto exacto a entregar, equivalente USD y ahorro en USD + `%`).
  - `RatesTransparency.tsx`: filas/tarjetas de `USD BCV`, `EUR BCV` y `Paralelo P2P` (`ask`, `bid`, `mid`, `source`, `status` y antigüedad relativa) + `<details>` colapsable con la fórmula exacta y los valores usados.
  - `Footer.tsx`: botón `"Instalar app"` si `platformHint === "native"`, o `<details>`/`guía de 2 pasos` discreta si es `"ios"` o `"manual"` (oculto si `"installed"`), más `"Hecho por Jesús Blanco"` y link a GitHub.

- [ ] **Step 4: Ejecutar tests, lint y typecheck**

Run: `pnpm --filter web test && pnpm --filter web lint && pnpm --filter web typecheck`
Expected: PASS en todas las suites, sin warnings/errores de ESLint ni TypeScript.

- [ ] **Step 5: Commit**

```bash
git add -A web/
git commit -m "feat(web): build matte dark mobile-first comparator UI"
```

---

### Task 6: PWA sencilla (`manifest.webmanifest`, `sw.js`, iconos) y verificación integral

**Files:**
- Modify: `web/index.html`
- Create: `web/public/manifest.webmanifest`
- Create: `web/public/icon.svg`
- Modify: `web/public/favicon.svg`
- Create: `web/public/sw.js`
- Modify: `web/src/main.tsx`
- Test: `web/test/sw.test.ts`

**Interfaces:**
- Consumes: `App` en `web/src/main.tsx`.
- Produces: registro de `/sw.js` en producción y reglas de ruteo SW verificables en test.

- [ ] **Step 1: Escribir el test que falla (`web/test/sw.test.ts`)**

Carga y evalúa el helper o lógica de `web/public/sw.js` (o verifica el archivo exportando/evaluando la función `shouldHandleCacheRequest` en contexto de test sin registrar globales rotos):
- Para `GET` mismo origen `/`, `/index.html`, `/assets/index.js` -> `true` (manejado por SW).
- Para `/api/rates`, `/api/health`, métodos distintos de `GET` o orígenes externos -> `false` (el SW no intercepta ni cachea la API).

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `pnpm --filter web test -- sw`
Expected: FAIL porque `web/public/sw.js` no existe.

- [ ] **Step 3: Crear `manifest.webmanifest`, `icon.svg`, `favicon.svg`, `sw.js`, actualizar `index.html` y `main.tsx`**

- `web/public/icon.svg` y `web/public/favicon.svg`: icono vectorial minimalista sobre `#09090b` con detalle esmeralda `#10b981`.
- `web/public/manifest.webmanifest`: `name: "Rate Comparator"`, `short_name: "RateComp"`, `start_url: "/"`, `display: "standalone"`, `background_color: "#09090b"`, `theme_color: "#09090b"`, `icons` apuntando a `/icon.svg` (`any`, `maskable`).
- `web/public/sw.js`:
  - `CACHE_NAME = "rate-comparator-shell-v1"`
  - `install`: pre-cachea `["/", "/index.html", "/manifest.webmanifest", "/icon.svg", "/favicon.svg"]` y llama `skipWaiting()`.
  - `activate`: limpia caches antiguos y llama `clients.claim()`.
  - `fetch`: ignora cualquier request que no sea `GET`, de distinto origen, o cuya ruta empiece por `/api/` (`url.pathname.startsWith("/api/")`). Para navegación/assets estáticos aplica *network-first* con fallback a caché (para que actualizaciones desplegadas lleguen de inmediato con señal y cargue offline sin señal).
- `web/index.html`: `<html lang="es">`, `<meta name="theme-color" content="#09090b">`, `<link rel="manifest" href="/manifest.webmanifest">`, `<link rel="icon" type="image/svg+xml" href="/favicon.svg">`, `<link rel="apple-touch-icon" href="/icon.svg">`, `<title>Rate Comparator — Bolívares o Divisas</title>`.
- `web/src/main.tsx`: registra `navigator.serviceWorker.register("/sw.js")` bajo `if (import.meta.env.PROD && "serviceWorker" in navigator)` capturando fallos en silencio.

- [ ] **Step 4: Verificación integral (`web/` y `worker/` intacto)**

Run:
```bash
pnpm --filter web test
pnpm --filter web lint
pnpm --filter web typecheck
pnpm --filter web build
pnpm --filter rate-comparator-worker test
git status --short
```
Expected: todos los tests de `web/` y `worker/` pasan, `lint` y `typecheck` limpios, `web/dist/` compilado con `manifest.webmanifest` y `sw.js`, y cero cambios en `worker/`.

- [ ] **Step 5: Commit**

```bash
git add web/index.html web/public/manifest.webmanifest web/public/icon.svg web/public/favicon.svg web/public/sw.js web/src/main.tsx web/test/sw.test.ts
git commit -m "feat(web): add lightweight PWA manifest, icon, and shell service worker"
```
