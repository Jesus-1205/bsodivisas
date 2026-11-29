# Backend de tasas (`worker/`) — Diseño

**Fecha:** 2026-11-29
**Fase:** 1 (solo backend; el frontend queda fuera)
**Decisiones aprobadas:** opción A (snapshot único con refresco diferencial), CriptoYa como fuente primaria del paralelo, `ask` como número de cabecera y spread expuesto.

## Intención

`rate-comparator` decide en segundos, en caja y desde el móvil, si conviene pagar en bolívares (tasa oficial BCV USD/EUR) o en divisas (USD/USDT a tasa paralela/P2P). El backend existe para una sola cosa: obtener, validar, normalizar y cachear las tasas de referencia. No conoce montos de usuario ni ejecuta la comparación.

## Alcance

- `GET /api/rates` y `GET /api/health`.
- Fuentes públicas, sin API keys: `ve.dolarapi.com` y `criptoya.com`.
- Persistencia en el binding KV `RATES_KV`.
- Pruebas unitarias con Vitest.

## Goals

- Una respuesta estable con tres tasas: oficial USD, oficial EUR y paralelo.
- Frescura independiente por fuente, con fallback y último valor bueno.
- Escrituras de KV acotadas y nunca durante una caída total.
- Que una fuente lenta o caída no bloquee a las demás.

## Non-goals

- Cálculos de comparación, conversión de montos o redondeo de precios.
- Histórico de tasas, gráficas o promedios móviles.
- Autenticación, rate limiting propio o panel de administración.
- Frontend, `localStorage` u offline.

## Anti-goals

- Que la caída de CriptoYa tumbe las tasas BCV (o viceversa).
- Rechazar un payload porque `ask < bid`.
- Escribir en KV en cada request o durante una caída prolongada.
- Inventar valores (`0`, promedios) cuando una fuente no responde.

## Constraints

- Cloudflare Workers + Hono, TypeScript `strict`.
- KV free tier: 1.000 escrituras/día y 1 escritura/segundo a la misma key.
- CriptoYa: 120 requests/minuto; sus cotizaciones se actualizan cada 1 minuto.
- El BCV publica en días hábiles: `fechaActualizacion` puede ser de días atrás sin que el dato sea inválido.
- Sin dependencias nuevas de runtime. Vitest solo como `devDependency`.

## Approaches consideradas

- **A. Snapshot único con refresco diferencial (elegida).** Una key con `fetchedAt` por tasa; se refresca solo lo vencido y el último valor bueno sobrevive a las caídas. Costo: lógica de merge propia.
- **B. Una key por tasa con `expirationTtl` nativo.** Simple, pero pierde el último bueno al expirar (no hay `stale`) y hace tres lecturas/escrituras por request.
- **C. Fetch en vivo por request.** Siempre fresco, pero depende al 100 % de terceros, suma latencia y arriesga el límite de CriptoYa.

## Contrato `GET /api/rates`

Respuesta `200`:

```json
{
  "generatedAt": "2026-11-29T20:05:00.000Z",
  "base": "VES",
  "rates": {
    "officialUsd": {
      "ask": 926.3592,
      "bid": 926.3592,
      "mid": 926.3592,
      "asOf": "2026-11-27T04:00:00.000Z",
      "fetchedAt": "2026-11-29T18:00:00.000Z",
      "source": "dolarapi",
      "status": "fresh"
    },
    "officialEur": {
      "ask": 1016.86449384,
      "bid": 1016.86449384,
      "mid": 1016.86449384,
      "asOf": "2026-11-27T04:00:00.000Z",
      "fetchedAt": "2026-11-29T18:00:00.000Z",
      "source": "dolarapi",
      "status": "fresh"
    },
    "parallel": {
      "ask": 1084,
      "bid": 1087,
      "mid": 1085.5,
      "asOf": "2026-11-29T19:48:59.000Z",
      "fetchedAt": "2026-11-29T20:00:00.000Z",
      "source": "criptoya",
      "status": "fresh"
    }
  },
  "meta": { "cached": false, "degraded": false }
}
```

### Semántica de campos

| Campo | Significado |
|---|---|
| `ask` | Precio de compra: lo que cuesta adquirir 1 USD/USDT en bolívares. Es el número de cabecera. |
| `bid` | Precio de venta: lo que se recibe al vender 1 USD/USDT. Para BCV es igual a `ask`. |
| `mid` | `(ask + bid) / 2` cuando ambos son válidos; si falta `bid`, es `null`. |
| `asOf` | Timestamp reportado por la fuente. Puede ser antiguo (BCV en fin de semana) o `null`. |
| `fetchedAt` | Última vez que el worker obtuvo y validó el dato. Gobierna la frescura. |
| `source` | `"dolarapi"` o `"criptoya"`. `null` si no hay dato. |
| `status` | `"fresh"`, `"stale"` o `"unavailable"`. |
| `meta.cached` | `true` si esta respuesta no aplicó ninguna actualización exitosa desde una fuente. |
| `meta.degraded` | `true` si alguna de las tres tasas no está `fresh`. |

### Reglas de `status`

- `unavailable`: `ask` es `null`.
- `stale`: `ask` existe, pero `fetchedAt` es inválido o supera la ventana de staleness.
- `fresh`: cualquier otro caso.

Ventanas: oficial `24 h`; paralelo `10 min`.

### Códigos HTTP

- `200`: al menos una tasa tiene `ask` no nulo (aunque esté `stale`).
- `503`: las tres tasas están `unavailable`. Body:

```json
{ "error": { "code": "RATES_UNAVAILABLE", "message": "No hay tasas disponibles." } }
```

  Incluye `Retry-After: 30`.
- `500`: error inesperado (Hono).
- `/api/rates` responde con `Cache-Control: no-store`; KV es la única caché.

`GET /api/health` se mantiene como `{ "ok": true }`.

## Fuentes y fallback

| Tasa | Primaria | Respaldo | Mapeo |
|---|---|---|---|
| `officialUsd` | DolarApi `/v1/cotizaciones` | — | `promedio`; `ask = bid = mid = promedio`; `asOf = fechaActualizacion` |
| `officialEur` | DolarApi `/v1/cotizaciones` | — | igual que USD, buscando `moneda: "EUR"` |
| `parallel` | CriptoYa `/api/binancep2p/USDT/VES/50` | DolarApi `/v1/dolares/paralelo` | `ask = totalAsk ?? ask`; `bid = totalBid ?? bid`; `asOf = time × 1000`; el respaldo usa `promedio` para los tres |

- Las tres consultas (oficial, CriptoYa, DolarApi paralelo) se disparan en paralelo con `Promise.allSettled`.
- Cada `fetch` usa `AbortSignal.timeout(4000)`. Una fuente lenta no bloquea a las demás.
- CriptoYa gana si responde; el respaldo de DolarApi solo se usa si CriptoYa falla.
- Un spread cruzado (`ask < bid`) es válido: se expone tal cual y `mid` se calcula igual.

## Caché en KV

- Key: `rates:snapshot:v1`.
- Valor: `Snapshot` con `version`, `savedAt` y las tres tasas con su `fetchedAt`.
- `expirationTtl`: 30 días (limpieza de keys huérfanas; no se usa para frescura).
- Refresco: oficial cada `6 h`; paralelo cada `120 s`.
- Staleness: oficial `24 h`; paralelo `10 min`.
- Se escribe **solo** si al menos una fuente vencida respondió con éxito. Si todo lo vencido falla, no se toca KV (ni siquiera para actualizar un timestamp).
- `fetchedAt` se actualiza en cada éxito, aunque el valor numérico sea idéntico; eso es lo que evita marcar `stale` un fin de semana con BCV sin publicar.

### Cuota

Con refresco de paralelo cada 120 s, el peor caso es `1.440 / 2 = 720` escrituras/día, por debajo del límite free de 1.000/día. Las lecturas son 1 por request (100.000/día free). El límite de 1 escritura/segundo a la misma key nunca se acerca.

### Stampede y consistencia

- Un `Promise` in-flight por isolate deduplica refrescos concurrentes.
- KV es eventualmente consistente: otro colo puede tardar hasta ~60 s en ver una escritura y repetir un refresco. Se acepta; el volumen es bajo y sigue dentro de cuota.
- No se usa lock en KV: no es atómico y no aporta garantías reales.

## Invariantes y casos borde

- `isValidRate`: `typeof number`, finito, `> 0` y `<= 10.000.000`. Rechaza `0`, negativos, `NaN`, `Infinity`, strings, `null` y objetos.
- Un `asOf` inválido se normaliza a `null`; la tasa sigue siendo válida.
- DolarApi oficial: se busca por `moneda` + `fuente: "oficial"`. Un payload parcial (USD válido, EUR inválido) actualiza solo la tasa válida.
- CriptoYa: `ask` es obligatorio; `bid` es opcional. Sin `ask` válido, el payload se descarta.
- Los parsers nunca lanzan: devuelven `null` o una cotización parcial.
- Un snapshot corrupto se sanea: números inválidos pasan a `null`, `mid` se recalcula desde `ask`/`bid`.
- No hay "jump guard": un salto grande puede ser real y no se rechaza.
- Una falla de lectura de KV se trata como snapshot vacío; una falla de escritura se registra y no cambia la respuesta.

## Pruebas

Vitest en entorno `node`, sin `workerd`:

- Funciones puras de validación y normalización.
- `fetchJson` con stubs (200, 500, rechazo de red, JSON inválido, `AbortSignal`).
- Snapshot con un KV en memoria (roundtrip, corrupción, TTL, fallos).
- Parsers de DolarApi y CriptoYa con fixtures de la API real.
- Servicio de tasas con reloj inyectable: refresco diferencial, fallback, spread cruzado, fin de semana, fallo total, escritura condicional.
- Rutas Hono con `app.request` y un `fetch` stub.

## Fuera de alcance / pendiente para el builder

- Crear el namespace real de KV y reemplazar `LOCAL_DEV_KV_ID` en `wrangler.jsonc` antes de desplegar.
- Evaluar `cacheTtl` en las lecturas de KV si el tráfico crece; hoy no hace falta.
- El layout exacto de módulos y las firmas están en el plan de implementación.
