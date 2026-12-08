# API independiente + web en Cloudflare Pages — Diseño

**Fecha:** 2026-12-08
**Estado:** Aprobado en conversación
**Specs relacionadas:** `2026-11-29-backend-rates-design.md`, `2026-11-29-frontend-web-design.md`

## Intención

La app necesita una URL presentable sin comprar dominio, y el Worker de tasas debe poder reutilizarse desde otros proyectos. Se separa el despliegue: la web pasa a Cloudflare Pages (`bsodivisas.pages.dev`) y el Worker queda como API-only en `bsodivisas.jb1602.workers.dev`.

## Goals

- Web en `https://bsodivisas.pages.dev` (Pages, sin dominio propio).
- API independiente en `https://bsodivisas.jb1602.workers.dev`, consumible cross-origin.
- Mantener el contrato actual (`/api/rates`, `/api/health`), el snapshot KV y los fallbacks.
- Mantener el monorepo; `worker/` sigue sin depender de `web/`.

## Non-goals

- Comprar dominio o configurar DNS propio.
- Auth, API keys, rate limiting propio o panel de administración.
- Versionar la API (`/v1`) ahora.
- Histórico de tasas o nuevas fuentes.
- Migrar automáticamente PWAs instaladas en el origen viejo.

## Arquitectura

| Pieza | Host | URL |
|---|---|---|
| Web (PWA) | Cloudflare Pages, proyecto `bsodivisas` | `https://bsodivisas.pages.dev` |
| API | Worker `bsodivisas` API-only | `https://bsodivisas.jb1602.workers.dev` |
| Datos | KV `RATES_KV` (prod) y `RATES_KV_preview` | — |

La web llama a `VITE_API_BASE_URL` (default hardcodeado al Worker; en desarrollo usa `/api` con el proxy de Vite). El Worker responde CORS `*` para `GET`; el preflight `OPTIONS` lo maneja el middleware. Sin auth: son tasas públicas de solo lectura.

## Decisiones

- **Monorepo.** `worker/` ya es un paquete independiente; separar el repo añadiría CI y lockfile duplicados. La independencia es de despliegue y URL.
- **Nombre `bsodivisas` para el Worker.** Evita recrear el proyecto de Workers Builds. La URL del API no es la cara del producto.
- **CORS `*`.** Datos públicos; una allowlist rompería la reutilización. Se puede añadir rate limiting en Cloudflare si el consumo crece.
- **Sin `/v1`.** El contrato es estable y pequeño; se puede aliasar después sin romper.
- **`Cache-Control: no-store` se mantiene.** KV sigue siendo la única caché; si el consumo crece, se evalúa un edge cache corto.
- **Pages primero por CLI, luego Git.** Permite verificar el deploy de inmediato; después se conecta el repo para deploys automáticos.
- **PWA vieja.** Una instalación desde `bsodivisas.jb1602.workers.dev` no migra sola; hay que reinstalarla desde Pages.

## Migración

1. CORS en el Worker y deploy (sigue sirviendo web y API).
2. Quitar `assets` del Worker y deploy API-only; probar la API.
3. Configurar la web con la URL del API y compilar.
4. Crear Pages, desplegar `web/dist` y verificar.
5. Conectar Git y documentar.

Durante los pasos 2–4 la web del origen `workers.dev` deja de servirse; es esperado.

## Riesgos

- Nombre `bsodivisas.pages.dev` ocupado → fallback `bsodivisas-app.pages.dev`.
- `VITE_API_BASE_URL` mal configurado → la app cae a `localStorage`; se mitiga con default hardcodeado y verificación post-deploy.
- CORS mal configurado → la web no carga tasas; se prueba con `curl -H Origin`.
- Workers Builds sigue compilando la web sin necesidad; se puede cambiar el build command a typecheck.
