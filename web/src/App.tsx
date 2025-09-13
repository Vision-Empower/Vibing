import React, { useEffect, useMemo, useState } from 'react'

type Quest = {
  title: string
  goal: string
  submit_format: string
  move_limit: number
  difficulty: number
}

type StartResp = { sessionId: string; quest: Quest }
type JudgeResp = {
  judge?: { feedback: string; next_hint?: string; allow_submit?: boolean; final_score?: number; summary?: string; badges?: string[] }
  moves_left?: number
  done?: boolean
  result?: { score: number; badges: string[]; summary?: string }
  error?: string
}

const api = {
  start: async (theme: string) => {
    const r = await fetch('/api/game/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ theme }) })
    if (!r.ok) throw new Error('Failed to start')
    return (await r.json()) as StartResp
  },
  act: async (sessionId: string, message: string) => {
    const r = await fetch('/api/game/act', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId, message }) })
    return (await r.json()) as JudgeResp
  },
  health: async () => {
    try {
      const r = await fetch('/api/health')
      return r.ok ? r.json() : null
    } catch {
      return null
    }
  }
}

export default function App() {
  const [theme, setTheme] = useState<'refactor' | 'algorithm' | 'review'>('refactor')
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [quest, setQuest] = useState<Quest | null>(null)
  const [log, setLog] = useState<string[]>([])
  const [text, setText] = useState('')
  const [movesLeft, setMovesLeft] = useState<number | null>(null)
  const [health, setHealth] = useState<any>(null)

  useEffect(() => { api.health().then(setHealth) }, [])

  const canSubmit = useMemo(() => movesLeft === 0 || (log[log.length - 1] || '').includes('[allow submit]'), [movesLeft, log])

  const start = async () => {
    try {
      const s = await api.start(theme)
      setSessionId(s.sessionId)
      setQuest(s.quest)
      setLog([`Quest: ${s.quest.title}`, `Goal: ${s.quest.goal}`, `Submit: ${s.quest.submit_format}`, `Moves: ${s.quest.move_limit}`])
      setMovesLeft(s.quest.move_limit)
      setText('')
    } catch (e: any) {
      setLog((l) => [...l, `Error: ${e.message}`])
    }
  }

  const act = async (msg: string) => {
    if (!sessionId || !msg.trim()) return
    const resp = await api.act(sessionId, msg.trim())
    if (resp.error) {
      setLog((l) => [...l, `[Error] ${resp.error}`])
      return
    }
    if (resp.judge) {
      const rows = [
        `[Feedback] ${resp.judge.feedback}`,
        resp.judge.next_hint ? `[Hint] ${resp.judge.next_hint}` : null,
        resp.judge.badges && resp.judge.badges.length ? `[Badges] ${resp.judge.badges.join(', ')}` : null
      ].filter(Boolean) as string[]
      setLog((l) => [...l, ...rows])
    }
    if (typeof resp.moves_left === 'number') setMovesLeft(resp.moves_left)
    if (resp.done && resp.result) {
      setLog((l) => [...l, `[Done] Score: ${resp.result.score}, Badges: ${resp.result.badges.join(', ')}`, resp.result.summary || ''])
    }
  }

  const submit = async () => { await act('提交') }

  return (
    <div style={{ padding: 20, fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' }}>
      <h2>Vibing — Agentic AI Quest</h2>
      <div style={{ marginBottom: 12, color: '#555' }}>
        Provider: {health?.provider || 'unknown'} | Health: {health?.status || 'n/a'}
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
        <select value={theme} onChange={(e) => setTheme(e.target.value as any)}>
          <option value="refactor">Refactor</option>
          <option value="algorithm">Algorithm</option>
          <option value="review">Review</option>
        </select>
        <button onClick={start}>Start</button>
        {typeof movesLeft === 'number' && <span>Moves left: {movesLeft}</span>}
      </div>

      {quest && (
        <div style={{ padding: 12, border: '1px solid #eee', borderRadius: 8, marginBottom: 12 }}>
          <div><b>{quest.title}</b></div>
          <div>Goal: {quest.goal}</div>
          <div>Submit: {quest.submit_format}</div>
        </div>
      )}

      <textarea style={{ width: '100%', height: 120 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Your move (ideas/diff/review), or click Submit to finish"/>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button onClick={() => { act(text); setText('') }}>Send</button>
        <button onClick={submit} disabled={!canSubmit}>Submit</button>
      </div>

      <h3>Feedback</h3>
      <div style={{ whiteSpace: 'pre-wrap', padding: 12, border: '1px solid #eee', borderRadius: 8, minHeight: 160 }}>
        {log.join('\n')}
      </div>
    </div>
  )
}

