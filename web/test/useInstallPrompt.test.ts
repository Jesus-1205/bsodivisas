import { describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import { useInstallPrompt } from "../src/hooks/useInstallPrompt";

describe("useInstallPrompt", () => {
  it("detecta entorno manual por defecto", () => {
    const { result } = renderHook(() => useInstallPrompt());
    expect(result.current.platformHint).toBe("manual");
  });
});
