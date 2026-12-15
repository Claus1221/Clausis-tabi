import { describe, it, expect } from 'vitest'
import { goalRecap } from './goalRecap.js'
import { sentencesForStation } from './sentences.js'

const path = [
  { world: 'A', sub: 'Erste Schritte' }, { type: 'kana', id: 'h1' }, { type: 'chapter', id: 'c1' }, { type: 'dialog', id: 'd1' },
  { type: 'talk', id: 't-d1', optional: true }, { type: 'goal', id: 'fuji' },
  { world: 'B' }, { type: 'chapter', id: 'c7' }, { type: 'goal', id: 'z2' },
]

describe('goalRecap', () => {
  it('erreicht: Welten, Kapitel mit Sternen, Szenen, Sätze der erledigten Stationen', () => {
    const p = { completedLessons: ['h1'], completedChapters: ['c1'], completedDialogs: ['d1'] }
    const r = goalRecap(path, 'fuji', p, id => (id === 'c1' ? 3 : 0))
    expect(r.reached).toBe(true)
    expect(r.worlds).toEqual([{ world: 'A', sub: 'Erste Schritte' }])
    expect(r.chapters).toEqual([{ id: 'c1', title: 'Ankunft in Japan', stars: 3 }])
    expect(r.scenes.map(s => s.id)).toEqual(['d1'])
    const n = ['h1', 'c1', 'd1'].reduce((a, id) => a + sentencesForStation(id).length, 0)
    expect(r.sentences).toBe(n)
    expect(r.missing).toEqual([])
  })
  it('gesperrt: fehlende Pflicht-Stationen (optionale nicht)', () => {
    const r = goalRecap(path, 'fuji', { completedLessons: ['h1'] })
    expect(r.reached).toBe(false)
    expect(r.missing).toEqual(['Ankunft in Japan', 'Begrüßung'])
  })
  it('zweites Ziel: nur der Abschnitt seit dem vorigen Ziel', () => {
    const r = goalRecap(path, 'z2', { completedChapters: ['c7'] })
    expect(r.worlds).toEqual([{ world: 'B', sub: '' }])
    expect(r.chapters.map(c => c.id)).toEqual(['c7'])
    expect(r.reached).toBe(true)
  })
  it('unbekanntes Ziel → null', () => {
    expect(goalRecap(path, 'nix', {})).toBe(null)
  })
})
