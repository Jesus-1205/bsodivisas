import { Hono } from "hono";

export interface Env {
  RATES_KV: KVNamespace;
}

const app = new Hono<{ Bindings: Env }>();

app.get("/api/health", (c) => c.json({ ok: true }));

export default app;