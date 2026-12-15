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
    // e1–e7 gestempelt (trotz nachholbarer hx1, g11, g26, g27), e8 läuft; e9 und e10 fehlen.
    expect(list.map(w => [w.key, w.status])).toEqual([
      ...['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7'].map(k => [k, 'gestempelt']), ['e8', 'unterwegs'],
    ])
  })
  it('Kann-Satz und Beispielsatz (mit Sprechtext) aus data/stages.js', () => {
    const list = canDoList(c20, { today: TODAY })
    expect(list[7]).toMatchObject({ world: '友達', canDo: expect.stringMatching(/^Ich kann/), canDoJp: '明日公園へ行きましょう。', canDoSay: 'あしたこうえんへ行きましょう' })
    expect(canDoList({ completedLessons: ['h1'] }, { path: P, today: TODAY })[0]).toMatchObject({ canDo: null, canDoJp: null, canDoSay: null })
  })
})

describe('Welt je Station und je Kana (für „kommt auf der Reise“)', () => {
  it('Station → Welt-Name', () => {
    const m = worldOfStation(P)
    expect(m['kana:h3']).toBe('Zwei')
    expect(m['dialog:d1']).toBe('Zwei')
    expect(worldOfStation()['word:wb1']).toBe('富士')
  })
  it('Kana → Welt seiner Lektion', () => {
    expect(worldOfKana()['あ']).toBe(PATH[0].world)
  })
})
