# API independiente + web en Cloudflare Pages — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Separar el despliegue del Worker de tasas (API-only, reutilizable) y la web (PWA estática en `bsodivisas.pages.dev`), sin comprar dominio.

**Architecture:** El Worker deja de servir `web/dist` y expone solo `/api/*` con CORS. La web se compila con Vite y se publica en Cloudflare Pages; llama al Worker por URL absoluta configurable, con default hardcodeado y proxy `/api` en desarrollo.

**Tech Stack:** Cloudflare Workers + Hono + KV, Vite 8 + React 19 + TypeScript, `vite-plugin-pwa`, Cloudflare Pages, pnpm 12.

**Spec:** `docs/superpowers/specs/2026-12-08-api-pages-separation-design.md`

## Global Constraints

- No se compra dominio: web en `https://bsodivisas.pages.dev`, API en `https://bsodivisas.jb1602.workers.dev`.
- El Worker sigue en `worker/`; no importa nada de `web/` y no añade dependencias de runtime.
- El contrato no cambia: `GET /api/rates`, `GET /api/health`, mismo JSON, `Cache-Control: no-store`, KV `rates:snapshot:v1`.
- CORS `*` para `GET`; el preflight `OPTIONS` lo responde el middleware. La API es pública de solo lectura, sin auth.
- La web conserva su respaldo offline en `localStorage`.
- Pages compila con Node 24 (Vite 8 exige Node 20.19+ o 22.12+).
- Todos los tests, typechecks y builds deben pasar antes de cada commit.
- Commits en el estilo del repo (`feat(worker):`, `feat(web):`, `chore:`, `docs:`).

## Review Focus

1. `VITE_API_BASE_URL` ausente o vacío en un build de producción → la web debe usar el API por defecto, no una ruta relativa rota. Test en Task 4.
2. `VITE_API_BASE_URL` con barra final → no debe generar `//api/rates`. Test en Task 4.
3. Respuesta `503` cross-origin → debe incluir CORS para que el consumidor pueda leer `RATES_UNAVAILABLE`. Test en Task 1.
4. Recarga directa de una ruta profunda en Pages → debe devolver `index.html` (200), no 404. Verificación en Task 6.
5. API caída o bloqueada por CORS → la web debe caer a las tasas cacheadas y mostrar estado offline, no pantalla vacía. Test de regresión en Task 4.

---

### Task 1: CORS en el Worker

**Files:**
- Modify: `worker/src/index.ts`
- Test: `worker/test/api.test.ts`

**Interfaces:**
- Consumes: `createApp()` existente.
- Produces: respuestas de `/api/*` con `Access-Control-Allow-Origin: *`; preflight `OPTIONS` con `204`.

> CORS no habilita métodos de escritura: es lo que permite que el navegador lea una respuesta cross-origin. Sin `Access-Control-Allow-Origin`, el `GET` desde Pages falla aunque el Worker responda `200`. `allowMethods` solo se anuncia en el preflight, por eso se limita a `GET`.

- [ ] **Step 1: Escribir los tests de CORS**

Añade al final de `worker/test/api.test.ts`:

```ts
describe("CORS para consumidores externos", () => {
  it("agrega Access-Control-Allow-Origin a GET /api/health", async () => {
    const response = await createApp().request("/api/health", {
      headers: { Origin: "https://example.com" },
    });
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("responde el preflight OPTIONS de /api/rates", async () => {
    const response = await createApp().request("/api/rates", {
      method: "OPTIONS",
      headers: {
        Origin: "https://example.com",
        "Access-Control-Request-Method": "GET",
      },
    });
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-allow-methods")).toBe("GET");
  });

  it("mantiene CORS en la respuesta 503", async () => {
    const fetchFn = (async () => {
      throw new Error("down");
    }) as unknown as typeof fetch;
    const response = await createApp({ fetchFn, now: () => T0 }).request(
      "/api/rates",
      { headers: { Origin: "https://example.com" } },
      { RATES_KV: memoryKv() },
    );
    expect(response.status).toBe(503);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
  });
});
```

- [ ] **Step 2: Ejecutar los tests para verificar que fallan**

Run: `pnpm --filter rate-comparator-worker test`

Expected: FAIL. Los tests de CORS fallan porque `access-control-allow-origin` es `null` y `OPTIONS` no devuelve `204`.

- [ ] **Step 3: Implementar el middleware**

En `worker/src/index.ts`, importa `cors` y regístralo antes de las rutas:

```ts
import { cors } from "hono/cors";
```

```ts
  const app = new Hono<{ Bindings: Env }>();

  app.use(
    "*",
    cors({
      origin: "*",
      allowMethods: ["GET"],
      maxAge: 86400,
    }),
  );
```

- [ ] **Step 4: Ejecutar los tests para verificar que pasan**

Run: `pnpm --filter rate-comparator-worker test`

Expected: PASS. Todos los tests del Worker, incluidos los tres nuevos.

- [ ] **Step 5: Commit**

```bash
git add worker/src/index.ts worker/test/api.test.ts
git commit -m "feat(worker): expose CORS for external API consumers"
```

---

### Task 2: Worker API-only

**Files:**
- Modify: `wrangler.jsonc`

**Interfaces:**
- Consumes: nada.
- Produces: un Worker sin `assets`; el deploy publica solo la API y el binding `RATES_KV`.

- [ ] **Step 1: Quitar los assets del Worker**

Deja `wrangler.jsonc` así (conserva tabs):

```jsonc
{
	"$schema": "node_modules/wrangler/config-schema.json",
	"name": "bsodivisas",
	"main": "worker/src/index.ts",
	"compatibility_date": "2026-11-01",
	"kv_namespaces": [
		{
			"binding": "RATES_KV",
			"id": "3af2f761b41c43b790fe0222cb0d2985"
		}
	],
	"previews": {
		"kv_namespaces": [
			{
				"binding": "RATES_KV",
				"id": "df64df43d5c94a43845bc511ccbde52e"
			}
		]
	}
}
```

- [ ] **Step 2: Verificar el bundle sin assets**

Run: `cd worker && pnpm exec wrangler deploy --dry-run`

Expected: la salida ya **no** dice `Read ... files from the assets directory`; muestra `env.RATES_KV` y termina con `--dry-run: exiting now.`

- [ ] **Step 3: Commit**

```bash
git add wrangler.jsonc
git commit -m "chore(worker): deploy API without static assets"
```

---

### Task 3: Desplegar y probar la API

**Files:** ninguno.

**Interfaces:**
- Consumes: Worker API-only de Task 2.
- Produces: API pública verificada en `https://bsodivisas.jb1602.workers.dev`.

- [ ] **Step 1: Verificar credenciales de Cloudflare**

Run: `cd worker && pnpm exec wrangler whoami`

Expected: cuenta y token listados. Si no hay sesión, ejecuta `pnpm exec wrangler login` y repite.

- [ ] **Step 2: Desplegar el Worker**

Run: `pnpm --filter rate-comparator-worker run deploy`

Expected: `Uploaded bsodivisas`, `Deployed bsodivisas triggers`, y la URL `https://bsodivisas.jb1602.workers.dev`.

- [ ] **Step 3: Probar health**

Run:

```bash
curl -s https://bsodivisas.jb1602.workers.dev/api/health
```

Expected: `{"ok":true}`.

- [ ] **Step 4: Probar CORS en tasas**

Run:

```bash
curl -s -D - -o /dev/null \
  -H 'Origin: https://bsodivisas.pages.dev' \
  https://bsodivisas.jb1602.workers.dev/api/rates
```

Expected: `HTTP/2 200` (o `503` si todas las fuentes fallan) y `access-control-allow-origin: *`. Si es `503`, debe incluir `retry-after: 30`.

- [ ] **Step 5: Verificar que la raíz ya no sirve la web**

Run:

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://bsodivisas.jb1602.workers.dev/
```

Expected: `404`.

- [ ] **Step 6: Reportar y continuar**

No hay commit en esta tarea. Anota la URL del API y el resultado de los curls; la web la usará en Task 4.

---

### Task 4: URL del API en la web

**Files:**
- Modify: `web/src/config.ts`
- Test: `web/test/config.test.ts` (nuevo)
- Test: `web/test/types.test.ts`
- Test: `web/test/useRates.test.ts`

**Interfaces:**
- Produces:
  - `DEFAULT_API_BASE_URL: string`
  - `resolveApiBaseUrl(explicit: string | undefined, isDev: boolean): string`
  - `API_BASE_URL: string`
  - `RATES_ENDPOINT: string` con forma `${API_BASE_URL}/api/rates`

- [ ] **Step 1: Escribir los tests**

Crea `web/test/config.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { DEFAULT_API_BASE_URL, resolveApiBaseUrl } from "../src/config";

describe("resolveApiBaseUrl", () => {
  it("usa ruta relativa en desarrollo", () => {
    expect(resolveApiBaseUrl(undefined, true)).toBe("");
  });

  it("usa el API desplegado en producción", () => {
    expect(resolveApiBaseUrl(undefined, false)).toBe(DEFAULT_API_BASE_URL);
  });

  it("respeta el override explícito", () => {
    expect(resolveApiBaseUrl("https://api.example.com", false)).toBe("https://api.example.com");
  });

  it("quita barras finales", () => {
    expect(resolveApiBaseUrl("https://api.example.com///", false)).toBe("https://api.example.com");
  });

  it("ignora un override vacío", () => {
    expect(resolveApiBaseUrl("   ", false)).toBe(DEFAULT_API_BASE_URL);
  });
});
```

En `web/test/types.test.ts`, cambia la aserción exacta por una que tolere el override:

```ts
    expect(RATES_ENDPOINT).toMatch(/\/api\/rates$/);
```

En `web/test/useRates.test.ts`, añade un test de regresión con su propio snapshot de `localStorage`:

```ts
  it("cae a offline con tasas cacheadas si el fetch falla", async () => {
    localStorage.setItem(
      "rate-comparator:rates:v1",
      JSON.stringify({
        version: 1,
        savedAt: "2026-11-29T19:00:00.000Z",
        response: {
          generatedAt: "2026-11-29T19:00:00.000Z",
          base: "VES",
          rates: {
            officialUsd: { ask: 800, bid: 800, mid: 800, asOf: null, fetchedAt: null, source: "dolarapi", status: "fresh" },
            officialEur: { ask: 900, bid: 900, mid: 900, asOf: null, fetchedAt: null, source: "dolarapi", status: "fresh" },
            parallel: { ask: 1000, bid: 1000, mid: 1000, asOf: null, fetchedAt: null, source: "criptoya", status: "fresh" },
          },
          meta: { cached: false, degraded: false },
        },
      }),
    );

    const fetchFn = async () => {
      throw new Error("network down");
    };

    const { result } = renderHook(() => useRates({ fetchFn }));

    await waitFor(() => {
      expect(result.current.dataState).toBe("offline");
    });
    expect(result.current.rates?.parallel.ask).toBe(1000);
  });
```

- [ ] **Step 2: Ejecutar los tests para verificar que fallan**

Run: `pnpm --filter web test`

Expected: FAIL. `resolveApiBaseUrl` y `DEFAULT_API_BASE_URL` no existen. El test de regresión de `useRates` pasa, porque el comportamiento ya existe.

- [ ] **Step 3: Implementar la configuración**

En `web/src/config.ts`, sustituye `export const RATES_ENDPOINT = "/api/rates";` por:

```ts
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
```

- [ ] **Step 4: Ejecutar los tests para verificar que pasan**

Run: `pnpm --filter web test`

Expected: PASS. Incluye los cinco tests de `resolveApiBaseUrl` y el de regresión.

- [ ] **Step 5: Commit**

```bash
git add web/src/config.ts web/test/config.test.ts web/test/types.test.ts web/test/useRates.test.ts
git commit -m "feat(web): point the app at the standalone rates API"
```

---

### Task 5: Fallback SPA de Pages y limpieza del Service Worker

**Files:**
- Create: `web/public/_redirects`
- Modify: `web/vite.config.ts`

**Interfaces:**
- Consumes: build de Vite existente.
- Produces: `web/dist/_redirects` con `/* /index.html 200`; el Service Worker deja de tener una regla de exclusión para una API que ya no está en el mismo origen.

- [ ] **Step 1: Crear la regla de Pages**

Crea `web/public/_redirects` con una línea:

```text
/* /index.html 200
```

- [ ] **Step 2: Quitar el denylist muerto**

En `web/vite.config.ts`, elimina la línea:

```ts
        navigateFallbackDenylist: [/^\/api\//],
```

- [ ] **Step 3: Compilar y verificar los artefactos**

Run: `pnpm --filter web build`

Expected: build exitoso; `dist/sw.js` generado por PWA. Verifica:

```bash
test -f web/dist/_redirects && cat web/dist/_redirects
```

Expected: `/* /index.html 200`.

- [ ] **Step 4: Commit**

```bash
git add web/public/_redirects web/vite.config.ts
git commit -m "chore(web): add Pages SPA fallback and drop same-origin API denylist"
```

---

### Task 6: Crear Pages y desplegar la web

**Files:**
- Modify: `package.json`

**Interfaces:**
- Consumes: `web/dist` de Task 5 y la API de Task 3.
- Produces: script raíz `deploy:web`; proyecto Pages `bsodivisas`; URL `https://bsodivisas.pages.dev`.

- [ ] **Step 1: Comprobar disponibilidad del nombre**

Run:

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://bsodivisas.pages.dev
```

Expected: `000` (sin DNS, probablemente libre). Si responde algo distinto de `000`, usa `bsodivisas-app` como nombre de proyecto y ajusta los pasos siguientes.

- [ ] **Step 2: Crear el proyecto Pages**

Run:

```bash
cd worker && pnpm exec wrangler pages project create bsodivisas --production-branch master
```

Expected: `Successfully created pages project bsodivisas`. Si el proyecto ya existe, omite este paso y continúa con el deploy.

- [ ] **Step 3: Añadir el script de deploy**

En `package.json` raíz, añade dentro de `"scripts"`:

```json
    "deploy:web": "pnpm --filter web build && pnpm --filter rate-comparator-worker exec wrangler pages deploy ../web/dist --project-name bsodivisas --branch master --commit-dirty=true"
```

- [ ] **Step 4: Desplegar**

Run: `pnpm run deploy:web`

Expected: build de Vite, PWA generada, `Success! Uploaded ... files`, `Deployment complete! Take a peek over at https://<hash>.bsodivisas.pages.dev`.

- [ ] **Step 5: Verificar la web y el fallback SPA**

Run:

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://bsodivisas.pages.dev
curl -s -o /dev/null -w '%{http_code}\n' https://bsodivisas.pages.dev/ruta-inexistente
curl -s https://bsodivisas.pages.dev/manifest.webmanifest | head -c 200
```

Expected: `200`, `200` (fallback a `index.html`), y el manifest JSON.

- [ ] **Step 6: Verificar en navegador**

Abre `https://bsodivisas.pages.dev` y confirma:

- Las tasas se cargan sin errores de CORS en la consola.
- La calculadora abre y convierte.
- Con DevTools → Network → Offline y recarga, la app sigue mostrando las tasas cacheadas.
- El manifest y el icono están disponibles.

- [ ] **Step 7: Commit**

```bash
git add package.json
git commit -m "chore: add Pages deploy script"
```

---

### Task 7: Conectar Pages a Git

**Files:** ninguno (configuración en el dashboard).

**Interfaces:**
- Consumes: proyecto Pages de Task 6.
- Produces: deploys automáticos desde `master` y previews por rama.

- [ ] **Step 1: Conectar el repositorio**

En Cloudflare → Workers & Pages → `bsodivisas` (Pages) → Settings → Builds & deployments → Connect to Git:

- Repositorio: `Jesus-1205/bsodivisas`
- Rama de producción: `master`

- [ ] **Step 2: Configurar el build**

- Root directory: `/` (vacío)
- Build command: `pnpm --filter web build`
- Build output directory: `web/dist`

- [ ] **Step 3: Configurar variables de entorno**

En Production y Preview:

- `NODE_VERSION=24`
- `VITE_API_BASE_URL=https://bsodivisas.jb1602.workers.dev`

- [ ] **Step 4: Desplegar y verificar**

Lanza un deployment desde el dashboard (o haz push a `master`).

Expected: el log muestra `pnpm install`, `tsc -b && vite build`, `PWA ... files generated`, y termina en success. `https://bsodivisas.pages.dev` sigue funcionando.

- [ ] **Step 5: Verificar un preview**

Haz push a una rama de prueba o usa "Create deployment" en una rama no productiva.

Expected: `https://<rama>.bsodivisas.pages.dev` carga y consume la API sin errores de CORS.

- [ ] **Step 6: Limpiar el build del Worker (opcional pero recomendado)**

En Cloudflare → Workers & Pages → `bsodivisas` (Worker) → Settings → Build:

- Build command: `pnpm --filter rate-comparator-worker typecheck`
- Deploy command: `pnpm --filter rate-comparator-worker run deploy`

Expected: el próximo push compila y despliega solo la API, sin compilar la web.

---

### Task 8: Documentación y verificación final

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes: todo lo anterior.
- Produces: documentación coherente con la nueva arquitectura.

- [ ] **Step 1: Actualizar el README**

Incluye, como mínimo:

- Estructura: `web/` → Pages; `worker/` → API-only; `wrangler.jsonc` sin assets.
- URLs: web `https://bsodivisas.pages.dev`; API `https://bsodivisas.jb1602.workers.dev`.
- Contrato del API y CORS `*`; sin auth, solo lectura.
- Ejemplo de consumo desde otro proyecto:

```ts
const res = await fetch("https://bsodivisas.jb1602.workers.dev/api/rates");
const data = await res.json();
```

- Comandos: `pnpm --filter web dev|test|build`, `pnpm --filter rate-comparator-worker dev|test|typecheck`, `pnpm --filter rate-comparator-worker run deploy`, `pnpm run deploy:web`.
- Variables: `RATES_KV` (prod) y `RATES_KV_preview`; en Pages `NODE_VERSION=24` y `VITE_API_BASE_URL` opcional.
- Nota: el Worker ya no sirve la web; la raíz de `workers.dev` devuelve 404; una PWA instalada desde el origen viejo debe reinstalarse desde Pages.

- [ ] **Step 2: Buscar referencias obsoletas**

Run:

```bash
grep -rn "assets de web/dist\|run_worker_first\|RATES_ENDPOINT = \"/api/rates\"" README.md wrangler.jsonc web/src/config.ts
```

Expected: sin coincidencias.

- [ ] **Step 3: Verificación completa**

Run:

```bash
pnpm --filter rate-comparator-worker test
pnpm --filter rate-comparator-worker typecheck
pnpm --filter web test
pnpm --filter web typecheck
pnpm --filter web build
cd worker && pnpm exec wrangler deploy --dry-run
```

Expected: todo PASS; el dry-run muestra solo `env.RATES_KV` y ningún asset.

- [ ] **Step 4: Verificación end-to-end**

Run:

```bash
curl -s https://bsodivisas.jb1602.workers.dev/api/health
curl -s -D - -o /dev/null -H 'Origin: https://bsodivisas.pages.dev' https://bsodivisas.jb1602.workers.dev/api/rates
curl -s -o /dev/null -w '%{http_code}\n' https://bsodivisas.pages.dev
```

Expected: `{"ok":true}`; `HTTP/2 200` (o `503`) con `access-control-allow-origin: *`; `200`.

- [ ] **Step 5: Commit**

```bash
git add README.md
git commit -m "docs: document split API and Pages deployment"
```
