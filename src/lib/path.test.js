import { describe, it, expect } from 'vitest'
import { isNodeDone, furthestDoneIndex, nextOpenIndex, stationStates, layoutMap, goalStars, etappeProgress, isWaivedNode, requiredTally, LAYOUT, PLAYABLE_STATES } from './path.js'

// Kleine, künstliche Pfade: die Regeln sollen unabhängig vom echten Inhalt gelten.
const W1 = { world: 'Eins', sub: 'a', theme: 'country' }
const W2 = { world: 'Zwei', sub: 'b', theme: 'city' }
const k = id => ({ type: 'kana', id })
const c = id => ({ type: 'chapter', id })
const g = id => ({ type: 'grammar', id })
const P = [W1, k('h1'), k('h2'), c('c1'), W2, g('g1'), c('c2'), { type: 'goal', id: 'fuji' }, c('c3')]
//         0   1        2        3        4   5        6        7                            8

const prog = (lessons = [], chapters = [], grammar = []) =>
  ({ completedLessons: lessons, completedChapters: chapters, completedGrammar: grammar })

describe('isNodeDone', () => {
  it('fragt das passende completed*-Feld ab', () => {
    const p = { ...prog(['h1'], ['c1'], ['g1']), completedWordBlocks: ['wb1'], completedDialogs: ['d1'], completedTalks: ['t-d1'] }
    expect(isNodeDone(k('h1'), p)).toBe(true)
    expect(isNodeDone(c('c1'), p)).toBe(true)
    expect(isNodeDone(g('g1'), p)).toBe(true)
    expect(isNodeDone({ type: 'word', id: 'wb1' }, p)).toBe(true)
    expect(isNodeDone({ type: 'dialog', id: 'd1' }, p)).toBe(true)
    expect(isNodeDone({ type: 'talk', id: 't-d1' }, p)).toBe(true)
    expect(isNodeDone(k('h2'), p)).toBe(false)
  })
  it('Ziel, unbekannte Typen, fehlende Felder → nie erledigt, kein Wurf', () => {
    expect(isNodeDone({ type: 'goal', id: 'fuji' }, prog())).toBe(false)
    expect(isNodeDone({ type: 'neu', id: 'x' }, prog())).toBe(false)
    expect(isNodeDone(k('h1'), {})).toBe(false)
    expect(isNodeDone(k('h1'), undefined)).toBe(false)
  })
})

describe('stationStates', () => {
  it('Anfänger: erste Station current, Rest locked, Überschriften null', () => {
    expect(stationStates(P, prog())).toEqual([null, 'current', 'locked', 'locked', null, 'locked', 'locked', 'locked', 'locked'])
    expect(nextOpenIndex(P, prog())).toBe(1)
    expect(furthestDoneIndex(P, prog())).toBe(-1)
  })
  it('lückenlos: wie die alte Regel (erste unerledigte = current)', () => {
    const s = stationStates(P, prog(['h1', 'h2'], ['c1']))
    expect(s).toEqual([null, 'done', 'done', 'done', null, 'current', 'locked', 'locked', 'locked'])
  })
  it('Lücke VOR dem Stand ist open, nicht current – niemand wird zurückgeworfen', () => {
    // h2 fehlt (z. B. neu eingefügt), c1 und g1 sind schon erledigt.
    const p = prog(['h1'], ['c1'], ['g1'])
    const s = stationStates(P, p)
    expect(s[2]).toBe('open')
    expect(s[6]).toBe('current')
    expect(nextOpenIndex(P, p)).toBe(6)
  })
  it('erledigt bleibt immer done, auch hinter der aktuellen Station', () => {
    // Nur c3 (ganz hinten) erledigt: alles davor ist nachholbar, die erste Lücke current,
    // nur das Ziel bleibt gesperrt.
    const s = stationStates(P, prog([], ['c3']))
    expect(s).toEqual([null, 'current', 'open', 'open', null, 'open', 'open', 'locked', 'done'])
  })
  it('nichts mehr hinter dem Stand offen, aber Lücken davor → erste Lücke wird current', () => {
    const p = prog(['h1'], ['c1', 'c2', 'c3'], ['g1'])
    expect(nextOpenIndex(P, p)).toBe(2)
    expect(stationStates(P, p)[2]).toBe('current')
  })
  it('alles erledigt → keine current, nextOpenIndex = Länge', () => {
    const p = prog(['h1', 'h2'], ['c1', 'c2', 'c3'], ['g1'])
    expect(nextOpenIndex(P, p)).toBe(P.length)
    expect(stationStates(P, p).filter(x => x === 'current')).toHaveLength(0)
  })
  it('Ziel: done, sobald alles davor erledigt ist – unabhängig von Stationen danach', () => {
    expect(stationStates(P, prog(['h1', 'h2'], ['c1', 'c2'], ['g1']))[7]).toBe('done')
    expect(stationStates(P, prog(['h1', 'h2'], ['c1', 'c2']))[7]).toBe('locked')
    // Ziel wird nie current und zählt nicht als „am weitesten erledigt".
    expect(stationStates(P, prog()).indexOf('current')).toBe(1)
  })
  it('optionale Stationen blockieren nie und werden nie current', () => {
    const talk = { type: 'talk', id: 't-d1', optional: true }
    const path = [W1, k('h1'), talk, k('h2')]
    const s = stationStates(path, prog(['h1']))
    expect(s).toEqual([null, 'done', 'open', 'current'])
    // auch ganz vorn: offen, die Pflicht-Station dahinter ist current
    expect(stationStates([W1, talk, k('h1')], prog())).toEqual([null, 'open', 'current'])
    // eine erledigte optionale Station schiebt den Stand nicht nach vorn
    expect(stationStates(path, { ...prog(), completedTalks: ['t-d1'] })).toEqual([null, 'current', 'done', 'locked'])
  })
  it('Szenen und Talks zählen nicht zum Stand (auch im Üben-Tab abschließbar)', () => {
    const d = id => ({ type: 'dialog', id })
    const path = [W1, k('h1'), d('d1'), k('h2'), c('c1'), d('d2'), k('h3')]
    // d2 vorab im Üben gespielt: d1 bleibt current, h2 und c1 gesperrt
    const p = { ...prog(['h1']), completedDialogs: ['d2'] }
    expect(furthestDoneIndex(path, p)).toBe(1)
    expect(stationStates(path, p)).toEqual([null, 'done', 'current', 'locked', 'locked', 'done', 'locked'])
    // unerledigte Szene VOR dem Stand bleibt nachholbar
    expect(stationStates(path, prog(['h1', 'h2']))[2]).toBe('open')
    // ein Talk ohne optional:true verschiebt den Stand ebenso wenig
    const pt = [W1, k('h1'), { type: 'talk', id: 't-d1' }, k('h2'), k('h3')]
    expect(stationStates(pt, { ...prog(['h1']), completedTalks: ['t-d1'] })).toEqual([null, 'done', 'done', 'current', 'locked'])
  })
  it('Ziel: unerledigte optionale Station davor hält es nicht gesperrt', () => {
    const path = [W1, k('h1'), { type: 'talk', id: 't-d1', optional: true }, { type: 'goal', id: 'fuji' }]
    expect(stationStates(path, prog(['h1']))[3]).toBe('done')
  })
  it('Etappen-Check hinter dem Stand gilt als erlassen (waived), sonst normale Station', () => {
    const chk = { type: 'check', id: 'e1' }
    const path = [W1, k('h1'), chk, W2, k('h2'), k('h3')]
    expect(stationStates(path, prog(['h1', 'h2']))[2]).toBe('waived')
    expect(stationStates(path, prog(['h1']))[2]).toBe('current')
    expect(stationStates(path, prog())[2]).toBe('locked')
  })
  it('jede antippbare Station ist done/current/open/waived', () => {
    expect([...PLAYABLE_STATES].sort()).toEqual(['current', 'done', 'open', 'waived'])
  })
})

describe('layoutMap', () => {
  const states = stationStates(P, prog())
  const m = layoutMap(P, states)
  it('legt jede Station (inkl. Ziel) auf die Spur, Überschriften als Kopfzeilen', () => {
    expect(m.laid.map(n => n.node.id)).toEqual(['h1', 'h2', 'c1', 'g1', 'c2', 'fuji', 'c3'])
    expect(m.laid.map(n => n.idx)).toEqual([1, 2, 3, 5, 6, 7, 8])
    expect(m.laid[0].state).toBe('current')
    expect(m.headers.map(h => h.world)).toEqual(['Eins', 'Zwei'])
  })
  it('Zickzack um die Mitte, gleichmäßiger Abstand', () => {
    const { R, AMP, CENTER, GAP, TOP, HEADER_H } = LAYOUT
    expect(m.laid.slice(0, 4).map(n => n.x)).toEqual([CENTER, CENTER + AMP, CENTER, CENTER - AMP])
    expect(m.laid[0].y).toBe(TOP + HEADER_H + R)
    expect(m.laid[1].y - m.laid[0].y).toBe(2 * R + GAP)
    // Überschrift dazwischen schiebt um HEADER_H weiter
    expect(m.laid[3].y - m.laid[2].y).toBe(2 * R + GAP + HEADER_H)
  })
  it('Bänder lückenlos, je Welt mit ihrem theme; trackH mit Rand', () => {
    expect(m.bands.map(b => b.theme)).toEqual(['country', 'city'])
    expect(m.bands[0].top).toBe(LAYOUT.TOP)
    expect(m.bands[0].bottom).toBe(m.bands[1].top)
    expect(m.bands[1].top).toBe(m.headers[1].y)
    expect(m.trackH).toBe(m.bands[1].bottom + LAYOUT.TAIL)
  })
  it('Welt ohne theme → mountain', () => {
    expect(layoutMap([{ world: 'X' }, k('h1')], [null, 'current']).bands[0].theme).toBe('mountain')
  })
})

describe('goalStars', () => {
  it('Schnitt der Kapitel-Sterne (> 0) im Abschnitt vor dem Ziel, gerundet', () => {
    const stars = { c1: 3, c2: 4, c3: 5 }
    expect(goalStars(P, id => stars[id] || 0)).toEqual({ fuji: 4 }) // (3+4)/2 = 3,5 → 4
  })
  it('Kapitel ohne Sterne zählen nicht; kein Kapitel → 0', () => {
    expect(goalStars(P, id => (id === 'c2' ? 2 : 0))).toEqual({ fuji: 2 })
    expect(goalStars(P, () => 0)).toEqual({ fuji: 0 })
  })
  it('mehrere Ziele: jeder Abschnitt für sich', () => {
    const path = [c('a'), { type: 'goal', id: 'z1' }, c('b'), c('d'), { type: 'goal', id: 'z2' }]
    expect(goalStars(path, id => ({ a: 1, b: 5, d: 3 })[id])).toEqual({ z1: 1, z2: 4 })
  })
})

describe('etappeProgress', () => {
  it('zählt Pflicht-Stationen je Welt, ohne Ziel und optionale', () => {
    const path = [...P, { type: 'talk', id: 't-d1', optional: true }]
    const e = etappeProgress(path, prog(['h1'], ['c2']), id => ({ c1: 0, c2: 3, c3: 4 })[id])
    expect(e).toEqual([
      { world: 'Eins', sub: 'a', theme: 'country', start: 0, done: 1, total: 3, stars: null },
      { world: 'Zwei', sub: 'b', theme: 'city', start: 4, done: 1, total: 3, stars: 3.5 },
    ])
  })
  it('ohne starsOf: stars null', () => {
    expect(etappeProgress(P, prog()).map(e => e.stars)).toEqual([null, null])
  })
})

// Stufe 8: Nachhol-Stationen (catchUp, z. B. hx1) – für Bestandsnutzer erlassen.
describe('catchUp: erlassene Nachhol-Station', () => {
  const P2 = [
    { world: 'A' }, { type: 'kana', id: 'h1' }, { type: 'kana', id: 'hx1', catchUp: true }, { type: 'chapter', id: 'c1' },
    { type: 'goal', id: 'fuji' }, { world: 'B' }, { type: 'chapter', id: 'c2' }, { type: 'chapter', id: 'c3' },
  ]
  const base = { completedLessons: ['h1'], completedChapters: ['c1', 'c2'] }
  it('hinter dem Stand: open, Ziel bleibt erreicht, zählt nicht mit', () => {
    const s = stationStates(P2, base)
    expect(s[2]).toBe('open')
    expect(s[4]).toBe('done')
    expect(s[7]).toBe('current')
    expect(isWaivedNode(P2, 2, base)).toBe(true)
    expect(requiredTally(P2, base)).toEqual({ done: 3, total: 4 })
    expect(etappeProgress(P2, base)[0]).toMatchObject({ done: 2, total: 2 })
  })
  it('nachgeholt: zählt ganz normal mit', () => {
    const p = { ...base, completedLessons: ['h1', 'hx1'] }
    expect(isWaivedNode(P2, 2, p)).toBe(false)
    expect(requiredTally(P2, p)).toEqual({ done: 4, total: 5 })
  })
  it('für Neue eine normale Pflicht-Station (current, zählt, sperrt das Ziel)', () => {
    const p = { completedLessons: ['h1'] }
    const s = stationStates(P2, p)
    expect(s[2]).toBe('current')
    expect(s[4]).toBe('locked')
    expect(requiredTally(P2, p)).toEqual({ done: 1, total: 5 })
  })
})
