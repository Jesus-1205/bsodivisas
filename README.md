# Bs o Divisas — Comparador de Pagos

Compara si conviene pagar en bolívares o en divisas usando la tasa oficial del BCV y la tasa paralelo/Binance. El veredicto siempre se muestra en USD, con el ahorro estimado en USD y su equivalente en Bs.

Además de la comparación principal, la app incluye una **calculadora rápida offline** para convertir montos entre divisa y bolívares sin depender de la red, usando las tasas cacheadas.

- Tasas cacheadas en KV (Worker) y respaldo local en el navegador (`localStorage`) para seguir funcionando si la API falla.
- PWA instalable: manifest, íconos y metadatos de tema.
- La web y la API se despliegan de forma independiente.

## Arquitectura

La web (PWA estática) y la API (Worker) son proyectos separados:

| Parte | Carpeta | Destino | URL |
| --- | --- | --- | --- |
| Web estática (Vite + React) | `web/` | Cloudflare Pages | https://bsodivisas.pages.dev |
| API (Hono + Workers + KV) | `worker/` | Cloudflare Workers | https://bsodivisas.jb1602.workers.dev |

```
web/            Vite + React + TypeScript (UI, cálculo, persistencia local, activos PWA)
worker/         Hono + Cloudflare Workers + KV (fuentes de tasas y snapshot)
wrangler.jsonc  Worker API-only: binding KV, sin assets estáticos
```

El Worker ya no sirve la web: su raíz (`https://bsodivisas.jb1602.workers.dev/`) responde `404`. La web consume la API por `fetch` cross-origin.

## Uso de la web

1. Abre https://bsodivisas.pages.dev.
2. Elige el par a comparar (USD BCV, EUR BCV o Bs) y el sentido (divisa → Bs o Bs → divisa).
3. Ingresa un monto: el veredicto aparece al instante indicando cuál conviene pagar.
4. La calculadora rápida (drawer) funciona offline con las tasas cacheadas.

## API

La API es pública, de solo lectura y sin autenticación. CORS responde `Access-Control-Allow-Origin: *` para `GET` (el preflight `OPTIONS` devuelve `204` con `Access-Control-Allow-Methods: GET`). No se anuncian métodos de escritura.

Endpoints:

- `GET /api/health` → `{ "ok": true }`
- `GET /api/rates` → `officialUsd`, `officialEur` y `parallel` con `meta.cached` / `meta.degraded`. Si no hay tasas utilizables responde `503` con `RATES_UNAVAILABLE`.

Fuentes: DolarApi (USD/EUR BCV) y CriptoYa (paralelo/Binance).

Ejemplo de consumo desde otro proyecto:

```ts
const res = await fetch("https://bsodivisas.jb1602.workers.dev/api/rates");
const data = await res.json();
```

## Comandos locales

Requiere Node 20+ y pnpm 12 (el repo fija `packageManager`).

```bash
pnpm install
```

**Web**

```bash
pnpm --filter web dev        # http://localhost:5173, proxy /api → :8787
pnpm --filter web test
pnpm --filter web typecheck
pnpm --filter web build      # genera web/dist
```

**Worker**

```bash
pnpm --filter rate-comparator-worker dev       # http://localhost:8787
pnpm --filter rate-comparator-worker test
pnpm --filter rate-comparator-worker typecheck
pnpm --filter rate-comparator-worker deploy
```

En desarrollo la web usa `/api/rates` por ruta relativa y Vite lo proxya a `http://localhost:8787`, así que no hay CORS de por medio. En producción usa `https://bsodivisas.jb1602.workers.dev` por defecto.

## Despliegue

Primero la API y después la web:

```bash
# 1. API
pnpm --filter rate-comparator-worker run deploy

# 2. Web (build + deploy a Pages por CLI)
pnpm run deploy:web
```

`deploy:web` compila `web/` y publica `web/dist` en el proyecto Pages `bsodivisas` (rama `master`).

También se puede conectar el proyecto Pages a Git para deploys automáticos desde `master`:

- Build command: `pnpm --filter web build`
- Build output directory: `web/dist`
- Root directory: `/`

> Un proyecto Pages creado por Direct Upload (CLI) no se puede convertir después en proyecto conectado a Git desde la API: hay que crearlo de nuevo desde el dashboard. Si vas a usar Git, crea el proyecto conectado desde el inicio.

## Variables y bindings

| Clave | Dónde | Uso |
| --- | --- | --- |
| `RATES_KV` | `wrangler.jsonc` → `kv_namespaces` | Snapshot de tasas en producción (`rates:snapshot:v1`, TTL 30 días) |
| `RATES_KV` | `wrangler.jsonc` → `previews.kv_namespaces` | KV separado para previews del Worker |
| `name` | `wrangler.jsonc` | Worker: `bsodivisas` |
| `NODE_VERSION` | Pages → Environment variables | `24` |
| `VITE_API_BASE_URL` | Pages → Environment variables (opcional) | URL del API; por defecto `https://bsodivisas.jb1602.workers.dev` |

No hay secretos: las fuentes son públicas y el frontend solo lee tasas.

## Notas

- Una PWA instalada desde el origen viejo (`bsodivisas.jb1602.workers.dev`) no migra sola: hay que reinstalarla desde `https://bsodivisas.pages.dev`.
- El snapshot KV (`rates:snapshot:v1`) y el respaldo en `localStorage` se mantienen igual que antes.
