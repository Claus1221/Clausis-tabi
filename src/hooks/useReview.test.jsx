import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import { createReviewGate, passReviewGate, useReview } from './useReview.js'
import { ProgressCtx } from '../state/ProgressContext.js'
import { startSession, rateCard } from '../lib/reviewSession.js'

// „Nur fällige Karten bewegen den Plan“ – die eine Regel aller Karteikarten-Übungen.

describe('passReviewGate (reiner Kern)', () => {
  it('fällig → darf bewegen; nicht fällig → nicht', () => {
    const g = createReviewGate(['山', '川'])
    expect(passReviewGate(g, '山')).toBe(true)
    expect(passReviewGate(g, '空')).toBe(false)
  })
  it('zweite Bewertung derselben Karte in der Übung → nicht erneut', () => {
    const g = createReviewGate(['山'])
    expect(passReviewGate(g, '山')).toBe(true)
    expect(passReviewGate(g, '山')).toBe(false)
  })
  it('wasDue übersteuert den Schnappschuss (Wiederholung: Entscheidung der Sitzung)', () => {
    const g = createReviewGate()
    expect(passReviewGate(g, '山', { wasDue: false })).toBe(false)
    expect(passReviewGate(g, '山', { wasDue: true })).toBe(true)
    expect(passReviewGate(g, '山', { wasDue: true })).toBe(false) // auch dann nur einmal
  })
})

// Der Hook im Rendern: Bewertungen laufen während des (einzigen) Server-Renders, die
// Aufrufe von reviewCard werden mitgeschrieben.
function runHook(dueKeys, ratings) {
  const calls = []
  const results = []
  function Probe() {
    const r = useReview(dueKeys)
    for (const [key, q, opts] of ratings) results.push(r.rate(key, q, opts))
    return null
  }
  renderToString(
    <ProgressCtx.Provider value={{ reviewCard: (k, q) => calls.push([k, q]) }}>
      <Probe />
    </ProgressCtx.Provider>,
  )
  return { calls, results }
}

describe('useReview', () => {
  it('fällig → reviewCard; nicht fällig → nicht; zweite Bewertung → nicht erneut', () => {
    const { calls, results } = runHook(['山', '川'], [['山', 4], ['空', 4], ['山', 1], ['川', 1]])
    expect(calls).toEqual([['山', 4], ['川', 1]])
    expect(results).toEqual([true, false, false, true])
  })
  it('dueKeys als Funktion: einmal ausgewertet (Schnappschuss beim Start)', () => {
    let n = 0
    const { calls } = runHook(() => { n++; return ['山'] }, [['山', 5]])
    expect(calls).toEqual([['山', 5]])
    expect(n).toBe(1)
  })
  it('mit der Sitzung der Wiederholung: nur die erste Bewertung einer fälligen Karte geht in den Plan', () => {
    // Stapel 山 (fällig), 空 (nicht fällig, z. B. Fleiß-Anteil); 山 erst „Nochmal“, dann „Gut“.
    let s = startSession(['山', '空'], ['山'])
    const ratings = []
    for (const q of [1, 4, 4]) {
      const key = s.queue[0]
      const { state, review } = rateCard(s, q)
      ratings.push([key, q, { wasDue: !!review }])
      s = state
    }
    const { calls } = runHook(undefined, ratings)
    expect(calls).toEqual([['山', 1]])
  })
})
