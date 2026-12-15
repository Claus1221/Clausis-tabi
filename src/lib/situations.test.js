import { describe, it, expect } from 'vitest'
import { situationWorlds } from './situations.js'
import { stationStates, PLAYABLE_STATES } from './path.js'
import { PATH } from '../data/path.js'
import c20 from '../../test/fixtures/progress-c20.json'

// Kleiner Pfad: die Freischaltung soll genau stationStates folgen.
const W1 = { world: 'Eins', sub: 'a' }
const W2 = { world: 'Zwei', sub: 'b' }
const P = [W1, { type: 'kana', id: 'h1' }, { type: 'dialog', id: 'd1' },
  W2, { type: 'kana', id: 'h2' }, { type: 'dialog', id: 'd2' }, { type: 'dialog', id: 'd3' }]
const scenes = (progress, path = P) => Object.fromEntries(situationWorlds(progress, path).flatMap(w => w.scenes).map(s => [s.id, s]))

describe('situationWorlds – Freischaltung nach den Pfadzuständen der Reise', () => {
  it("'current' spielbar, 'locked' nicht", () => {
    const s = scenes({ completedLessons: ['h1'] })
    expect(s.d1).toMatchObject({ state: 'current', playable: true, done: false })
    expect(s.d2).toMatchObject({ state: 'locked', playable: false })
    expect(s.d3).toMatchObject({ state: 'locked', playable: false })
  })
  it("'done' und 'open' (vor dem Stand nachholbar) spielbar", () => {
    const s = scenes({ completedLessons: ['h1', 'h2'], completedDialogs: ['d2'] })
    expect(s.d1).toMatchObject({ state: 'open', playable: true })
    expect(s.d2).toMatchObject({ state: 'done', playable: true, done: true })
    expect(s.d3).toMatchObject({ state: 'current', playable: true })
  })
  it('gruppiert nach Welt in Pfad-Reihenfolge, Welten ohne Szene fallen weg', () => {
    const w = situationWorlds({}, [{ world: 'Leer' }, { type: 'kana', id: 'h1' }, ...P])
    expect(w.map(x => x.world)).toEqual(['Eins', 'Zwei'])
    expect(w[1].scenes.map(x => x.id)).toEqual(['d2', 'd3'])
  })
  it('echter Pfad, Stand c20: spielbar genau dann, wenn stationStates spielbar sagt', () => {
    const states = stationStates(PATH, c20)
    const stateOf = id => states[PATH.findIndex(n => n.type === 'dialog' && n.id === id)]
    const all = situationWorlds(c20).flatMap(w => w.scenes)
    expect(all.length).toBe(PATH.filter(n => n.type === 'dialog').length)
    for (const s of all) expect(s.playable).toBe(PLAYABLE_STATES.has(stateOf(s.id)))
    // Wiederholungs-Szenen laufen mit
    expect(all.find(s => s.id === 'dr1')).toMatchObject({ playable: true, done: true })
    expect(all.find(s => s.node.review)).toBeTruthy()
  })
  it('freies Gespräch: talkOpen erst nach gemeisterter Szene, talkDone aus completedTalks', () => {
    const all = situationWorlds(c20).flatMap(w => w.scenes)
    const d2 = all.find(s => s.id === 'd2')
    expect(d2.talk).toBeTruthy()
    expect(d2).toMatchObject({ talkOpen: true, talkDone: true })
    const fresh = situationWorlds({}).flatMap(w => w.scenes).find(s => s.id === 'd2')
    expect(fresh).toMatchObject({ talkOpen: false, talkDone: false, playable: false })
  })
})
