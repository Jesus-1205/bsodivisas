# BCV como fuente primaria y calculadora rápida — Diseño

**Fecha:** 2026-12-08
**Alcance:** `worker/` (fuente BCV, fallback, caché y vigencia) y `web/` (semántica de tasas y drawer de calculadora). No cambia la lógica de comparación de pagos.

## Intención

La app decide en segundos si conviene pagar en bolívares (tasa oficial BCV USD/EUR) o en divisas (paralelo). Hoy la tasa oficial depende de DolarApi, que refleja la actualización diaria alrededor de las 00:00. El BCV publica de lunes a viernes entre las 2:00 PM y las 7:00 PM con fecha valor del siguiente día hábil, así que hay una ventana de varias horas en la que la app no muestra la tasa ya publicada.

Queremos obtener USD, EUR y fecha valor directamente del portal del BCV como primera opción, con DolarApi como fallback automático. En la UI, la tasa oficial debe comunicar **fecha valor/vigencia**, no “hace cuánto se consultó”; el “hace cuánto” se reserva para tasas de mercado que cambian intradía.

Además, queremos una calculadora rápida para consultas puntuales (“3,5 a tasa BCV/paralelo, ¿cuánto es en Bs?”, “3.500 Bs, ¿cuánto es a tasa BCV?”) sin desplazar el foco principal de comparación.

## Goals

- BCV directo como fuente primaria de `officialUsd` y `officialEur`, con DolarApi como respaldo automático.
- Exponer la fecha valor del BCV mediante `asOf` y distinguirla de `fetchedAt`.
- Refrescar la tasa oficial de forma consciente de la ventana de publicación del BCV.
- Mantener el último valor bueno y no escribir KV durante una caída total.
- Mostrar en la tarjeta oficial “vigente hoy” / “ya publicada” / “vigente” con fecha valor absoluta.
- Añadir un drawer de calculadora local-first, con tasas cacheadas, animación de apertura/cierre y montaje/desmontaje explícito.
- Mantener `worker/` independiente de `web/`: el Worker no importa código ni tipos del frontend y se prueba solo con Vitest en Node.

## Non-goals

- Histórico de tasas, gráficas, promedios móviles o cron jobs.
- Autenticación, rate limiting propio, panel de administración o analytics.
- Cambiar la fórmula de comparación principal.
- Persistir montos de la calculadora.
- Añadir dependencias nuevas de runtime.
- Introducir rutas de frontend o cambiar el flujo de una sola pantalla.

## Anti-goals

- Mostrar “hace 13 h” para la tasa oficial del BCV.
- Que un fallo TLS, WAF o HTML del BCV tumbe las tasas o borre el último valor bueno.
- Escribir KV en cada request o durante una caída total.
- Dejar nodos del drawer en el DOM después de cerrar.
- Producir `NaN`, `Infinity` o divisiones por cero en la calculadora.
- Duplicar la lógica de tasas entre Worker y frontend.

## Constraints

- Cloudflare Workers valida TLS en `fetch` y **no permite desactivar esa validación** de forma soportada. `nodejs_compat` no es una vía de escape.
- El handshake con `bcv.org.ve` puede fallar por cadena de certificado incompleta (Node reporta `UNABLE_TO_VERIFY_LEAF_SIGNATURE`). El comportamiento exacto en Workers debe probarse en el edge real antes de comprometer la implementación.
- Límites relevantes del plan free: ~10 ms de CPU por invocación, 50 subrequests por invocación, 1.000 escrituras KV/día y 1 escritura/segundo a la misma key.
- El Worker ya usa un snapshot único en KV (`rates:snapshot:v1`) con refresco diferencial. La mejora debe conservar esa arquitectura.
- TypeScript `strict`; sin dependencias nuevas de runtime.
- El frontend usa React 19, Vite 8, `vite-plugin-pwa` con `registerType: "autoUpdate"` y `localStorage` como caché offline.
- La fecha valor del BCV debe formatearse en `America/Caracas` (UTC-4 fijo, sin DST), no en la timezone del dispositivo.

## Decisión de viabilidad: probe antes del parser

Antes de implementar el scrape directo se añade una ruta temporal `/api/debug/bcv` y se ejecuta con `wrangler dev --remote` (edge real). La ruta prueba:

1. `https://www.bcv.org.ve/`
2. `https://bcv.org.ve/`
3. `http://www.bcv.org.ve/` con `redirect: "manual"`

Registra `status`, `location`, `error.name`, `error.message`, `error.cause` y si el HTML contiene `id="dolar"`/`id="euro"`.

Resultado esperado:

- **HTTPS 200 con ambos nodos:** se implementa BCV directo + DolarApi fallback.
- **Solo otro hostname HTTPS funciona:** se usa ese hostname como `BCV_URL`.
- **HTTPS falla y HTTP 200 sin redirect:** se detiene la implementación y se consulta al humano; no se degrada a HTTP silenciosamente.
- **Todo falla o hay WAF:** no se implementa el scrape directo. Se conserva DolarApi y se aplican igualmente las mejoras de semántica de fecha valor y el drawer.

La ruta de debug es temporal: se elimina antes de cualquier commit y no se despliega a producción.

## Arquitectura del Worker

El Worker no conoce el frontend. Solo expone `GET /api/rates` y `GET /api/health` con el contrato actual.

```
worker/src/
  config.ts                 constantes de URLs, timeouts, ventanas y staleness
  types.ts                  RateSource, ParsedQuote, SourcedQuote, OfficialQuotes, Snapshot, RatesResponse...
  lib/http.ts               fetchJson + fetchText con timeout y validación básica
  lib/time.ts               ventana BCV y claves de fecha en America/Caracas
  lib/validate.ts           isValidRate, isRecord, toIso..., buildQuote
  sources/bcv.ts            parseBcvHtml + fetchOfficialBcv
  sources/dolarapi.ts       fetchOfficialDolarApi + fetchParallelDolarApi
  sources/criptoya.ts       fetchParallelCriptoYa
  services/official.ts      BCV primaria + DolarApi fallback por moneda
  services/rates.ts         snapshot, refresco diferencial, merge, respuesta
  kv/snapshot.ts            lectura/escritura/saneo del snapshot
  index.ts                  rutas Hono
```

### Flujo oficial

1. Leer snapshot.
2. Calcular `officialDue` con la ventana BCV:
   - Lun–Vie 14:00–20:00 Caracas y fecha valor no futura → 15 min.
   - Resto → 6 h.
3. Si `officialDue`, lanzar en paralelo `fetchOfficialBcv` y `fetchOfficialDolarApi`.
4. Preferir BCV por moneda; si BCV falta una moneda, usar DolarApi para esa moneda.
5. Etiquetar cada tasa con `source: "bcv"` o `"dolarapi"`.
6. Aplicar `fetchedAt = ahora` y `asOf = fecha valor reportada`.
7. Escribir KV solo si al menos una tasa vencida se actualizó con éxito.
8. Si todo falla, conservar el snapshot y responder con el último valor bueno (`stale` si corresponde).

### Flujo paralelo

Sin cambios: CriptoYa primaria, DolarApi paralelo como respaldo, refresco cada 120 s. El fallback y la preservación del último valor bueno se mantienen.

### Contrato `GET /api/rates`

La forma no cambia. Solo se amplía `source`:

```json
{
  "generatedAt": "2026-12-08T17:39:00.000Z",
  "base": "VES",
  "rates": {
    "officialUsd": {
      "ask": 936.9604,
      "bid": 936.9604,
      "mid": 936.9604,
      "asOf": "2026-12-08T04:00:00.000Z",
      "fetchedAt": "2026-12-08T17:35:00.000Z",
      "source": "bcv",
      "status": "fresh"
    },
    "officialEur": {
      "ask": 1017.39845034,
      "bid": 1017.39845034,
      "mid": 1017.39845034,
      "asOf": "2026-12-08T04:00:00.000Z",
      "fetchedAt": "2026-12-08T17:35:00.000Z",
      "source": "bcv",
      "status": "fresh"
    },
    "parallel": {
      "ask": 1091,
      "bid": 1093,
      "mid": 1092,
      "asOf": "2026-12-08T17:38:12.000Z",
      "fetchedAt": "2026-12-08T17:38:40.000Z",
      "source": "criptoya",
      "status": "fresh"
    }
  },
  "meta": { "cached": false, "degraded": false }
}
```

Semántica:

- `asOf` oficial = fecha valor del BCV o `fechaActualizacion` de DolarApi. No es el momento de la consulta.
- `fetchedAt` = momento en que el Worker obtuvo el dato. Gobierna `status`.
- `source` = `"bcv"`, `"dolarapi"` o `"criptoya"`.
- `status` sigue siendo frescura del pipeline, no vigencia legal de la tasa.
- El snapshot conserva `version: 1`; no hay migración porque la forma no cambia.

## Parser BCV

`parseBcvHtml(html)` es una función pura:

- Extrae USD de `id="dolar"` y EUR de `id="euro"`.
- Normaliza decimales venezolanos (`1.017,39845034` → `1017.39845034`) y admite también formato con punto decimal.
- Extrae `Fecha Valor` del `content` ISO del span (`2026-12-08T00:00:00-04:00` → `2026-12-08T04:00:00.000Z`).
- Devuelve `null` por moneda si no encuentra un valor válido; no lanza.
- Si faltan ambas monedas o el HTML es un challenge/WAF, el servicio usa DolarApi.

Se usa regex sobre HTML estático en lugar de `HTMLRewriter` para mantener el parser portable y testeable en Node. El fixture real vive en `worker/test/fixtures/`.

## Semántica de UI para tasas oficiales

- Oficial:
  - Fecha valor futura respecto a “hoy” en Caracas: `ya publicada · fecha valor 09/12`.
  - Fecha valor de hoy: `vigente hoy · fecha valor 08/12`.
  - Fecha valor pasada: `vigente · fecha valor 05/12`.
  - Sin fecha: `sin fecha valor`.
  - Prefijo de fuente: `BCV` o `DolarApi`.
  - `title`: fecha valor completa + momento de consulta.
- Paralelo:
  - `CriptoYa · hace 12 s` (o el fallback que corresponda).
- “Hoy” se toma de `generatedAt` del servidor, no del reloj del dispositivo.
- Toda fecha valor se formatea con `timeZone: "America/Caracas"`.

## Calculadora rápida

- Botón/icono de 44×44 en el header, junto a “Refrescar”.
- Drawer lateral en desktop (`min-width: 860px`) y bottom sheet en móvil.
- Convertidor: monto + tasa (`USD BCV`, `EUR BCV`, `Paralelo`) + dirección `Divisa → Bs` / `Bs → Divisa`.
- Usa `rates` ya hidratadas desde `localStorage`; no hace red ni persiste montos.
- Si una tasa no está disponible, la opción se deshabilita o el resultado muestra “Tasa no disponible”.
- Si no hay tasas guardadas, empty state claro.
- Montaje bajo demanda al abrir. Al cerrar, se espera `transitionend` de `transform` y se desmonta; hay un timeout de respaldo.
- Reabrir durante el cierre cancela el desmontaje.
- `inert` en el contenedor de la app mientras está abierto; `Escape`, backdrop y botón de cierre; foco devuelto al botón; scroll del body bloqueado.
- Sin autofocus en móvil para evitar que el teclado tape el bottom sheet; en desktop se puede enfocar el monto.
- Estado de la calculadora dentro del drawer para no re-renderizar el comparador en cada tecla.

## Approaches consideradas

- **A. Probe-first + BCV directo + DolarApi fallback (elegida).** Es la única forma de saber si el TLS de BCV es viable en Workers sin construir código muerto.
- **B. Fallback de transporte (HTTP o proxy) desde el inicio.** Añade inseguridad o dependencia de terceros; solo se considera si el probe demuestra que HTTPS falla y HTTP/proxy funciona.
- **C. Solo DolarApi + mejorar semántica.** Es el fallback si el scrape directo no es viable; no resuelve la ventana de 4 PM a medianoche, pero mejora la claridad.
- **D. Relay/VPS o API de scraping.** Contradice el minimalismo y añade infraestructura; fuera de alcance salvo decisión explícita.

## Riesgos

- **TLS/WAF de BCV:** riesgo principal; el probe decide.
- **Cambios de HTML del BCV:** regex + fixture + tests; fallback si no parsea.
- **Latencia del refresco oficial:** BCV y DolarApi en paralelo; timeout BCV 3 s. Si BCV cuelga, el request que dispara el refresco espera hasta el timeout.
- **KV eventualmente consistente:** varios isolates pueden repetir un refresco; el volumen es bajo y se acepta.
- **Zona horaria:** usar `America/Caracas` y `generatedAt`.
- **Fechas futuras:** no usar `formatRelativeAge` para oficial; el helper actual produce “hace unos segundos” con fechas futuras.
- **HTML de challenge con 200:** el parser devuelve null y se usa DolarApi.

## Criterios de aceptación

- `GET /api/rates` devuelve `source: "bcv"` y `asOf` con fecha valor cuando el scrape funciona.
- Si BCV falla, DolarApi cubre las monedas faltantes y el resto del contrato no cambia.
- Si ambas fuentes oficiales fallan, se conserva el último valor bueno y no se escribe KV por esa falla.
- La tarjeta oficial no muestra “hace X h”; el paralelo sí.
- Una fecha valor futura se muestra como “ya publicada”.
- La calculadora funciona offline con tasas de `localStorage`, abre/cierra con animación y no deja nodos tras cerrar.
- `worker` y `web` pasan tests, typecheck y build; la PWA sigue generando su service worker.

## Fuera de alcance

- Cron Trigger para refresco proactivo.
- Histórico, gráficas o promedios.
- Relay/VPS para saltar TLS.
- Sincronización de la calculadora entre dispositivos.
- Cambios en la fórmula de comparación.
