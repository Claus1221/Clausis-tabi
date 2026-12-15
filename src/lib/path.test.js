import { describe, it, expect } from 'vitest'
import { isNodeDone, furthestDoneIndex, nextOpenIndex, stationStates, layoutMap, goalStars, etappeProgress, isWaivedNode, requiredTally, goalReached, goalTally, LAYOUT, PLAYABLE_STATES, nodeSize, pathNodeMeta, collapsibleWorlds, fogStartIndex, formatStars, mapStates } from './path.js'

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
    // und weil es nachholbar ist, hält es auch das Ziel nicht gesperrt.
    const s = stationStates(P, prog([], ['c3']))
    expect(s).toEqual([null, 'current', 'open', 'open', null, 'open', 'open', 'done', 'done'])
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
    expect(stationStates(P, prog(['h1', 'h2'], ['c1'], ['g1']))[7]).toBe('locked')
    // Eine Lücke vor dem Stand (g1) ist nachholbar und kostet das Ziel nicht.
    expect(stationStates(P, prog(['h1', 'h2'], ['c1', 'c2']))[7]).toBe('done')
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
  it('Etappen-Check: gesperrt bis zum Ende der Etappe, dann offen, bestanden erledigt – nie current', () => {
    const chk = { type: 'check', id: 'check-e1', optional: true }
    const path = [W1, k('h1'), chk, W2, k('h2'), k('h3')]
    expect(stationStates(path, prog())[2]).toBe('locked')
    expect(stationStates(path, prog(['h1']))).toEqual([null, 'done', 'open', null, 'current', 'locked'])
    expect(stationStates(path, prog(['h2']))[2]).toBe('open') // h1 erlassen
    const passed = { ...prog(['h1']), checks: { e1: { best: 80, at: '2026-12-15', passed: true } } }
    expect(stationStates(path, passed)).toEqual([null, 'done', 'done', null, 'current', 'locked'])
    expect(requiredTally(path, passed)).toEqual({ done: 1, total: 3 })
  })
  it('jede antippbare Station ist done/current/open', () => {
    expect([...PLAYABLE_STATES].sort()).toEqual(['current', 'done', 'open'])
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
  it('Zickzack um die Mitte, Abstand je Knotengröße', () => {
    const { SIZES, AMP, CENTER, TOP, HEADER_H } = LAYOUT
    const S = SIZES.small, M = SIZES.milestone, Mid = SIZES.mid
    expect(m.laid.slice(0, 4).map(n => n.x)).toEqual([CENTER, CENTER + AMP, CENTER, CENTER - AMP])
    expect(m.laid.map(n => n.size)).toEqual(['small', 'small', 'milestone', 'mid', 'milestone', 'milestone', 'milestone'])
    expect(m.laid[0].R).toBe(S.R)
    expect(m.laid[0].y).toBe(TOP + HEADER_H + S.R)
    // Kana → Kana: zwei kleine Punkte
    expect(m.laid[1].y - m.laid[0].y).toBe(2 * S.R + S.GAP)
    // Kana → Kapitel: unterer Rand des Punkts + Abstand + Radius des Meilensteins
    expect(m.laid[2].y - m.laid[1].y).toBe(S.R + S.GAP + M.R)
    // Überschrift dazwischen schiebt um HEADER_H weiter
    expect(m.laid[3].y - m.laid[2].y).toBe(M.R + M.GAP + HEADER_H + Mid.R)
  })
  it('Höhe: Summe der Knotenhöhen + Überschriften + Ränder', () => {
    const { SIZES, TOP, HEADER_H, TAIL } = LAYOUT
    const slot = s => 2 * SIZES[s].R + SIZES[s].GAP
    const expected = TOP + 2 * HEADER_H + 2 * slot('small') + slot('mid') + 4 * slot('milestone') + TAIL
    expect(m.trackH).toBe(expected)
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
      // h2, c1 und g1 liegen unerledigt vor dem Stand (c2): nachholbar, zählen nicht
      { world: 'Eins', sub: 'a', theme: 'country', start: 0, done: 1, total: 1, stars: null },
      { world: 'Zwei', sub: 'b', theme: 'city', start: 4, done: 1, total: 2, stars: 3.5 },
    ])
  })
  it('ohne starsOf: stars null', () => {
    expect(etappeProgress(P, prog()).map(e => e.stars)).toEqual([null, null])
  })
})

// Nachholbare Stationen (Stufe 8: hx1, seit Stufe 10 jede Lücke vor dem Stand).
describe('nachholbare Station: erlassen', () => {
  const P2 = [
    { world: 'A' }, { type: 'kana', id: 'h1' }, { type: 'kana', id: 'hx1' }, { type: 'chapter', id: 'c1' },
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

// Stufe 10: Stationen mit anchor: false (data/path.js: NO_ANCHOR) bestimmen den Stand nicht.
describe('anchor: false – früher erledigt, jetzt weiter hinten', () => {
  const P3 = [
    { world: 'Stadt' }, { type: 'kana', id: 'h1' }, { type: 'chapter', id: 'c7' }, { type: 'chapter', id: 'c8' },
    { world: 'Ausflug' }, { type: 'chapter', id: 'c6', anchor: false }, { type: 'goal', id: 'fuji' },
    { world: 'Freunde' }, { type: 'chapter', id: 'c17' },
  ]
  const early = { completedLessons: ['h1'], completedChapters: ['c6'] }
  it('Ausflug schon erledigt: die Etappen davor werden nicht übersprungen', () => {
    expect(stationStates(P3, early)).toEqual([null, 'done', 'current', 'locked', null, 'done', 'done', null, 'locked'])
    expect(requiredTally(P3, early)).toEqual({ done: 2, total: 5 })
  })
  it('das früher erreichte Ziel bleibt erreicht, sein Abzeichen voll', () => {
    expect(goalReached(P3, 6, early)).toBe(true)
    expect(goalTally(P3, 'fuji', early)).toEqual({ done: 4, total: 4 })
    expect(goalTally(P3, 'fuji', { completedLessons: ['h1'] })).toEqual({ done: 1, total: 4 })
    expect(goalTally(P3, 'gibt-es-nicht', early)).toEqual({ done: 0, total: 0 })
  })
  it('danach geht es hinter dem Ausflug weiter', () => {
    const p = { ...early, completedChapters: ['c6', 'c7', 'c8'] }
    expect(stationStates(P3, p)[8]).toBe('current')
  })
})

// ─── Stufe 9: Karte – Größen, Labels, Einklappen, Nebel ──────────────────────
describe('nodeSize / pathNodeMeta', () => {
  it('drei Größen: Meilenstein, mittel, klein', () => {
    expect(['chapter', 'dialog', 'goal'].map(type => nodeSize({ type }))).toEqual(['milestone', 'milestone', 'milestone'])
    expect(['word', 'grammar'].map(type => nodeSize({ type }))).toEqual(['mid', 'mid'])
    expect(['kana', 'talk'].map(type => nodeSize({ type }))).toEqual(['small', 'small'])
  })
  it('Meilensteine mit eigenem Emoji, Grammatik mit deutschem Kurzlabel', () => {
    expect(pathNodeMeta({ type: 'chapter', id: 'c1' })).toMatchObject({ size: 'milestone', emoji: 'airplane', label: 'Ankunft in Japan' })
    expect(pathNodeMeta({ type: 'dialog', id: 'd2' })).toMatchObject({ size: 'milestone', emoji: 'taxi' })
    expect(pathNodeMeta({ type: 'goal', id: 'fuji' })).toMatchObject({ size: 'milestone', emoji: 'fuji', label: 'Gipfel' })
    const g25 = pathNodeMeta({ type: 'grammar', id: 'g25' })
    expect(g25).toMatchObject({ size: 'mid', shortLabel: 'ich möchte …', face: 'たい' })
    expect(g25.label).toContain('たいです') // voller Titel bleibt für Sheet und „Weiter: …“
    expect(pathNodeMeta({ type: 'grammar', id: 'g1' })).toMatchObject({ face: 'は', shortLabel: 'は – Thema' })
    expect(pathNodeMeta({ type: 'word', id: 'wb1' })).toMatchObject({ size: 'mid', shortLabel: 'Natur' })
    expect(pathNodeMeta({ type: 'kana', id: 'h1' })).toMatchObject({ size: 'small', face: 'あ', emoji: null })
    // Wiederholungs-Szene: nicht ⭐ (steht auf der Karte für Sterne)
    expect(pathNodeMeta({ type: 'dialog', id: 'dr1' }).emoji).toBe('books')
  })
})

describe('collapsibleWorlds / layoutMap mit eingeklappten Welten', () => {
  const W = (name) => ({ world: name })
  const path = [
    W('A'), k('h1'), c('c1'), { type: 'talk', id: 't-d1', optional: true },
    W('B'), k('h2'), c('c2'),
    W('C'), k('h3'), c('c3'),
    W('D'), k('h4'), c('c4'),
    W('E'), k('h5'), c('c5'),
  ]
  const p = { completedLessons: ['h1', 'h2', 'h3', 'h4'], completedChapters: ['c1', 'c2', 'c3'] }
  const states = stationStates(path, p) // current = c4 (Welt D)
  it('erledigte Welten vor der vorletzten; aktuelle Welt und die davor bleiben offen', () => {
    expect(states[path.findIndex(n => n.id === 'c4')]).toBe('current')
    // A (offenes optionales Gespräch hindert nicht) und B; C = direkt vor D bleibt offen
    expect([...collapsibleWorlds(path, states, p)]).toEqual([0, 4])
  })
  it('eine nachholbare (open) Pflicht-Station hält die Welt offen', () => {
    const p2 = { ...p, completedLessons: ['h2', 'h3', 'h4'] } // h1 fehlt, liegt vor dem Stand → open
    const s2 = stationStates(path, p2)
    expect(s2[1]).toBe('open')
    expect([...collapsibleWorlds(path, s2, p2)]).toEqual([4])
  })
  it('alles erledigt: die letzten beiden Welten bleiben offen', () => {
    const all = { completedLessons: ['h1', 'h2', 'h3', 'h4', 'h5'], completedChapters: ['c1', 'c2', 'c3', 'c4', 'c5'] }
    expect([...collapsibleWorlds(path, stationStates(path, all), all)]).toEqual([0, 4, 7])
  })
  it('Anfänger: nichts eingeklappt', () => {
    expect(collapsibleWorlds(path, stationStates(path, {}), {}).size).toBe(0)
  })
  it('eingeklappt: Höhe sinkt, Stationen der Welt fehlen, Bänder bleiben lückenlos', () => {
    const open = layoutMap(path, states)
    const collapsed = collapsibleWorlds(path, states, p)
    const m = layoutMap(path, states, { collapsed })
    expect(m.trackH).toBeLessThan(open.trackH)
    expect(m.laid.map(n => n.node.id)).toEqual(['h3', 'c3', 'h4', 'c4', 'h5', 'c5'])
    expect(m.headers.map(h => h.collapsed)).toEqual([true, true, false, false, false])
    expect(m.headers[1].y - m.headers[0].y).toBe(LAYOUT.COLLAPSED_H)
    expect(m.bands.map(b => b.bottom - b.top).slice(0, 2)).toEqual([LAYOUT.COLLAPSED_H, LAYOUT.COLLAPSED_H])
    for (let i = 1; i < m.bands.length; i++) expect(m.bands[i].top).toBe(m.bands[i - 1].bottom)
    expect(m.trackH).toBe(m.bands.at(-1).bottom + LAYOUT.TAIL)
    // aktuelle Station liegt nie in einer eingeklappten Welt
    expect(m.laid.some(n => n.state === 'current')).toBe(true)
  })
  it('das Ziel bleibt in einer eingeklappten Welt liegen (Gipfel antippbar)', () => {
    const gp = [W('A'), k('h1'), { type: 'goal', id: 'fuji' }, W('B'), k('h2'), W('C'), k('h3'), W('D'), k('h4')]
    const gpP = { completedLessons: ['h1', 'h2'] }
    const st = stationStates(gp, gpP)
    const col = collapsibleWorlds(gp, st, gpP)
    expect(col.has(0)).toBe(true)
    const m = layoutMap(gp, st, { collapsed: col })
    expect(m.laid.map(n => n.node.id)).toEqual(['fuji', 'h2', 'h3', 'h4'])
    const fuji = m.laid[0]
    expect(fuji.y - fuji.R).toBe(m.headers[0].y + LAYOUT.COLLAPSED_H)
    expect(m.bands[0].bottom).toBe(m.headers[1].y)
  })
})

describe('Nebel: fogStartIndex / layoutMap fog', () => {
  it('die nächsten 3 gesperrten nach current zeigen ihren Titel, ab dem 4. Nebel', () => {
    expect(fogStartIndex(['done', 'current', 'locked', 'locked', 'locked', 'locked', 'locked'])).toBe(5)
    expect(fogStartIndex(['done', 'current', 'locked', 'locked'])).toBe(-1)
    expect(fogStartIndex(['done', 'done'])).toBe(-1)
    // ohne current: ab dem Anfang gezählt
    expect(fogStartIndex(['locked', 'locked', 'locked', 'locked'])).toBe(3)
  })
  it('spielbare Stationen im Nebelbereich und das Ziel liegen nie im Nebel; Nebel verkürzt die Spur', () => {
    const path = [{ world: 'A' }, k('h1'), k('h2'), k('h3'), k('h4'), k('h5'), { type: 'dialog', id: 'd2' }, { type: 'goal', id: 'fuji' }, k('h6')]
    const p = { completedLessons: ['h1'], completedDialogs: ['d2'] } // Szene außerhalb der Reise gespielt
    const st = mapStates(path, stationStates(path, p))
    const m = layoutMap(path, st, { fog: 3 })
    expect(m.laid.filter(n => n.fogged).map(n => n.node.id)).toEqual(['h6'])
    expect(m.laid.find(n => n.node.id === 'd2')).toMatchObject({ state: 'done', fogged: false })
    expect(m.laid.find(n => n.node.id === 'fuji').fogged).toBe(false)
    const p0 = { completedLessons: [] }
    const st0 = mapStates(path, stationStates(path, p0))
    expect(layoutMap(path, st0, { fog: 3 }).trackH).toBeLessThan(layoutMap(path, st0).trackH)
  })
})

describe('Fortschritt je Abschnitt: formatStars', () => {
  it('deutsches Komma, eine Nachkommastelle', () => {
    expect(formatStars(2.4)).toBe('2,4')
    expect(formatStars(3)).toBe('3,0')
    expect(formatStars(2.45)).toBe('2,5')
    expect(formatStars(null)).toBe('')
  })
})
