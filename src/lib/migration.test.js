import { describe, it, expect } from 'vitest'
import { PATH } from '../data/path.js'
import { stationStates, nextOpenIndex, furthestDoneIndex, isNodeDone } from './path.js'
import { buildReviewDeck, rankDueCards, dailyLimit, dailySizeOf, MAX_KANA } from './reviewPlan.js'
import { getSettings } from '../useProgress.js'
import beginner from '../../test/fixtures/progress-beginner.json'
import c20 from '../../test/fixtures/progress-c20.json'
import legacy from '../../test/fixtures/progress-legacy.json'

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
const PROFILES = { beginner, c20, legacy }

// Felder → Stationstyp, wie lib/path.js sie abfragt.
const FIELDS = {
  completedLessons: 'kana', completedWordBlocks: 'word', completedGrammar: 'grammar',
  completedChapters: 'chapter', completedDialogs: 'dialog',
}

// Ein möglicher künftiger Pfad: g11 rückt weit nach vorn (wie in der Etappen-Ordnung),
// und eine neue Station wird vor c1 eingefügt. So lässt sich die Zustandsregel schon
// jetzt gegen eine Umordnung prüfen.
// (hx1 steht seit Stufe 8 wirklich vor c1 – hier wird es dafür einmal herausgenommen.)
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
  it('Stand c20: c21 ist die nächste Station, offen davor nur die neue Nachhol-Station hx1', () => {
    const s = stationStates(PATH, c20)
    expect(s[idx('c21')]).toBe('current')
    expect(openRequired(s)).toEqual(['hx1'])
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
  it('bis d8 gespielt, d9 im Üben: g12 bleibt current, nichts dazwischen wird frei', () => {
    const p = playedUntil('d8', { inclusive: true, extra: [{ type: 'dialog', id: 'd9' }] })
    const s = stationStates(PATH, p)
    expect(s[idx('d9')]).toBe('done')
    expect(s[idx('g12')]).toBe('current')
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
// nachholbar ('open'), current springt nicht zurück, Ziel und Stempel bleiben (catchUp).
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
