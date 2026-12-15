import { describe, it, expect } from 'vitest'
import { comebackState, worldsOf } from './comeback.js'
import { comebackDeck, comebackOpenDeck, kanaReviewedToday, MAX_KANA, backlogKeys, strongWorldDueKeys, recentWorldWordKeys, worldWordKeys, cardClass, reviewSummary, effectiveDailyLimit, sessionLimit, rankDueCards } from './reviewPlan.js'
import { learnedItems, retiredKanaSet } from './learned.js'
import { spreadBacklogPatch, staggerPatch, dayPlus, BACKLOG_MAX_DAYS, BACKLOG_PER_DAY, backlogPerDay, backlogSpreadDays } from '../useProgress.js'
import { sm2 } from '../useProgress.js'
import { currentStageIndex } from './srs.js'
import { KANA_DATA, LESSONS } from '../data/kana.js'
import { completedKanaList } from './kanaStats.js'
import c20 from '../../test/fixtures/progress-c20.json'

// Szenario aus dem Konzept: rund 230 Karten, 8 Wochen Pause.
const NOW = new Date(2026, 11, 14, 10, 0)
const TODAY = '2026-12-14'
const LAST = dayPlus(TODAY, -56)

function longPauseProfile() {
  const extraPhrases = {}
  for (let i = 0; i < 70; i++) extraPhrases[`ことば${i}`] = { kana: `ことば${i}`, de: `Wendung ${i}`, addedAt: '2026-09-01' }
  const p = { ...c20, extraPhrases, xpByDate: { '2026-10-01': 80, [LAST]: 120 }, lastActive: LAST, comebackAt: TODAY }
  const srs = {}
  learnedItems(p).forEach((k, i) => {
    srs[k] = { ease: 2.5, interval: 10 + (i % 25), reps: 4, due: dayPlus(LAST, -(i % 20)) }
  })
  return { ...p, srs }
}

// Bewertet die Karten wie reviewCard: lr = heute, nächste Fälligkeit in der Zukunft.
function reviewAll(p, keys) {
  const srs = { ...p.srs }
  for (const k of keys) srs[k] = { ...srs[k], due: dayPlus(TODAY, 20), lr: TODAY }
  return { ...p, srs }
}

describe('Wiedereinstieg nach 8 Wochen mit ~230 Karten', () => {
  const p = longPauseProfile()
  const total = learnedItems(p).length
  it('Ausgangslage: alles fällig, Stufe lang', () => {
    expect(total).toBeGreaterThanOrEqual(220)
    // Stillgelegte Kana (Stufe 8, lib/learned.js: isRetiredKana) sind nie fällig.
    const retired = retiredKanaSet(p).size
    expect(retired).toBeGreaterThan(0)
    expect(rankDueCards(p, { now: NOW })).toHaveLength(total - retired)
    expect(comebackState(p, TODAY)).toMatchObject({ stage: 'lang', gap: 56, cards: 20, week: true })
  })

  const deck = comebackDeck(p, { stage: 'lang', limit: 20, now: NOW })
  it('Deck ≤ 20, höchstens 3 Kana, ≥ 70 % Satz- und Wortkarten der letzten beiden Etappen', () => {
    expect(deck.length).toBe(20)
    expect(new Set(deck).size).toBe(20)
    // „letzte Etappen“: so viele zurückliegende Welten, wie für 70 % nötig sind
    const recent = recentWorldWordKeys(p, { n: 4 })
    const ctx = { stageWords: recent, extra: p.extraPhrases }
    const kana = deck.filter(k => cardClass(k, ctx) === 'kana')
    expect(kana.length).toBeLessThanOrEqual(3)
    const core = deck.filter(k => ['sentence', 'stageWord'].includes(cardClass(k, ctx)))
    expect(core.length / deck.length).toBeGreaterThanOrEqual(0.7)
  })
  it('kurze Pause: normale Priorität, 15 Karten', () => {
    expect(comebackDeck(p, { stage: 'kurz', limit: 15, now: NOW })).toHaveLength(15)
  })

  const after = reviewAll(p, deck)
  const backlog = backlogKeys(after, { now: NOW })
  const patch = spreadBacklogPatch(after.srs, backlog, TODAY)
  it('Rest verteilt: jede übrige fällige Karte bekommt einen Tag in den nächsten 14 Tagen', () => {
    expect(backlog.length).toBe(total - retiredKanaSet(after).size - deck.length)
    expect(Object.keys(patch).sort()).toEqual([...backlog].sort())
    const perDay = {}
    for (const { due } of Object.values(patch)) {
      expect(due > TODAY).toBe(true)
      expect(due <= dayPlus(TODAY, BACKLOG_MAX_DAYS)).toBe(true)
      perDay[due] = (perDay[due] || 0) + 1
    }
    expect(Math.max(...Object.values(perDay))).toBeLessThanOrEqual(backlogPerDay(backlog.length))
    expect(backlogPerDay(backlog.length)).toBe(Math.max(BACKLOG_PER_DAY, Math.ceil(backlog.length / BACKLOG_MAX_DAYS)))
  })
  it('keine Karte wird vorgezogen, und die eben bewerteten bleiben unberührt', () => {
    for (const [k, { due }] of Object.entries(patch)) expect(due > after.srs[k].due).toBe(true)
    for (const k of deck) expect(patch[k]).toBeUndefined()
  })
  it('Prioritäts-Reihenfolge: wichtigere Karten früher, Kana zuletzt', () => {
    const kanaKeys = backlog.filter(k => KANA_DATA[k] && !p.extraPhrases[k])
    const firstKanaDue = Math.min(...kanaKeys.map(k => Date.parse(patch[k].due)))
    expect(patch[backlog[0]].due).toBe(dayPlus(TODAY, 1))
    expect(firstKanaDue).toBeGreaterThanOrEqual(Date.parse(patch[backlog[0]].due))
  })
  it('danach ist heute nichts mehr fällig', () => {
    const srs = { ...after.srs }
    for (const [k, v] of Object.entries(patch)) srs[k] = { ...srs[k], ...v }
    expect(reviewSummary({ ...after, srs, comebackDone: TODAY }, {}, { now: NOW }).due).toBe(0)
  })
})

describe('Rückstand: Grenzfälle', () => {
  it('„über N Tage verteilt“ (backlogSpreadDays) passt zur größten Verschiebung von spreadBacklogPatch', () => {
    for (const n of [1, 15, 16, 210, 211, 300]) {
      const keys = Array.from({ length: n }, (_, i) => `k${i}`)
      const patch = spreadBacklogPatch({}, keys, TODAY)
      const maxShift = Math.max(...Object.values(patch).map(v => Math.round((Date.parse(v.due) - Date.parse(TODAY)) / 864e5)))
      expect(backlogSpreadDays(n)).toBe(maxShift)
    }
    expect(backlogSpreadDays(0)).toBe(0)
  })
  it('mehr als 210 Karten: gleichmäßig auf 14 Tage statt alles auf den letzten', () => {
    const keys = Array.from({ length: 280 }, (_, i) => `k${i}`)
    const patch = spreadBacklogPatch({}, keys, TODAY)
    const perDay = {}
    for (const { due } of Object.values(patch)) perDay[due] = (perDay[due] || 0) + 1
    expect(Object.keys(perDay)).toHaveLength(14)
    expect(Math.max(...Object.values(perDay))).toBe(20)
  })
  it('Karte, die schon später fällig ist, bleibt; Karte ohne Eintrag bekommt einen vollständigen', () => {
    const srs = { a: { ease: 2.1, interval: 40, reps: 6, due: '2027-03-01', note: 'x' }, b: { ease: 2.1, interval: 3, reps: 3, due: '2026-11-01' } }
    const patch = spreadBacklogPatch(srs, ['a', 'b', 'c'], TODAY)
    expect(patch.a).toBeUndefined()
    expect(patch.b).toEqual({ due: dayPlus(TODAY, 1), lr: '2026-10-29' }) // ease/interval/Notiz bleiben; lr = due − interval
    expect(patch.c).toEqual({ ease: 2.5, interval: 0, reps: 0, due: dayPlus(TODAY, 1) })
  })
  it('Staffeln nach dem Kurz-Test: heute + 3 … 10 Tage, Intervalle unverändert', () => {
    const keys = Array.from({ length: 12 }, (_, i) => `k${i}`)
    const srs = Object.fromEntries(keys.map(k => [k, { ease: 2.5, interval: 30, reps: 5, due: '2026-10-01' }]))
    const patch = staggerPatch(srs, keys, TODAY)
    const offs = Object.values(patch).map(v => !('ease' in v || 'interval' in v || 'reps' in v) && Math.round((Date.parse(v.due) - Date.parse(TODAY)) / 864e5))
    expect(Math.min(...offs)).toBe(3)
    expect(Math.max(...offs)).toBe(10)
  })
})

describe('Kurz-Test: sichere Etappen staffeln', () => {
  it('nur überfällige Karten der sicheren Welt', () => {
    const p = longPauseProfile()
    const keys = strongWorldDueKeys(p, ['e8'], { now: NOW })
    expect(keys.length).toBeGreaterThan(0)
    expect(keys.length).toBeLessThan(40)
    const world = worldWordKeys(worldsOf().find(w => w.key === 'e8'))
    for (const k of keys) expect(world.has(k)).toBe(true)
  })
})

describe('Wiedereinstiegswoche', () => {
  it('Tagesumfang halbiert (30 → 15) in der Woche nach einer langen Pause', () => {
    const p = longPauseProfile()
    expect(effectiveDailyLimit(p, {}, { now: NOW })).toBe(15)
    expect(sessionLimit(p, {}, { now: NOW })).toBe(15)
    expect(effectiveDailyLimit({ ...p, comebackAt: null, xpByDate: { [dayPlus(TODAY, -1)]: 5 } }, {}, { now: NOW })).toBe(30)
  })
})

describe('Wiedereinstieg mit fast nur Kana fällig (Kana-Phase)', () => {
  // 30 gelernte, fällige Kana, sonst nichts; 3 Wochen Pause → Stufe „Pause“, 20 Karten.
  const lessons = LESSONS.filter(l => l.script === 'Hiragana').slice(0, 6).map(l => l.id)
  const kana = completedKanaList(lessons)
  const LAST3 = dayPlus(TODAY, -21)
  const base = {
    completedLessons: lessons, completedWordBlocks: [], completedChapters: [], completedGrammar: [],
    xpByDate: { [LAST3]: 40 }, lastActive: LAST3, comebackAt: TODAY,
    srs: Object.fromEntries(kana.map(k => [k, { ease: 2.5, interval: 5, reps: 3, due: dayPlus(LAST3, -1) }])),
  }
  const dueKana = rankDueCards(base, { now: NOW }).filter(c => c.cls === 'kana').map(c => c.key)

  it('Kana-Grenze gilt für den ganzen Ablauf: nach einer Runde mit 3 Kana ist der Karten-Schritt erledigt', () => {
    expect(dueKana.length).toBeGreaterThanOrEqual(25)
    const cb = comebackState(base, TODAY)
    expect(cb).toMatchObject({ stage: 'pause', cards: 20 })
    const first = comebackOpenDeck(base, cb, { now: NOW })
    expect(first.length).toBe(MAX_KANA)
    const after = reviewAll(base, first)
    expect(kanaReviewedToday(after, TODAY)).toBe(first.length)
    expect(comebackOpenDeck(after, comebackState(after, TODAY), { now: NOW })).toEqual([])
  })
  it('Nicht-Kana-Karten kommen auch nach ausgeschöpfter Kana-Grenze noch dran', () => {
    const extraPhrases = { 'こんにちは': { kana: 'こんにちは', de: 'Hallo', addedAt: '2026-09-01' } }
    const p = { ...base, extraPhrases, srs: { ...base.srs, 'こんにちは': { ease: 2.5, interval: 5, reps: 3, due: LAST3 } } }
    const reviewed = reviewAll(p, dueKana.slice(0, MAX_KANA))
    const deck = comebackOpenDeck(reviewed, comebackState(reviewed, TODAY), { now: NOW })
    expect(deck).toEqual(['こんにちは'])
  })
})

// Was bisher nur in der alten Fälligkeit steckte, überlebt das Verteilen (Stufe 13).
describe('Verteilen verliert weder die überstandene Zeit noch den Rückfall', () => {
  const real = localDateOf()
  function localDateOf() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  for (const [name, spread] of [['spreadBacklogPatch', spreadBacklogPatch], ['staggerPatch', staggerPatch]]) {
    it(`${name}: Karte ohne lr wird danach gleich bewertet wie davor`, () => {
      const e = { ease: 2.5, interval: 15, reps: 4, due: dayPlus(real, -60) }
      const after = { ...e, ...spread({ a: e }, ['a'], real).a }
      expect(after.due > real).toBe(true)
      expect(sm2(after, 4, real).interval).toBe(sm2(e, 4, real).interval)
      expect(sm2(after, 4, real).interval).toBe(60)
      expect(currentStageIndex(after, real)).toBe(currentStageIndex(e, real))
    })
    it(`${name}: alter Rückfall (nur Zeitstempel) bleibt erkennbar`, () => {
      const e = { ease: 1.96, interval: 30, reps: 4, due: `${dayPlus(real, -20)}T09:00` }
      for (const x of [e, { ...e, lapsed: false }]) {
        const after = { ...x, ...spread({ a: x }, ['a'], real).a }
        expect(after.lapsed).toBe(true)
        expect(sm2(after, 4, real).interval).toBe(7)
      }
    })
  }
})
