# Resultados de probe BCV · Gate Cloudflare Workers TLS

**Fecha de ejecución:** 2026-12-08
**Operador:** jesus1205@fedora · confirmación interactiva (OpenCode)

## Comando y contexto

Gate ejecutado para validar si un Cloudflare Worker puede scrapear el HTML de https://www.bcv.org.ve/ en vivo, como requiere el plan para tomar BCV como fuente primaria. Esto es bloqueo técnico, no de código.

__Comando Workers dev__:

```
pnpm --filter rate-comparator-worker exec wrangler dev --remote --config worker/wrangler.probe.jsonc
```

__Consulta:
```
curl -sS http://localhost:8787/api/debug/bcv | tee /tmp/bcv-probe.json | jq .
```

__Resultado (copiado textualmente):__

```
{
  "now": "2026-12-08T18:54:14.474Z",
  "results": [
    {
      "url": "https://www.bcv.org.ve/",
      "status": 526,
      "location": null,
      "ms": 308,
      "bytes": 16,
      "hasDolar": false,
      "hasEuro": false,
      "hasFechaValor": false
    },
    {
      "url": "https://bcv.org.ve/",
      "status": 526,
      "location": null,
      "ms": 440,
      "bytes": 16,
      "hasDolar": false,
      "hasEuro": false,
      "hasFechaValor": false
    },
    {
      "url": "http://www.bcv.org.ve/",
      "status": 301,
      "location": "https://www.bcv.org.ve:443/",
      "ms": 186,
      "bytes": 98,
      "hasDolar": false,
      "hasEuro": false,
      "hasFechaValor": false
    }
  ]
}
```

## Tabla resumen

| url                     | status | bytes | redirige | tiene "dolar" | tiene "euro" | tiene "Fecha Valor" |
|-------------------------|--------|-------|----------|---------------|--------------|---------------------|
| https://www.bcv.org.ve/ | 526    | 16    | no       | no            | no           | no                  |
| https://bcv.org.ve/     | 526    | 16    | no       | no            | no           | no                  |
| http://www.bcv.org.ve/  | 301    | 98    | sí       | no            | no           | no                  |

## Decisión y variante aplicable

- **Resultado:** `blocked`. Ningún endpoint HTTPS responde correctamente por TLS/Cloudflare 526 (invalid SSL), HTTP sólo redirige a HTTPS.
- **Imposible scrapear BCV directo desde Workers (manifestación Known Issue de TLS handshake y cadena incompleta en bcv.org.ve).**
- No se detectó WAF/challenge explícito, pero el efecto es idéntico: sin acceso al HTML real, fallback obligatorio.

### **Variante de plan ejecutada:**

- **No se implementa el scraper ni fetch a BCV en Worker.**
- Se mantiene DolarApi oficial como fuente primaria de USD/EUR (`asOf = fechaActualizacion`).
- Las tasks 7–13 del plan siguen **idénticas**.
- La lógica de UI de vigencia/fecha, quick calculator offline, PWA/UI, etc, NO dependen del scrape y deben ejecutarse igual.
- Si BCV arregla su TLS publicamente y la probe da 200+con datos, actualizar este comprobante y reactivar las tasks BCV.
