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
    // 2026-12-09T04:00Z = 09/12 00:00 Caracas; 03:00Z sigue siendo 08/12 en Caracas
    expect(
      getOfficialVigencia("2026-12-09T04:00:00.000Z", "2026-12-09T03:00:00.000Z"),
    ).toBe("ya-publicada");
    // 05:00Z = 09/12 01:00 Caracas, así que la fecha valor 09/12 ya es "de hoy"
    expect(
      getOfficialVigencia("2026-12-09T04:00:00.000Z", "2026-12-09T05:00:00.000Z"),
    ).toBe("vigente-hoy");
  });
});

describe("formatOfficialMeta", () => {
  it("incluye fuente, vigencia y fecha valor corta", () => {
    expect(
      formatOfficialMeta({
        source: "dolarapi",
        asOf: "2026-12-08T04:00:00.000Z",
        referenceIso: REF,
      }),
    ).toBe("DolarApi · vigente hoy · fecha valor 08/12");

    expect(
      formatOfficialMeta({
        source: "dolarapi",
        asOf: "2026-12-09T04:00:00.000Z",
        referenceIso: REF,
      }),
    ).toBe("DolarApi · ya publicada · fecha valor 09/12");
  });

  it("no inventa una fecha si falta", () => {
    expect(
      formatOfficialMeta({ source: "dolarapi", asOf: null, referenceIso: REF }),
    ).toBe("DolarApi · sin fecha valor");
  });
});
