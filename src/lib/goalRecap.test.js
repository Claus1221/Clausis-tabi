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
  it('erreicht: Etappen ohne erlebtes Kapitel und ohne Szene fehlen, die eigene bleibt', () => {
    const p2 = [{ world: 'A' }, { type: 'chapter', id: 'c1' }, { world: 'B' }, { type: 'kana', id: 'k1' }, { type: 'chapter', id: 'c7' },
      { world: 'C' }, { type: 'chapter', id: 'c6' }, { type: 'goal', id: 'fuji' }]
    const p = { completedLessons: ['k1'], completedChapters: ['c1', 'c6'] }
    expect(goalRecap(p2, 'fuji', p)).toMatchObject({ reached: true, worlds: [{ world: 'A', sub: '' }, { world: 'C', sub: '' }] })
    // Noch gesperrt: der ganze Abschnitt als Vorschau.
    expect(goalRecap(p2, 'fuji', { completedChapters: ['c1'] }).worlds.map(w => w.world)).toEqual(['A', 'B', 'C'])
  })
  it('unbekanntes Ziel → null', () => {
    expect(goalRecap(path, 'nix', {})).toBe(null)
  })
})
