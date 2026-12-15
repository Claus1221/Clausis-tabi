import { describe, it, expect } from 'vitest'
import { PATH } from '../data/path.js'
import { stationStates, nextOpenIndex, furthestDoneIndex, isNodeDone, isRequiredStation, requiredTally, goalTally, etappeProgress } from './path.js'
import { goalRecap } from './goalRecap.js'
import { nextAction } from './today.js'
import { recapBeats, buildQuickTest, seededRandom, worldsOf, experiencedWorlds } from './comeback.js'
import { showReorderNote, REORDER_SINCE, REORDER_VERSION } from './reorder.js'
import { recentWorldWordKeys, worldWordKeys, buildReviewDeck, rankDueCards, dailyLimit, dailySizeOf, MAX_KANA } from './reviewPlan.js'
import { getSettings } from '../useProgress.js'
import { completeStages, stageStamps, stampOffer, isStamped } from './stageCheck.js'
import { canDoList } from './canDo.js'
import beginner from '../../test/fixtures/progress-beginner.json'
import c20 from '../../test/fixtures/progress-c20.json'
import legacy from '../../test/fixtures/progress-legacy.json'
import OLD_ORDER from '../../test/fixtures/path-order-before-stages.json'

// Absicherung des Umbaus: Bestehende Fortschritts-Dokumente (Firestore users/{uid})
// müssen mit jedem neuen PATH weiter funktionieren – nichts Erledigtes wird gesperrt,
// niemand wird hinter seinen Stand zurückgeworfen, jede gespeicherte ID hat eine Station.
//
// Fixtures (test/fixtures/progress-*.json), alle synthetisch und ohne Personendaten:
//  beginner – zwei Kana-Lektionen, ein paar Karten
//  c20      – der Pfad lückenlos bis Kapitel c20 gespielt
//  legacy   – Altbestand-Muster: bis c15 gespielt, aber mit Lücken (wb10, d6, d7, g29),
//             wie sie entstehen, wenn Stationen nachträglich VOR den Stand eingefügt werden;
//             dazu Altfelder wie settings.standardReview, extraPhrases, srs mit g:-Schlüssel.
//  mitte    – mitten im alten Pfad: alles bis c6/fuji erledigt, c7 noch nicht (synthetisch aus
//             OLD_ORDER = Reihenfolge vor Stufe 10, ohne das später eingefügte hx1)
const DONE_IN = { h: 'completedLessons', k: 'completedLessons', w: 'completedWordBlocks', g: 'completedGrammar', c: 'completedChapters', d: 'completedDialogs' }
function oldPrefix(n, extra = {}) {
  const p = { completedLessons: [], completedWordBlocks: [], completedGrammar: [], completedChapters: [], completedDialogs: [], completedTalks: [], srs: {}, ...extra }
  for (const id of OLD_ORDER.slice(0, n)) if (id !== 'fuji') p[DONE_IN[id[0]]].push(id)
  return p
}
const mitte = oldPrefix(OLD_ORDER.indexOf('c7'))
mitte.completedLessons = mitte.completedLessons.filter(id => id !== 'hx1')
const PROFILES = { beginner, c20, legacy, mitte }

// Felder → Stationstyp, wie lib/path.js sie abfragt.
const FIELDS = {
  completedLessons: 'kana', completedWordBlocks: 'word', completedGrammar: 'grammar',
  completedChapters: 'chapter', completedDialogs: 'dialog',
}

// Noch eine Umordnung, um die Zustandsregel unabhängig vom heutigen Pfad zu prüfen: g11
// rückt hinter g7, hx1 wird herausgenommen und neu vor c1 eingefügt.
function reordered() {
  const p = PATH.filter(n => n.id !== 'g11' && n.id !== 'hx1')
  const at7 = p.findIndex(n => n.id === 'g7')
  p.splice(at7 + 1, 0, { type: 'grammar', id: 'g11' })
  const atC1 = p.findIndex(n => n.id === 'c1')
  p.splice(atC1, 0, { type: 'kana', id: 'hx1' })
  return p
}

for (const [name, prog] of Object.entries(PROFILES)) {
  describe(`Fortschritt „${name}“`, () => {
    for (const [label, path] of [['heutiger PATH', PATH], ['umgeordneter PATH', reordered()]]) {
      describe(label, () => {
        const states = stationStates(path, prog)

        it('jede gespeicherte Station existiert im Pfad', () => {
          for (const [field, type] of Object.entries(FIELDS)) {
            for (const id of prog[field] || []) {
              expect(path.some(n => n.type === type && n.id === id), `${field}: ${id}`).toBe(true)
            }
          }
        })

        it('keine erledigte Station ist gesperrt', () => {
          path.forEach((n, i) => {
            if (n.type && n.type !== 'goal' && isNodeDone(n, prog)) expect(states[i], n.id).toBe('done')
          })
        })

        it('current liegt nicht vor dem bisherigen Stand', () => {
          const frontier = furthestDoneIndex(path, prog)
          const cur = nextOpenIndex(path, prog)
          const undoneAfter = path.some((n, i) => i > frontier && n.type && n.type !== 'goal' && !isNodeDone(n, prog))
          if (undoneAfter) expect(cur).toBeGreaterThan(frontier)
          expect(states.filter(s => s === 'current').length).toBeLessThanOrEqual(1)
        })

        it('Lücken vor dem Stand sind nachholbar (open), nie gesperrt', () => {
          const frontier = furthestDoneIndex(path, prog)
          path.forEach((n, i) => {
            if (i < frontier && n.type && n.type !== 'goal' && !isNodeDone(n, prog)) expect(states[i], n.id).toBe('open')
          })
        })
      })
    }
  })
}

// Die eine Wiederholung (Schritt 1): Auch ein großer Altbestand ergibt nie mehr
// Karten als den Tagesumfang. Altfelder (standardReview) stören nicht, der
// Tagesumfang wird ohne gespeicherte Wahl aus dem Tagesziel abgeleitet.
describe('Wiederholungsdeck', () => {
  for (const [name, prog] of Object.entries(PROFILES)) {
    it(`„${name}“: Deck = min(fällig, Tagesumfang); mehr als ${MAX_KANA} Kana nur bei freien Plätzen`, () => {
      const settings = getSettings(prog)
      const limit = dailyLimit(settings)
      const now = new Date(2026, 11, 14, 10, 0)
      const ranked = rankDueCards(prog, { now })
      const cls = Object.fromEntries(ranked.map(c => [c.key, c.cls]))
      const otherDue = ranked.filter(c => c.cls !== 'kana').length
      const deck = buildReviewDeck(prog, { limit, now })
      expect(deck.length).toBe(Math.min(ranked.length, limit))
      expect(deck.filter(k => cls[k] === 'kana').length).toBeLessThanOrEqual(Math.max(MAX_KANA, limit - otherDue))
    })
  }
  it('Tagesumfang aus dem Tagesziel: Anfänger klein, c20 mittel, Altbestand groß', () => {
    expect(dailySizeOf(getSettings(beginner))).toBe('klein')
    expect(dailySizeOf(getSettings(c20))).toBe('mittel')
    expect(dailySizeOf(getSettings(legacy))).toBe('gross')
  })
  it('c20 ohne Plan (alles fällig) wird auf 30 gedeckelt', () => {
    expect(buildReviewDeck(c20, { limit: dailyLimit(getSettings(c20)) })).toHaveLength(30)
  })
})

describe('konkrete Erwartungen', () => {
  const idx = id => PATH.findIndex(n => n.id === id)
  it('Anfänger: h3 ist die nächste Station', () => {
    expect(nextOpenIndex(PATH, beginner)).toBe(idx('h3'))
  })
  // Optionale Stationen (Talk-Knoten, seit Stufe 6) sind immer 'open', solange sie nicht
  // erledigt sind – „nichts offen“ meint die Pflicht-Stationen.
  const openRequired = s => PATH.filter((n, i) => s[i] === 'open' && !n.optional).map(n => n.id)
  it('Stand c20: c21 ist die nächste Station, nachholbar sind nur Neues (hx1, wb11, wb12, d10) und die vorgezogenen g11, g26, g27', () => {
    const s = stationStates(PATH, c20)
    expect(s[idx('c21')]).toBe('current')
    expect(openRequired(s)).toEqual(['hx1', 'wb11', 'g11', 'g26', 'wb12', 'g27', 'd10'])
  })
  it('Altbestand: weiter nach c15 (d8), die Lücken bleiben nachholbar', () => {
    const s = stationStates(PATH, legacy)
    expect(s[idx('d8')]).toBe('current')
    for (const id of ['wb10', 'd6', 'd7', 'g29']) expect(s[idx(id)], id).toBe('open')
    // Ziel (fuji): alles davor erledigt → done
    expect(s[idx('fuji')]).toBe('done')
  })
  it('umgeordnet: vorgezogene/eingefügte Stationen werfen Stand c20 nicht zurück', () => {
    const p = reordered()
    const s = stationStates(p, c20)
    expect(s[p.findIndex(n => n.id === 'hx1')]).toBe('open')
    expect(s[p.findIndex(n => n.id === 'g11')]).toBe('open')
    expect(s[p.findIndex(n => n.id === 'c21')]).toBe('current')
  })
})

// Szenen lassen sich auch im Üben-Tab (会話の道) abschließen – außerhalb der
// Pfad-Reihenfolge. Das darf den Stand nicht nach vorn schieben.
describe('Szenen aus dem Üben-Tab verschieben den Stand nicht', () => {
  const idx = id => PATH.findIndex(n => n.id === id)
  const FIELD_OF = Object.fromEntries(Object.entries(FIELDS).map(([f, t]) => [t, f]))
  // Fortschritt: alle Stationen VOR `id` (bzw. bis einschließlich) erledigt, plus `extra`.
  const playedUntil = (id, { inclusive = false, extra = [] } = {}) => {
    const end = idx(id) + (inclusive ? 1 : 0)
    const p = Object.fromEntries(Object.keys(FIELDS).map(f => [f, []]))
    for (const n of [...PATH.slice(0, end), ...extra]) if (FIELD_OF[n.type]) p[FIELD_OF[n.type]].push(n.id)
    return p
  }
  it('bis vor d7 gespielt, d6 im Üben: d7 bleibt current, c11 gesperrt', () => {
    const p = playedUntil('d7', { extra: [{ type: 'dialog', id: 'd6' }] })
    const s = stationStates(PATH, p)
    expect(s[idx('d6')]).toBe('done')
    expect(s[idx('d7')]).toBe('current')
    expect(s[idx('c11')]).toBe('locked')
  })
  it('bis d8 gespielt, d9 im Üben: k9 bleibt current, nichts dazwischen wird frei', () => {
    const p = playedUntil('d8', { inclusive: true, extra: [{ type: 'dialog', id: 'd9' }] })
    const s = stationStates(PATH, p)
    expect(s[idx('d9')]).toBe('done')
    expect(s[idx('k9')]).toBe('current')
    expect(s[idx('c17')]).toBe('locked')
    expect(PATH.filter((n, i) => s[i] === 'open' && !n.optional)).toEqual([])
  })
})

// Stufe 6: Talk-Knoten ('t-dX', optional) direkt nach jeder Szene mit freiem Gespräch.
// Bestandsnutzer dürfen dadurch nichts verlieren: kein Erledigtes gesperrt, current
// springt nicht zurück, und der Pfad ohne die neuen Knoten liefert dieselbe Station.
describe('Talk-Knoten (Stufe 6) und bestehender Fortschritt', () => {
  const withoutTalks = PATH.filter(n => n.type !== 'talk')
  const talkNodes = PATH.filter(n => n.type === 'talk')
  it('es gibt Talk-Knoten, alle optional', () => {
    expect(talkNodes.length).toBeGreaterThan(0)
    for (const n of talkNodes) expect(n.optional, n.id).toBe(true)
  })
  for (const [name, prog] of Object.entries(PROFILES)) {
    it(`„${name}“: dieselbe nächste Station wie ohne Talk-Knoten`, () => {
      const cur = nextOpenIndex(PATH, prog)
      const curOld = nextOpenIndex(withoutTalks, prog)
      expect(cur < PATH.length ? PATH[cur].id : null).toBe(curOld < withoutTalks.length ? withoutTalks[curOld].id : null)
    })
    it(`„${name}“: Zustand jeder alten Station unverändert`, () => {
      const sNew = stationStates(PATH, prog)
      const sOld = stationStates(withoutTalks, prog)
      const byId = (path, s) => Object.fromEntries(path.map((n, i) => [n.type ? `${n.type}:${n.id}` : `w${i}`, s[i]]))
      const a = byId(PATH, sNew), b = byId(withoutTalks, sOld)
      for (const n of withoutTalks.filter(n => n.type)) expect(a[`${n.type}:${n.id}`], n.id).toBe(b[`${n.type}:${n.id}`])
    })
    it(`„${name}“: Talk-Knoten sind 'open' oder 'done', nie gesperrt oder current`, () => {
      const s = stationStates(PATH, prog)
      PATH.forEach((n, i) => { if (n.type === 'talk') expect(['open', 'done'], n.id).toContain(s[i]) })
    })
  }
  it('ein gespeicherter Talk-Abschluss (completedTalks) macht seinen Knoten erledigt', () => {
    const prog = { ...c20, completedTalks: ['t-d2', 'gt-g1'] }
    const s = stationStates(PATH, prog)
    expect(s[PATH.findIndex(n => n.id === 't-d2')]).toBe('done')
    expect(s[PATH.findIndex(n => n.id === 'c21')]).toBe('current')
  })
})

// Stufe 8: hx1 („Kleine Zeichen & Striche“) neu nach h3 vor c1. Für Bestandsnutzer
// nachholbar ('open'), current springt nicht zurück, Ziel und Stempel bleiben.
describe('hx1 (Stufe 8) und bestehender Fortschritt', () => {
  const idx = id => PATH.findIndex(n => n.id === id)
  const withoutHx = PATH.filter(n => n.id !== 'hx1')
  it('hx1 steht direkt nach h3 und vor c1', () => {
    expect(idx('hx1')).toBe(idx('h3') + 1)
    expect(idx('hx1')).toBeLessThan(idx('c1'))
  })
  for (const [name, prog] of Object.entries(PROFILES)) {
    it(`„${name}“: dieselbe nächste Station wie ohne hx1 (außer hx1 ist selbst dran)`, () => {
      const cur = nextOpenIndex(PATH, prog)
      const curOld = nextOpenIndex(withoutHx, prog)
      const id = cur < PATH.length ? PATH[cur].id : null
      const idOld = curOld < withoutHx.length ? withoutHx[curOld].id : null
      if (id !== 'hx1') expect(id).toBe(idOld)
    })
    it(`„${name}“: keine alte Station ändert ihren Zustand, Ziel bleibt`, () => {
      const sNew = stationStates(PATH, prog)
      const sOld = stationStates(withoutHx, prog)
      const byId = (path, s) => Object.fromEntries(path.map((n, i) => [n.type ? `${n.type}:${n.id}` : `w${i}`, s[i]]))
      const a = byId(PATH, sNew), b = byId(withoutHx, sOld)
      for (const n of withoutHx.filter(n => n.type)) expect(a[`${n.type}:${n.id}`], n.id).toBe(b[`${n.type}:${n.id}`])
    })
  }
  it('Anfänger (h1, h2): hx1 gesperrt, kommt nach h3 als current', () => {
    expect(stationStates(PATH, beginner)[idx('hx1')]).toBe('locked')
    const afterH3 = { ...beginner, completedLessons: ['h1', 'h2', 'h3'] }
    expect(stationStates(PATH, afterH3)[idx('hx1')]).toBe('current')
  })
  it('Stand genau h3 (c1 noch nicht gespielt): hx1 wird current, c1 wartet – gewollt', () => {
    // Bewusste Ausnahme von „keine alte Station ändert ihren Zustand“: c1 bringt schon
    // でんしゃ und きっぷ, also kommen die kleinen Zeichen davor. Niemand verliert etwas –
    // c1 war noch nicht begonnen, und mit hx1 erledigt ist c1 wieder current.
    const afterH3 = { ...beginner, completedLessons: ['h1', 'h2', 'h3'] }
    const s = stationStates(PATH, afterH3)
    expect(s[idx('hx1')]).toBe('current')
    expect(s[idx('c1')]).toBe('locked')
    expect(stationStates(PATH, { ...afterH3, completedLessons: ['h1', 'h2', 'h3', 'hx1'] })[idx('c1')]).toBe('current')
  })
  it('c20 und Altbestand: hx1 ist open (nachholbar), nie gesperrt', () => {
    expect(stationStates(PATH, c20)[idx('hx1')]).toBe('open')
    expect(stationStates(PATH, legacy)[idx('hx1')]).toBe('open')
  })
  it('nachgeholt: hx1 done, current unverändert', () => {
    const p = { ...c20, completedLessons: [...c20.completedLessons, 'hx1'] }
    const s = stationStates(PATH, p)
    expect(s[idx('hx1')]).toBe('done')
    expect(s[idx('c21')]).toBe('current')
  })
})

// Stufe 10: die Reise ist nach zehn Etappen geordnet. Bestandsnutzer verlieren nichts.
describe('Neuordnung in Etappen (Stufe 10)', () => {
  const idx = id => PATH.findIndex(n => n.id === id)
  const curId = p => PATH[nextOpenIndex(PATH, p)]?.id ?? null
  const openRequired = p => { const s = stationStates(PATH, p); return PATH.filter((n, i) => s[i] === 'open' && !n.optional).map(n => n.id) }
  const doneCount = p => PATH.filter(n => isRequiredStation(n) && isNodeDone(n, p)).length

  it('nächste Station je Profil wie vor der Neuordnung', () => {
    expect(curId(beginner)).toBe('h3')
    expect(curId(c20)).toBe('c21')
    expect(curId(legacy)).toBe('d8')
    expect(curId(mitte)).toBe('c7')
  })
  it('nachholbare Stationen je Profil', () => {
    expect(openRequired(beginner)).toEqual([])
    expect(openRequired(c20)).toEqual(['hx1', 'wb11', 'g11', 'g26', 'wb12', 'g27', 'd10'])
    expect(openRequired(legacy)).toEqual(['hx1', 'wb11', 'd7', 'd6', 'g11', 'g29', 'g26', 'wb12', 'g27', 'wb10'])
    expect(openRequired(mitte)).toEqual(['hx1'])
  })
  it('Gipfel, Rückschau und Abzeichen bleiben erreicht', () => {
    for (const p of [c20, legacy, mitte]) {
      expect(stationStates(PATH, p)[idx('fuji')]).toBe('done')
      const g = goalTally(PATH, 'fuji', p)
      expect(g.done).toBe(g.total)
      expect(goalRecap(PATH, 'fuji', p)).toMatchObject({ reached: true, missing: [] })
    }
    expect(stationStates(PATH, beginner)[idx('fuji')]).toBe('locked')
  })
  it('Etappen-Stempel: alles vor dem Stand ist gestempelt', () => {
    const stamped = p => etappeProgress(PATH, p).filter(e => e.total && e.done === e.total).map(e => e.etappe)
    expect(stamped(c20)).toEqual(['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7'])
    expect(stamped(mitte)).toEqual(['e1', 'e7'])
  })
  it('„Reise vollendet“ bleibt, auch wenn hx1 nie gespielt wurde', () => {
    const p = oldPrefix(OLD_ORDER.length)
    p.completedLessons = p.completedLessons.filter(id => id !== 'hx1')
    const t = requiredTally(PATH, p)
    expect(t.done).toBe(t.total)
  })
  it('für JEDEN Stand im alten Pfad: nichts gesperrt, Haupterzählung nicht übersprungen, Ziel bleibt', () => {
    for (let n = 1; n <= OLD_ORDER.length; n++) {
      const p = oldPrefix(n), at = OLD_ORDER[n - 1]
      const s = stationStates(PATH, p)
      PATH.forEach((x, i) => { if (x.type && x.type !== 'goal' && isNodeDone(x, p)) expect(s[i], `${at}: ${x.id}`).toBe('done') })
      const cur = nextOpenIndex(PATH, p)
      // Wer alles Alte geschafft hat, bekommt als Nächstes das später Eingefügte (Stufe 12).
      expect(s.filter(x => x === 'current').length, at).toBe(1)
      if (n === OLD_ORDER.length) expect(PATH[cur].id).toBe('wb11')
      // Vor current liegt kein ungespieltes Kapitel.
      const skipped = PATH.slice(0, cur).filter(x => x.type === 'chapter' && !isNodeDone(x, p)).map(x => x.id)
      expect(skipped, at).toEqual([])
      if (n > OLD_ORDER.indexOf('fuji')) expect(s[idx('fuji')], at).toBe('done')
      const t = requiredTally(PATH, p)
      expect(t.done, at).toBe(doneCount(p))
    }
  })
  it('die ganze alte Reise plus die Neuzugänge aus Stufe 12 → nichts mehr offen', () => {
    const p = oldPrefix(OLD_ORDER.length)
    p.completedWordBlocks.push('wb11', 'wb12')
    p.completedDialogs.push('d10', 'd11', 'd12')
    expect(nextOpenIndex(PATH, p)).toBe(PATH.length)
  })
  it('für jeden alten Stand vor Tokyo: bis current fehlt nichts (außer hx1) – auch keine Basis-Grammatik', () => {
    for (let n = 1; n <= OLD_ORDER.indexOf('c7'); n++) {
      const p = oldPrefix(n)
      const missing = PATH.slice(0, nextOpenIndex(PATH, p)).filter(x => isRequiredStation(x) && !isNodeDone(x, p) && x.id !== 'hx1').map(x => x.id)
      expect(missing, OLD_ORDER[n - 1]).toEqual([])
    }
    expect(curId(oldPrefix(OLD_ORDER.indexOf('g2')))).toBe('g2') // Stand h10
    expect(curId(oldPrefix(OLD_ORDER.indexOf('d1')))).toBe('g8') // Stand c3
  })
  it('Wiedereinstieg: „zuletzt erlebt“ ist das letzte Kapitel der alten Ordnung, nicht der Fuji', () => {
    const until = id => oldPrefix(OLD_ORDER.indexOf(id) + 1)
    const last = p => recapBeats(p).at(-1).chapterId
    for (const id of OLD_ORDER.filter(x => /^c\d/.test(x))) expect(last(until(id)), id).toBe(id)
    expect(last(legacy)).toBe('c15')
    expect(last(mitte)).toBe('c6')
    const testWorlds = p => [...new Set(buildQuickTest(p, { rng: seededRandom(3) }).map(t => t.worldKey))]
    expect(testWorlds(legacy)).toEqual(['e4', 'e5', 'e6'])
    expect(testWorlds(until('c8'))).toEqual(['e7', 'e2', 'e3'])
    const words = keys => worldsOf().filter(w => keys.includes(w.key)).flatMap(w => [...worldWordKeys(w)])
    expect([...recentWorldWordKeys(until('c8'))].sort()).toEqual([...new Set(words(['e2', 'e3']))].sort())
  })
  it('wer nach der neuen Ordnung spielt, behält den Ausflug als zuletzt erlebt', () => {
    const p = oldPrefix(0)
    for (const n of PATH.filter(isRequiredStation)) {
      p[DONE_IN[n.id[0]]].push(n.id)
      if (n.type === 'chapter') expect(recapBeats(p).at(-1).chapterId).toBe(n.id)
    }
  })
  it('Rückschau am alten Gipfel nennt nur erlebte Etappen', () => {
    expect(goalRecap(PATH, 'fuji', mitte).worlds.map(w => w.world)).toEqual(['成田', '新宿', '富士'])
    expect(goalRecap(PATH, 'fuji', c20).worlds).toHaveLength(7)
  })
  it('der Heute-Kopf empfiehlt die Station am Stand, nie eine nachholbare', () => {
    for (const p of [c20, legacy, mitte]) {
      const a = nextAction({ ...p, srs: {} }, {}, { now: new Date(2026, 11, 20, 10, 0) })
      const open = openRequired(p)
      for (const b of [a.primary, a.secondary]) if (b?.node) expect(open).not.toContain(b.node.id)
    }
  })
  it('wer nach der neuen Ordnung spielt, lässt keine Lücke und bekommt jede Station als current', () => {
    const p = oldPrefix(0)
    for (const n of PATH.filter(isRequiredStation)) {
      expect(curId(p)).toBe(n.id)
      expect(openRequired(p)).toEqual([])
      p[DONE_IN[n.id[0]]].push(n.id)
    }
    expect(stationStates(PATH, p)[idx('fuji')]).toBe('done')
  })
})

// Stufe 11: Etappen-Checks. Wer eine Etappe schon fertig hatte, behält ihren Stempel.
describe('Etappen-Checks (Stufe 11) und bestehender Fortschritt', () => {
  const withoutChecks = PATH.filter(n => n.type !== 'check')
  const complete = p => etappeProgress(PATH, p).filter(e => e.total && e.done === e.total).map(e => e.etappe)
  const stampedIds = (p, settings) => Object.entries(stageStamps(p, settings)).filter(([, s]) => isStamped(s)).map(([k]) => k)
  const EXPECTED = {
    beginner: [], c20: ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7'], legacy: ['e1', 'e2', 'e3', 'e4', 'e5', 'e7'], mitte: ['e1', 'e7'],
  }
  for (const [name, prog] of Object.entries(PROFILES)) {
    it(`„${name}“: kein Stempel geht verloren, weder vor noch nach dem einmaligen Speichern`, () => {
      const settings = { stampedAtLaunch: completeStages(prog) }
      expect(settings.stampedAtLaunch).toEqual(EXPECTED[name])
      expect(complete(prog)).toEqual(EXPECTED[name])
      expect(stampedIds(prog, {})).toEqual(EXPECTED[name])        // Feld noch nicht geschrieben
      expect(stampedIds(prog, settings)).toEqual(EXPECTED[name])
      expect(canDoList({ ...prog, settings }).filter(w => w.status === 'gestempelt').map(w => w.key)).toEqual(EXPECTED[name])
      expect(stampOffer(prog, settings)).toBeNull()               // nichts drängt sich auf
    })
    it(`„${name}“: nächste Station, Zustände und Zähler wie ohne Check-Knoten`, () => {
      expect(PATH[nextOpenIndex(PATH, prog)]?.id).toBe(withoutChecks[nextOpenIndex(withoutChecks, prog)]?.id)
      const a = stationStates(PATH, prog).filter((_, i) => PATH[i].type !== 'check')
      expect(a).toEqual(stationStates(withoutChecks, prog))
      expect(requiredTally(PATH, prog)).toEqual(requiredTally(withoutChecks, prog))
    })
  }
  it('eine danach beendete Etappe ist „ready“, der Stempel kommt mit dem Check', () => {
    const settings = { stampedAtLaunch: completeStages(legacy) }
    const p = { ...legacy, completedDialogs: [...legacy.completedDialogs, 'd8'] }
    expect(stageStamps(p, settings).e6).toBe('ready')
    expect(stampOffer(p, settings)).toMatchObject({ stageId: 'e6' })
    expect(canDoList({ ...p, settings }).find(w => w.key === 'e6').status).toBe('bereit')
    expect(stageStamps({ ...p, checks: { e6: { best: 80, at: '2026-12-15', passed: true } } }, settings).e6).toBe('stamped')
  })
  it('ein nachgeholter Check ändert nicht, was zuletzt erlebt ist (Kurz-Test, Auffrisch-Deck)', () => {
    for (const [name, p] of Object.entries(PROFILES)) {
      const checks = Object.fromEntries(completeStages(p).map(k => [k, { best: 90, at: '2026-12-15', passed: true }]))
      const all = x => ({
        worlds: experiencedWorlds(x).map(w => w.key),
        test: buildQuickTest(x, { rng: seededRandom(3) }).map(t => t.id),
        words: [...recentWorldWordKeys(x)],
      })
      expect(all({ ...p, checks }), name).toEqual(all(p))
    }
  })
  it('Stempel-Angebot beim Weiterspielen: jede neu beendete Etappe, nie eine ältere, Vorab-Stationen stören nicht', () => {
    // Von jedem Stand der alten Ordnung aus bis zum Ende weiterspielen. Ausgenommen: Wer von
    // der Folge-Etappe genau ein lückenloses Anfangsstück hatte, sieht den Stempel nur auf der
    // Karte – sein Lernstand gleicht dem, der sie gerade begonnen hat.
    const unclear = { h5: 'e1', h6: 'e1', h7: 'e1', c2: 'e1', g3: 'e1', g10: 'e6' }
    for (let n = 0; n <= OLD_ORDER.length; n++) {
      const p = oldPrefix(n), at = OLD_ORDER[n - 1] || 'neu'
      const launch = completeStages(p), settings = { stampedAtLaunch: launch }
      expect(stampOffer(p, settings), at).toBeNull()
      let latest = null
      for (let i = nextOpenIndex(PATH, p); i < PATH.length; i = nextOpenIndex(PATH, p)) {
        const before = new Set(completeStages(p))
        p[DONE_IN[PATH[i].id[0]]].push(PATH[i].id)
        const o = stampOffer(p, settings)
        const fresh = completeStages(p).find(k => !before.has(k))
        if (fresh) {
          latest = fresh
          if (unclear[at] !== fresh) expect(o?.stageId, `${at} → ${PATH[i].id}`).toBe(fresh)
        }
        if (o) expect(o.stageId, `${at} → ${PATH[i].id}`).toBe(latest) // nie eine ältere
      }
    }
  })
  it('für jeden Stand im alten Pfad: gespeicherte Stempel = fertige Etappen', () => {
    for (let n = 1; n <= OLD_ORDER.length; n++) {
      const p = oldPrefix(n)
      expect(stampedIds(p, { stampedAtLaunch: completeStages(p) }), OLD_ORDER[n - 1]).toEqual(complete(p))
    }
  })
})

describe('Hinweis „Deine Reise wurde neu geordnet“', () => {
  const normal = { pending: false, startNeeded: false }
  const p = { ...c20, xpByDate: { '2026-11-01': 50 } }
  it('mit Fortschritt und noch nicht gesehen: zeigen', () => {
    expect(showReorderNote(p, {}, normal)).toBe(true)
    expect(showReorderNote({ ...p, xpByDate: {} }, {}, normal)).toBe(true)
  })
  it('gesehen, ohne Fortschritt oder erst nach der Neuordnung begonnen: nicht zeigen', () => {
    expect(showReorderNote(p, { seenReorder: REORDER_VERSION }, normal)).toBe(false)
    expect(showReorderNote(oldPrefix(0), {}, normal)).toBe(false)
    expect(showReorderNote({ ...p, xpByDate: { [REORDER_SINCE]: 50 } }, {}, normal)).toBe(false)
  })
  it('der Wiedereinstieg hat Vorrang', () => {
    expect(showReorderNote(p, {}, { pending: true })).toBe(false)
    expect(showReorderNote(p, {}, { pending: false, startNeeded: true })).toBe(false)
  })
})
