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
function reordered() {
  const p = PATH.filter(n => n.id !== 'g11')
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
  it('Stand c20: c21 ist die nächste Station, nichts offen davor', () => {
    const s = stationStates(PATH, c20)
    expect(s[idx('c21')]).toBe('current')
    expect(s.filter(x => x === 'open')).toEqual([])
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
    expect(s.filter(x => x === 'open')).toEqual([])
  })
})
