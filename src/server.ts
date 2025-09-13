import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { cors } from "hono/cors";
import { startQuest, judgeAct, sessionStore, type Theme } from "./game.js";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { serveStatic } from "hono/serve-static";

const app = new Hono();

app.use("/*", cors());

app.get("/api/health", (c) => c.json({ status: "ok", service: "vibing", provider: process.env.ANTHROPIC_API_KEY ? "anthropic" : process.env.OPENAI_API_KEY ? "openai" : "none" }));

app.post("/api/game/start", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const theme = (body?.theme as Theme) || undefined;
  const difficulty = typeof body?.difficulty === "number" ? body.difficulty : undefined;
  const session = await startQuest(theme, difficulty);
  return c.json({ sessionId: session.id, quest: session.quest });
});

app.post("/api/game/act", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const sid: string = body?.sessionId;
  const msg: string = body?.message || "";
  if (!sid || !sessionStore.has(sid)) return c.json({ error: "invalid sessionId" }, 400);
  if (!msg) return c.json({ error: "message required" }, 400);
  const session = sessionStore.get(sid)!;
  if (session.done) return c.json({ error: "session finished", result: { score: session.score, badges: session.badges, summary: session.summary } }, 400);
  const resp = await judgeAct(session, msg);
  return c.json(resp);
});

// Minimal static UI
// Static: prefer web/dist if available, else public
app.get('/assets/*', serveStatic({ root: join(process.cwd(), 'web', 'dist') }))
app.get("/", async (c) => {
  const webIndex = join(process.cwd(), "web", "dist", "index.html");
  const pubIndex = join(process.cwd(), "public", "index.html");
  let html: string | null = null;
  try { await stat(webIndex); html = await readFile(webIndex, 'utf8'); } catch {}
  if (!html) { try { await stat(pubIndex); html = await readFile(pubIndex, 'utf8'); } catch {} }
  if (html) return c.html(html);
  return c.text("Vibing server running. POST /api/game/start to begin.");
});

app.get("/*", async (c) => c.redirect("/"));

const port = Number(process.env.PORT || 8787);
console.log(`Vibing listening on http://localhost:${port}`);
serve({ fetch: app.fetch, port });
