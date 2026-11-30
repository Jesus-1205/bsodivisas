# Frontend SPA (`web/`) — Diseño

**Fecha:** 2026-11-29
**Fase:** 2 (solo frontend en `web/`; `worker/` no se modifica)
**Decisión matemática aprobada:** `ask` como tasa paralela por defecto (`1084` en el ejemplo de contrato), con soporte opcional para sobrescribir tasas manualmente.

## Intención

`rate-comparator` permite decidir en segundos, en caja y desde el móvil frente al punto de venta, si conviene pagar en bolívares (tasa oficial BCV USD/EUR) o en divisas (USD/USDT). El frontend consume `GET /api/rates`, persiste el último snapshot válido en `localStorage` para operar sin señal y ejecuta todo el motor matemático en memoria de forma reactiva al escribir.

## Alcance

- SPA de pantalla única en `web/` con React 19, Vite 8 y TypeScript `strict`.
- Motor matemático puro en memoria y suite de pruebas unitarias e integración con Vitest.
- Persistencia offline de tasas en `localStorage` y estado explícito de frescura (`En vivo`, `Caché`, `Desactualizada`, `Offline · Guardado`, `Sin tasas`).
- PWA sencilla (`manifest.webmanifest`, iconos SVG y Service Worker de shell que excluye `/api/*`).
- Estética sobria monocromática en negro mate con grilla de puntos, `tabular-nums`, acento esmeralda para la opción ganadora y acento ámbar discreto para datos `stale`/offline/sobrescritos.

## Goals

- Decisión inmediata al teclear: ganador (`Bolívares`, `Divisas` o `Empate`), monto exacto a pagar y ahorro en USD y porcentaje.
- Tolerancia en caja: teclado decimal móvil (`inputMode="decimal"`), aceptación de coma o punto decimal y limpieza rápida.
- Comparación real entre dos precios del comercio (precio BCV vs. oferta alternativa en divisa, con o sin recargo/descuento) y sobrescritura puntual de tasas.
- Transparencia verificable: tarjetas con `officialUsd`, `officialEur` y `parallel` (`ask`, `bid`, `mid`, fuente y antigüedad) y `<details>` con la fórmula aplicada.
- Resiliencia sin señal: hidratación inmediata desde `localStorage`, refresco único al montar y botón manual de refresco sin polling automático.
- Instalación sencilla como PWA (`beforeinstallprompt` + guía de 2 pasos cuando el navegador no expone el prompt nativo).

## Non-goals

- Modificar `worker/` o el contrato de `GET /api/rates` y `GET /api/health`.
- Polling automático en segundo plano (`setInterval`).
- Gráficas históricas, múltiples pantallas, rutas o autenticación.
- Dependencias pesadas de UI o frameworks CSS externos.

## Anti-goals

- Mostrar `NaN`, `Infinity` o divisiones por cero ante montos vacíos, malformados o tasas `unavailable`.
- Parsear separadores ambiguos (como `"1.2.3"` o `"10,2.3"`) convirtiéndolos silenciosamente en montos 1000x mayores.
- Cachear `/api/rates` dentro del Service Worker ocultando la antigüedad real de `localStorage`.
- Bloquear la calculadora cuando falla la red si existe snapshot en `localStorage` o si el usuario ingresa tasas manuales.

## Constraints

- React 19, Vite 8, TypeScript `strict` (`"strict": true` en `web/tsconfig.app.json`).
- Sin dependencias nuevas de runtime; Vitest, `jsdom`, `@testing-library/react` y `@testing-library/jest-dom` solo como `devDependencies`.
- Sin `allowBuilds` nativos requeridos (`esbuild`, `sharp`, `workerd` están deshabilitados en `pnpm-workspace.yaml` para builds de postinstall; Vite usa lo ya instalado en el workspace).
- Contrato consumido desde `GET /api/rates`: `generatedAt`, `base: "VES"`, `rates.{officialUsd, officialEur, parallel}` con `{ ask, bid, mid, asOf, fetchedAt, source, status }` y `meta.{cached, degraded}`.

## Approaches consideradas

- **A. CSS custom tokens + PWA estática en `public/` + motor puro en TypeScript (elegida).** Cero dependencias de runtime nuevas, control exacto de la estética mate/dot-grid, cero conflictos con Vite 8 y máxima velocidad offline. Costo: escribir los estilos y el Service Worker mínimo a mano (~60 líneas).
- **B. Añadir Tailwind CSS v4 + `vite-plugin-pwa`.** Más rápido para layouts complejos, pero innecesario para una SPA de pantalla única y suma fricción de plugins en Vite 8.
- **C. Librería de componentes + estado global (Zustand).** Sobredimensionado para una pantalla sin rutas ni estado complejo compartido.

## Motor matemático y reglas de negocio

### Tasa paralela por defecto

- Se utiliza `parallel.ask` como tasa paralela por defecto (consistente con la definición del backend: costo de reponer/adquirir 1 USD/USDT en Bs).
- Si existe una sobrescritura manual positiva y finita para cualquiera de las tres tasas (`officialUsd`, `officialEur`, `parallel`), esa tasa reemplaza a la de la API en el cálculo y se indica visualmente.

### Bases de entrada (`BaseCurrency`)

1. **`USD_BCV` (por defecto):**
   - `vesToPay = amount * officialUsd`
   - `parallelCostUsd = vesToPay / parallel`
   - `divisaCostUsd = altDivisaUsd ?? amount`
2. **`EUR_BCV`:**
   - `vesToPay = amount * officialEur`
   - `parallelCostUsd = vesToPay / parallel`
   - `divisaCostUsd = altDivisaUsd ?? amount` *(si no se ingresa oferta alternativa en USD, se compara frente al mismo valor nominal en USD 1:1 y se aclara en el desglose).*
3. **`VES` (`Bs`):**
   - `vesToPay = amount`
   - `parallelCostUsd = amount / parallel`
   - `divisaCostUsd = altDivisaUsd ?? (amount / officialUsd)` *(si no se ingresa oferta en divisa, se compara el costo real en paralelo frente al equivalente USD a tasa BCV).*

### Veredicto y ahorros

- Diferencia: `diff = divisaCostUsd - parallelCostUsd`.
- Umbral de empate: si `Math.abs(diff) < 0.005` (menos de medio centavo), `winner = "empate"`, `savingsUsd = 0`, `savingsPercent = 0`.
- Si `diff >= 0.005`: `winner = "bolivares"` (pagar en Bs cuesta menos USD equivalentes).
- Si `diff <= -0.005`: `winner = "divisas"` (pagar en divisa cuesta menos).
- `savingsUsd = Math.abs(diff)`
- `maxCostUsd = Math.max(divisaCostUsd, parallelCostUsd)`
- `savingsPercent = maxCostUsd > 0 ? (savingsUsd / maxCostUsd) * 100 : 0`

### Casos de prueba con `officialUsd = 926.3592` y `parallel.ask = 1084` (más parametrización con `1086.1505`)

- **Caso 1 (`$100` USD BCV sin oferta alternativa):** `vesToPay = 92635.92`, `parallelCostUsd = 85.45749...`, `divisaCostUsd = 100` -> `bolivares`, ahorro `$14.54` (`14.5%`). (Con `1086.1505`: `$85.29`, ahorro `$14.71`, `14.7%`).
- **Caso 2 (`$24` USD BCV vs. `$20` en divisa):** `vesToPay = 22232.6208`, `parallelCostUsd = 20.50979...`, `divisaCostUsd = 20` -> `divisas`, ahorro `$0.51` (`2.5%`). (Con `1086.1505`: `$20.47`, ahorro `$0.47`, `2.3%`).
- **Caso 3 (`$45` USD BCV vs. `$40` en divisa):** `vesToPay = 41686.164`, `parallelCostUsd = 38.45587...`, `divisaCostUsd = 40` -> `bolivares`, ahorro `$1.54` (`3.9%`). (Con `1086.1505`: `$38.38`, ahorro `$1.62`, `4.0%`).
- **Caso 4 (entradas borde):** vacío, `"0"`, `"-5"`, `"abc"`, `"1.2.3"`, `NaN`, `Infinity`, o tasa requerida `unavailable`/`null` sin override -> estado explícito (`empty`, `invalid_input` o `unavailable`), nunca `NaN` ni `Infinity`.

## Persistencia offline y estados de datos

- Key en `localStorage`: `"rate-comparator:rates:v1"`.
- Estructura guardada: `{ version: 1, savedAt: string, response: RatesResponse }`.
- Al iniciar la app:
  1. Hidrata inmediatamente desde `localStorage` si hay un snapshot válido (render instantáneo sin pantalla en blanco).
  2. Ejecuta un único `GET /api/rates` (sin intervalos en segundo plano).
  3. En respuesta `200` válida: guarda en `localStorage` y actualiza estado a `"live"` (si `!meta.cached && !meta.degraded`), `"cached"` (si `meta.cached && !meta.degraded`) o `"degraded"` (si `meta.degraded`).
  4. En error de red, `503` o payload inválido: conserva el último snapshot de `localStorage` en estado `"offline"` (ámbar) indicando su antigüedad; si tampoco hay respaldo local, pasa a `"error"` permitiendo aún usar tasas manuales.
- Concurrencia: cada refresco cancela cualquier petición previa con `AbortController` y valida un identificador de secuencia para ignorar respuestas tardías.

## Layout vertical y estética (`web/`)

1. **Header:** Marca (`Rate Comparator`) + pill de estado (`En vivo`, `Caché`, `Parcial`, `Offline · Guardado`, `Sin datos`) + botón manual de refresco.
2. **Bloque de entrada:** Selector de base (`USD BCV`, `EUR BCV`, `Bs`), input numérico principal grande (`inputMode="decimal"`, limpieza rápida), campo opcional para oferta alternativa en divisa (`$`) y toggle discreto para sobrescribir tasas puntuales con botón de restablecer.
3. **Tarjeta de veredicto:** Opción recomendada resaltada en esmeralda, monto exacto a entregar en la moneda elegida, comparación equivalente en USD y ahorro estimado en USD y `%`.
4. **Tasas referenciales y transparencia:** Lectura de `officialUsd`, `officialEur` y `parallel` (`ask`, `bid`, `mid`, fuente y antigüedad relativa) + `<details>` colapsable con la fórmula exacta y los valores activos.
5. **Footer minimalista:** Botón discreto de instalación PWA (`beforeinstallprompt` + guía de 2 pasos si el navegador no expone el prompt) + firma `Hecho por Jesús Blanco` + enlace a GitHub.
