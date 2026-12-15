import { describe, it, expect } from 'vitest'
import { canDoList, worldOfStation, worldOfKana } from './canDo.js'
import { PATH } from '../data/path.js'
import c20 from '../../test/fixtures/progress-c20.json'

const TODAY = '2026-12-15'
const W1 = { world: 'Eins', sub: 'a' }
const W2 = { world: 'Zwei', sub: 'b' }
const W3 = { world: 'Drei', sub: 'c' }
const P = [W1, { type: 'kana', id: 'h1' }, { type: 'kana', id: 'h2' },
  W2, { type: 'kana', id: 'h3' }, { type: 'dialog', id: 'd1' }, { type: 'talk', id: 't-d1', optional: true },
  W3, { type: 'kana', id: 'h4' }]

describe('canDoList – Kann-Liste nach Welten', () => {
  it('nur Welten mit Erledigtem; gestempelt = alle Pflicht-Stationen, sonst unterwegs', () => {
    const list = canDoList({ completedLessons: ['h1', 'h2', 'h3'] }, { path: P, today: TODAY })
    expect(list.map(w => [w.world, w.done, w.total, w.status])).toEqual([
      ['Eins', 2, 2, 'gestempelt'],
      ['Zwei', 1, 2, 'unterwegs'], // optionales Gespräch zählt nicht mit
    ])
    expect(list.every(w => w.refresh === false)).toBe(true)
  })
  it('leerer Lernstand → leere Liste', () => {
    expect(canDoList({}, { path: P, today: TODAY })).toEqual([])
    expect(canDoList(null, { today: TODAY })).toEqual([])
  })
  it('„auffrischen“ aus dem Kurz-Test der laufenden Rückkehr', () => {
    const progress = {
      completedLessons: ['h1', 'h2', 'h3'],
      xpByDate: { '2026-11-01': 50 }, comebackAt: TODAY,
      etappeStatus: { Eins: 'auffrischen', Zwei: 'ok' }, etappeStatusAt: TODAY, etappeStatusKeys: ['Eins', 'Zwei'],
    }
    const list = canDoList(progress, { path: P, today: TODAY })
    expect(list.find(w => w.world === 'Eins').refresh).toBe(true)
    expect(list.find(w => w.world === 'Zwei').refresh).toBe(false)
    // Ein alter Test (vor dieser Rückkehr) zählt nicht.
    const old = canDoList({ ...progress, etappeStatusAt: '2026-10-01' }, { path: P, today: TODAY })
    expect(old.some(w => w.refresh)).toBe(false)
  })
  it('echter Pfad, Stand c20: die ersten Welten sind gestempelt', () => {
    const list = canDoList(c20, { today: TODAY })
    expect(list[0]).toMatchObject({ world: PATH[0].world, status: 'gestempelt' })
    expect(list.length).toBeGreaterThan(5)
  })
})

describe('Welt je Station und je Kana (für „kommt auf der Reise“)', () => {
  it('Station → Welt-Name', () => {
    const m = worldOfStation(P)
    expect(m['kana:h3']).toBe('Zwei')
    expect(m['dialog:d1']).toBe('Zwei')
    expect(worldOfStation()['word:wb1']).toBe('ひらがな・三 & 文の基本')
  })
  it('Kana → Welt seiner Lektion', () => {
    expect(worldOfKana()['あ']).toBe(PATH[0].world)
  })
})
