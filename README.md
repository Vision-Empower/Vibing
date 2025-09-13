## Vibing — Agentic AI Quest Game

Cloud-only agentic game (no local execution), simple one-quest loop you can finish in ~15–20 minutes.

- Start a quest: goal + submit format + rubric + move limit (default 5)
- Act up to 5 times: send ideas/diffs/reviews
- Submit: judge scores 0–100, awards a badge, and summary feedback

### Quick Start

```
# 1) Install deps
npm install

# 2) Set at least one provider key
# Prefer Anthropic for best game experience
export ANTHROPIC_API_KEY=sk-ant-...
# or
# export OPENAI_API_KEY=sk-...

# 3) Dev mode
npm run dev
# open http://localhost:8787

# 4) Prod build
npm run build && npm start
```

.env example: see `.env.example`.

### API

- POST `/api/game/start` → `{ sessionId, quest }`
  - body: `{ theme?: "refactor"|"algorithm"|"review", difficulty?: 1..5 }`
- POST `/api/game/act` → judge feedback
  - body: `{ sessionId, message }`
  - response on final: `{ done: true, result: { score, badges[], summary } }`

### Design

- No local execution; all judging is LLM-based (Anthropic/OpenAI).
- If no key present, falls back to basic rule-based feedback (still playable).
- In-memory session store for MVP; replace with DB for persistence.

### License
MIT

