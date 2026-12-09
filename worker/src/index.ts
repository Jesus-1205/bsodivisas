import { Hono } from "hono";
import { cors } from "hono/cors";
import { createRatesService } from "./services/rates";
import type { KVStore } from "./types";

export interface Env {
  RATES_KV: KVStore;
}

export interface AppDeps {
  fetchFn?: typeof fetch;
  now?: () => number;
}

export function createApp(deps: AppDeps = {}) {
  const rates = createRatesService();
  const app = new Hono<{ Bindings: Env }>();

  app.use(
    "*",
    cors({
      origin: "*",
      allowMethods: ["GET"],
      maxAge: 86400,
    }),
  );

  app.get("/api/health", (c) => c.json({ ok: true }));

  app.get("/api/rates", async (c) => {
    const result = await rates.getRates({
      kv: c.env.RATES_KV,
      fetchFn: deps.fetchFn,
      now: deps.now,
    });

    c.header("Cache-Control", "no-store");
    if (!result.ok) {
      c.header("Retry-After", "30");
      return c.json(result.body, 503);
    }
    return c.json(result.body);
  });

  return app;
}

export default createApp();
