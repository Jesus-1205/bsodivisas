import { describe, expect, it } from "vitest";
import { SNAPSHOT_KEY, SNAPSHOT_TTL_SECONDS } from "../src/config";
import { emptySnapshot, readSnapshot, writeSnapshot } from "../src/kv/snapshot";
import type { KVStore, Snapshot } from "../src/types";

const NOW = "2026-11-29T20:00:00.000Z";

function memoryKv(initial: unknown = null) {
  const state = {
    stored: initial,
    puts: 0,
    lastKey: "",
    lastOptions: undefined as { expirationTtl?: number } | undefined,
  };
  const kv: KVStore = {
    async get() {
      return state.stored;
    },
    async put(key, value, options) {
      state.puts += 1;
      state.lastKey = key;
      state.lastOptions = options;
      state.stored = JSON.parse(value);
    },
  };
  return { kv, state };
}

describe("snapshot", () => {
  it("hace roundtrip de un snapshot", async () => {
    const { kv } = memoryKv();
    const snapshot: Snapshot = emptySnapshot(NOW);
    snapshot.rates.parallel = {
      ask: 1084,
      bid: 1087,
      mid: 1085.5,
      asOf: NOW,
      fetchedAt: NOW,
      source: "criptoya",
    };

    await expect(writeSnapshot(kv, snapshot)).resolves.toBe(true);
    await expect(readSnapshot(kv, NOW)).resolves.toEqual(snapshot);
  });

  it("devuelve un snapshot vacío si no hay valor o la versión no coincide", async () => {
    const { kv } = memoryKv({ version: 2, rates: {} });
    const snapshot = await readSnapshot(kv, NOW);
    expect(snapshot.rates.officialUsd.ask).toBeNull();
    expect(snapshot.rates.parallel.ask).toBeNull();
  });

  it("sanea números inválidos y recalcula mid", async () => {
    const { kv } = memoryKv({
      version: 1,
      savedAt: NOW,
      rates: {
        officialUsd: { ask: "926", bid: 926, mid: 926, asOf: null, fetchedAt: NOW, source: "dolarapi" },
        officialEur: { ask: 1016.86, bid: 1016.86, mid: 999, asOf: NOW, fetchedAt: NOW, source: "dolarapi" },
        parallel: { ask: 1084, bid: 1087, mid: 1, asOf: NOW, fetchedAt: NOW, source: "criptoya" },
      },
    });

    const snapshot = await readSnapshot(kv, NOW);
    expect(snapshot.rates.officialUsd.ask).toBeNull();
    expect(snapshot.rates.officialEur.mid).toBe(1016.86);
    expect(snapshot.rates.parallel.mid).toBe(1085.5);
  });

  it("escribe con la key y el TTL configurados", async () => {
    const { kv, state } = memoryKv();
    await writeSnapshot(kv, emptySnapshot(NOW));
    expect(state.lastKey).toBe(SNAPSHOT_KEY);
    expect(state.lastOptions).toEqual({ expirationTtl: SNAPSHOT_TTL_SECONDS });
  });

  it("devuelve un snapshot vacío si la lectura de KV falla", async () => {
    const kv: KVStore = {
      async get() {
        throw new Error("kv down");
      },
      async put() {},
    };
    await expect(readSnapshot(kv, NOW)).resolves.toEqual(emptySnapshot(NOW));
  });

  it("devuelve false si la escritura de KV falla", async () => {
    const kv: KVStore = {
      async get() {
        return null;
      },
      async put() {
        throw new Error("kv down");
      },
    };
    await expect(writeSnapshot(kv, emptySnapshot(NOW))).resolves.toBe(false);
  });
});
