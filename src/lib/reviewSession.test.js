import { describe, it, expect } from 'vitest'
import { startSession, rateCard, currentCard, isFinished, addCards } from './reviewSession.js'

// Spielt eine Folge von Bewertungen durch und sammelt, was in den Plan geschrieben würde.
function play(s, qualities) {
  const writes = []
  for (const q of qualities) {
    const r = rateCard(s, q)
    if (r.review) writes.push(r.review)
    s = r.state
  }
  return { s, writes }
}

describe('reviewSession', () => {
  it('Start: Warteschlange = Stapel ohne Doppelte, erste Karte vorn', () => {
    const s = startSession(['a', 'b', 'a'], ['a', 'b'])
    expect(s.queue).toEqual(['a', 'b'])
    expect(s.total).toBe(2)
    expect(currentCard(s)).toBe('a')
    expect(isFinished(s)).toBe(false)
  })
  it('„Nochmal“ legt die Karte ans Ende und schreibt sofort (einmal)', () => {
    const { s, writes } = play(startSession(['a', 'b'], ['a', 'b']), [1])
    expect(s.queue).toEqual(['b', 'a'])
    expect(s.repeats).toEqual(['a'])
    expect(s.lapses).toBe(1)
    expect(writes).toEqual([{ key: 'a', quality: 1 }])
  })
  it('jede Karte höchstens einmal in den Plan, mit ihrer ERSTEN Bewertung', () => {
    const { s, writes } = play(startSession(['a', 'b'], ['a', 'b']), [1, 4, 4])
    expect(isFinished(s)).toBe(true)
    expect(writes).toEqual([{ key: 'a', quality: 1 }, { key: 'b', quality: 4 }])
    expect(s.rated).toEqual(['a', 'b'])
    expect(s.passed).toBe(2)
  })
  it('nicht fällige Karten (Fleiß) bewegen den Plan nicht', () => {
    const { writes, s } = play(startSession(['a', 'b'], ['b']), [4, 4])
    expect(writes).toEqual([{ key: 'b', quality: 4 }])
    expect(s.rated).toEqual(['b'])
  })
  it('nach dem Ende ändert eine Bewertung nichts', () => {
    const { s } = play(startSession(['a'], ['a']), [4])
    const r = rateCard(s, 4)
    expect(r.state).toBe(s)
    expect(r.review).toBeNull()
  })
  it('addCards legt nach („10 weitere“), ohne schon bewertete oder wartende Karten', () => {
    const { s } = play(startSession(['a', 'b'], ['a', 'b']), [4])
    const more = addCards(s, ['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd'])
    expect(more.queue).toEqual(['b', 'c', 'd'])
    expect(more.total).toBe(4)
    expect(more.pending).toEqual(['b', 'c', 'd'])
    const { writes } = play(more, [4, 4, 4])
    expect(writes.map(w => w.key)).toEqual(['b', 'c', 'd'])
  })
  it('addCards nach dem Ende macht die Sitzung wieder offen', () => {
    const { s } = play(startSession(['a'], ['a']), [4])
    expect(isFinished(s)).toBe(true)
    const more = addCards(s, ['x'], ['x'])
    expect(isFinished(more)).toBe(false)
    expect(currentCard(more)).toBe('x')
  })
})
