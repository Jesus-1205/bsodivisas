# Bs o Divisas — Comparador de Pagos

Comparador rápido para caja: con un precio en bolívares (BCV) y un precio en divisa (USD/USDT), calcula cuál conviene pagar usando la tasa oficial del BCV y la tasa paralelo/Binance.

- Veredicto siempre en USD, con ahorro estimado en USD y su equivalente en Bs.
- Tasas cacheadas en KV (Worker) y respaldo local en el navegador (`localStorage`) para seguir funcionando si la API falla.
- PWA instalable: manifest, íconos y metadatos de tema.

## Estructura

```
web/            Vite + React + TypeScript (UI, cálculo, persistencia local, activos PWA)
worker/         Hono + Cloudflare Workers + KV (fuentes de tasas y snapshot)
wrangler.jsonc  Worker: assets de web/dist, ruteo /api/* y binding KV
```

API del Worker:

- `GET /api/health` → `{ "ok": true }`
- `GET /api/rates` → `officialUsd`, `officialEur`, `parallel` y `meta.cached` / `meta.degraded`. Si no hay tasas utilizables responde `503` con `RATES_UNAVAILABLE`.

Fuentes: DolarApi (USD/EUR BCV) y CriptoYa (paralelo/Binance).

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

Flujo completo: worker en una terminal y web en otra. Para desplegar, compila la web primero (Wrangler publica `web/dist` como assets):

```bash
pnpm --filter web build
pnpm --filter rate-comparator-worker deploy
```

## Variables y bindings

| Clave | Dónde | Uso |
| --- | --- | --- |
| `RATES_KV` | `wrangler.jsonc` → `kv_namespaces[].binding` | Snapshot de tasas (`rates:snapshot:v1`, TTL 30 días) |
| `name` | `wrangler.jsonc` | Proyecto/Worker: `bsodivisas` |

El repo trae `id: "LOCAL_DEV_KV_ID"` para desarrollo local. Para producción, crea la namespace y copia el id real:

```bash
pnpm --filter rate-comparator-worker exec wrangler kv namespace create RATES_KV
```

No hay secretos ni variables de entorno: las fuentes son públicas y el frontend llama a `/api/rates` por ruta relativa.
