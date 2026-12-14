import { describe, it, expect } from 'vitest'
import {
  DAILY_SIZES, MAX_KANA, dailySizeOf, dailyLimit, cardClass, stageWordKeys, overdueRatio,
  rankDueCards, buildReviewDeck, reviewedToday, sessionLimit, reviewSummary, isDueAt, todayDeck, cardCount, moreCount,
} from './reviewPlan.js'
import { startSession, rateCard, currentCard, isFinished } from './reviewSession.js'
import { sm2, dueItems, localDate, addDays } from '../useProgress.js'
import { learnedItems } from './learned.js'
import { KANA_DATA } from '../data/kana.js'
import c20 from '../../test/fixtures/progress-c20.json'

// Fester Zeitpunkt für alle Tests mit `now` (lokale Zeit).
const NOW = new Date(2026, 11, 14, 10, 0)
const TODAY = '2026-12-14'
const card = (due, interval = 1, extra = {}) => ({ ease: 2.5, interval, reps: 2, due, ...extra })

// Kleiner Pfad mit drei Welten: A (Kana + Natur), B (Tiere + Grammatik), C (Körper).
const PATH3 = [
  { world: 'A' }, { type: 'kana', id: 'h1' }, { type: 'kana', id: 'h2' }, { type: 'word', id: 'wb1' },
  { world: 'B' }, { type: 'word', id: 'wb2' }, { type: 'grammar', id: 'g2' },
  { world: 'C' }, { type: 'word', id: 'wb3' },
]
const NATUR = ['山', '川', '空', '星', '月']
const TIERE = ['猫', '犬', '鳥', '魚', '馬']
const KANA_H1H2 = ['あ', 'い', 'う', 'え', 'お', 'か', 'き', 'く', 'け', 'こ']

// Alles bis g2 gelernt (wb3 ist die nächste Station), jede Karte seit gestern fällig.
function profile(srsPatch = {}) {
  const srs = {}
  for (const k of [...KANA_H1H2, ...NATUR, ...TIERE, 'g:g2', 'また あとで。']) srs[k] = card('2026-12-13')
  return {
    completedLessons: ['h1', 'h2'], completedWordBlocks: ['wb1', 'wb2'], completedGrammar: ['g2'],
    extraPhrases: { 'また あとで。': { kana: 'また あとで。', de: 'Bis später.' } },
    srs: { ...srs, ...srsPatch },
  }
}

describe('Tagesumfang', () => {
  it('klein/mittel/groß = 15/30/45', () => {
    expect(DAILY_SIZES).toEqual({ klein: 15, mittel: 30, gross: 45 })
  })
  it('gespeicherte Wahl gilt', () => {
    expect(dailySizeOf({ dailySize: 'gross', dailyGoal: 50 })).toBe('gross')
    expect(dailyLimit({ dailySize: 'klein' })).toBe(15)
  })
  it('ohne Wahl aus dem Tagesziel abgeleitet: ≤ 120 klein, ≤ 250 mittel, sonst groß', () => {
    expect(dailySizeOf({ dailyGoal: 100 })).toBe('klein')
    expect(dailySizeOf({ dailyGoal: 120 })).toBe('klein')
    expect(dailySizeOf({ dailyGoal: 200 })).toBe('mittel')
    expect(dailySizeOf({ dailyGoal: 250 })).toBe('mittel')
    expect(dailySizeOf({ dailyGoal: 300 })).toBe('gross')
  })
  it('Standard ist mittel, auch bei unbekanntem Wert', () => {
    expect(dailySizeOf({})).toBe('mittel')
    expect(dailySizeOf(undefined)).toBe('mittel')
    expect(dailySizeOf({ dailySize: 'riesig' })).toBe('mittel')
  })
})

describe('Kartenarten', () => {
  it('Satz, Grammatik, Etappen-Wort, Wort, Wendung, Kana', () => {
    const ctx = { stageWords: new Set(['猫']), extra: { 'また あとで。': {} } }
    expect(cardClass('s:konbini-1', ctx)).toBe('sentence')
    expect(cardClass('g:g2', ctx)).toBe('grammar')
    expect(cardClass('猫', ctx)).toBe('stageWord')
    expect(cardClass('山', ctx)).toBe('word')
    expect(cardClass('また あとで。', ctx)).toBe('word')
    expect(cardClass('あ', ctx)).toBe('kana')
  })
  it('Wörter der zuletzt erlebten und der nächsten Welt', () => {
    const keys = stageWordKeys(profile(), PATH3)
    // zuletzt erlebt: B (g2), nächste Station wb3 in C
    for (const k of TIERE) expect(keys.has(k), k).toBe(true)
    expect(keys.has('目')).toBe(true)
    for (const k of NATUR) expect(keys.has(k), k).toBe(false)
  })
})

describe('Überfälligkeit', () => {
  it('(heute − due) / interval', () => {
    expect(overdueRatio(card('2026-12-04', 10), TODAY)).toBe(1)
    expect(overdueRatio(card('2026-12-13', 60), TODAY)).toBeCloseTo(1 / 60)
    expect(overdueRatio(card('2026-12-14T08:00', 0), TODAY)).toBe(0)
    expect(overdueRatio(undefined, TODAY)).toBe(0)
  })
  it('fällig zum festen Zeitpunkt (Tages- und Uhrzeit-Fälligkeit)', () => {
    expect(isDueAt(card('2026-12-14'), '2026-12-14T10:00')).toBe(true)
    expect(isDueAt(card('2026-12-14T09:59'), '2026-12-14T10:00')).toBe(true)
    expect(isDueAt(card('2026-12-14T14:00'), '2026-12-14T10:00')).toBe(false)
    expect(isDueAt(undefined, '2026-12-14T10:00')).toBe(true)
  })
})

describe('buildReviewDeck', () => {
  it('nur fällige Karten', () => {
    const p = profile({ 山: card('2026-12-20'), 猫: card('2026-12-14T14:00') })
    const deck = buildReviewDeck(p, { now: NOW, path: PATH3, limit: 100 })
    expect(deck).not.toContain('山')
    expect(deck).not.toContain('猫')
    expect(deck).toContain('犬')
  })
  it('Reihenfolge: Etappen-Wörter > übrige Wörter und Wendungen > Grammatik > Kana', () => {
    const deck = buildReviewDeck(profile(), { now: NOW, path: PATH3, limit: 100 })
    expect(deck.slice(0, 5).sort()).toEqual([...TIERE].sort())
    expect(deck.slice(5, 11).sort()).toEqual([...NATUR, 'また あとで。'].sort())
    expect(deck[11]).toBe('g:g2')
    // Platz ist genug: alle 10 fälligen Kana kommen dran, am Ende.
    const kana = deck.slice(12)
    expect(kana).toHaveLength(10)
    for (const k of kana) expect(KANA_DATA[k], k).toBeTruthy()
  })
  it('Kana-Grenze greift, wenn genug andere Karten fällig sind', () => {
    // 12 Nicht-Kana + 10 Kana, Platz für 15: erst alle 12 anderen, dann 3 Kana.
    const deck = buildReviewDeck(profile(), { now: NOW, path: PATH3, limit: 15 })
    expect(deck).toHaveLength(15)
    expect(deck.filter(k => KANA_H1H2.includes(k))).toHaveLength(MAX_KANA)
    expect(deck.slice(0, 12).every(k => !KANA_H1H2.includes(k))).toBe(true)
  })
  it('Kana füllen frei bleibende Plätze auf, statt liegen zu bleiben', () => {
    // 12 Nicht-Kana + 10 Kana, Platz für 17: 12 andere, 3 Kana im ersten, 2 im zweiten Durchgang.
    const deck = buildReviewDeck(profile(), { now: NOW, path: PATH3, limit: 17 })
    expect(deck).toHaveLength(17)
    expect(deck.slice(12).every(k => KANA_H1H2.includes(k))).toBe(true)
  })
  it('innerhalb einer Klasse: Lernphase/Vertraut vor Gefestigt, dann nach Überfälligkeit', () => {
    const p = profile({
      猫: card('2026-12-13', 40),   // gefestigt → nach hinten
      犬: card('2026-12-13', 2),    // ½ überfällig
      鳥: card('2026-12-04', 5),    // 2× überfällig → zuerst
      魚: card('2026-12-13', 10),   // 0,1
      馬: card('2026-12-13', 1),    // 1
    })
    const deck = buildReviewDeck(p, { now: NOW, path: PATH3, limit: 5 })
    expect(deck).toEqual(['鳥', '馬', '犬', '魚', '猫'])
  })
  it('Deckel: nie mehr als limit Karten', () => {
    expect(buildReviewDeck(profile(), { now: NOW, path: PATH3, limit: 4 })).toHaveLength(4)
    const deck = buildReviewDeck(c20, { now: NOW, limit: 30 })
    expect(deck).toHaveLength(30)
    expect(new Set(deck).size).toBe(30)
  })
  it('nur Kana fällig → Deck = min(fällig, limit)', () => {
    const onlyKana = { completedLessons: ['h1', 'h2'], srs: {} }
    const due = rankDueCards(onlyKana, { now: NOW }).length
    expect(due).toBeGreaterThan(MAX_KANA)
    expect(buildReviewDeck(onlyKana, { now: NOW, limit: 30 })).toHaveLength(Math.min(due, 30))
    expect(buildReviewDeck(onlyKana, { now: NOW, limit: 5 })).toHaveLength(5)
  })
  it('exclude lässt schon gesehene Karten weg', () => {
    const deck = buildReviewDeck(profile(), { now: NOW, path: PATH3, limit: 100, exclude: TIERE })
    for (const k of TIERE) expect(deck).not.toContain(k)
    expect(deck[0]).toBeDefined()
  })
  it('alle fälligen Karten sind in der Rangliste, auch die über dem Kana-Deckel', () => {
    expect(rankDueCards(profile(), { now: NOW, path: PATH3 })).toHaveLength(10 + 5 + 5 + 1 + 1)
  })
  it('leerer Lernstand → leeres Deck', () => {
    expect(buildReviewDeck({}, { now: NOW })).toEqual([])
    expect(buildReviewDeck(undefined, { now: NOW })).toEqual([])
  })
})

describe('Tagesumfang über den Tag', () => {
  it('heute bewertete Karten (lr) zählen gegen den Deckel', () => {
    const p = profile({ 猫: card('2026-12-20', 6, { lr: TODAY }), 犬: card('2026-12-20', 6, { lr: TODAY }), 鳥: card('2026-12-20', 6, { lr: '2026-12-13' }) })
    expect(reviewedToday(p, undefined, TODAY)).toBe(2)
    expect(sessionLimit(p, { dailySize: 'klein' }, { now: NOW })).toBe(13)
  })
  it('Tagesumfang erledigt → nichts mehr für heute, Fällige bleiben gezählt', () => {
    const srs = {}
    for (const k of [...NATUR, ...TIERE]) srs[k] = card('2026-12-20', 6, { lr: TODAY })
    const p = { ...profile(), srs: { ...profile().srs, ...srs } }
    const sum = reviewSummary({ ...p, srs: { ...p.srs } }, { dailySize: 'klein', dailyGoal: 0 }, { now: NOW })
    // 10 von 15 erledigt → 5 für heute; fällig sind noch Grammatik, Wendung, 10 Kana
    expect(sum.doneToday).toBe(10)
    expect(sum.today).toBe(5)
    expect(sum.due).toBe(12)
    expect(sum.limit).toBe(15)
  })
})

describe('Wiederholungsversuche nach „Nochmal“', () => {
  // Tagesumfang klein (15) ist schon voll: 15 Karten heute bewertet, davon
  // 猫 und 犬 mit „Nochmal“ – sie sind seit 9 Uhr wieder fällig.
  function exhausted() {
    const p = profile()
    const srs = { ...p.srs }
    for (const k of [...NATUR, ...TIERE, ...KANA_H1H2.slice(0, 5)]) srs[k] = card('2026-12-20', 6, { lr: TODAY })
    srs['猫'] = card('2026-12-14T09:00', 0, { lr: TODAY })
    srs['犬'] = card('2026-12-14T09:00', 0, { lr: TODAY })
    return { ...p, srs }
  }
  const klein = { dailySize: 'klein' }
  it('kommen trotz erschöpftem Tagesumfang am selben Tag zurück', () => {
    const p = exhausted()
    expect(sessionLimit(p, klein, { now: NOW })).toBe(0)
    expect(todayDeck(p, klein, { now: NOW, path: PATH3 }).sort()).toEqual(['犬', '猫'].sort())
    const sum = reviewSummary(p, klein, { now: NOW })
    expect(sum.today).toBe(2)
    expect(sum.doneToday).toBe(15)
  })
  it('verbrauchen den Rest des Tagesumfangs nicht', () => {
    const p = exhausted()
    // Zwei Karten weniger erledigt → 2 frei; dazu die 2 Wiederholungsversuche.
    p.srs['あ'] = card('2026-12-13'); p.srs['い'] = card('2026-12-13')
    const deck = todayDeck(p, klein, { now: NOW, path: PATH3 })
    expect(deck).toHaveLength(4)
    expect(deck).toEqual(expect.arrayContaining(['猫', '犬']))
    expect(reviewSummary(p, klein, { now: NOW }).today).toBe(4)
  })
  it('noch nicht wieder fällig → nicht im Deck', () => {
    const p = exhausted()
    expect(todayDeck(p, klein, { now: new Date(2026, 11, 14, 8, 0), path: PATH3 })).toEqual([])
  })
})

describe('cardCount', () => {
  it('Einzahl und Mehrzahl', () => {
    expect(cardCount(1)).toBe('1 Karte')
    expect(cardCount(0)).toBe('0 Karten')
    expect(cardCount(5)).toBe('5 Karten')
    expect(moreCount(1)).toBe('1 weitere Karte')
    expect(moreCount(10)).toBe('10 weitere Karten')
  })
})

// Die Kernzusage der einen Wiederholung: Nach einer Runde ist die Fällig-Zahl
// genau um die bewerteten Karten gesunken – auch bei „Nochmal“ (dann ist die
// Karte erst in ein paar Stunden wieder dran) und ohne Doppelbewertung.
describe('Fällig-Zahl nach einer Runde', () => {
  it('sinkt genau um die bewerteten Karten', () => {
    const yesterday = addDays(-1)
    const srs = {}
    for (const k of [...KANA_H1H2, ...NATUR, ...TIERE]) srs[k] = card(yesterday)
    let progress = { completedLessons: ['h1', 'h2'], completedWordBlocks: ['wb1', 'wb2'], srs }
    const learned = learnedItems(progress)
    const before = dueItems(progress, learned).length

    const deck = buildReviewDeck(progress, { limit: 8 })
    expect(deck).toHaveLength(8)
    let s = startSession(deck, deck)
    const qualities = [4, 1, 5, 3, 1, 4, 4, 4, 4, 4, 4, 4]
    const writes = []
    for (const q of qualities) {
      if (isFinished(s)) break
      const r = rateCard(s, q)
      if (r.review) {
        writes.push(r.review.key)
        // so schreibt useProgress: reviewCard
        progress = { ...progress, srs: { ...progress.srs, [r.review.key]: { ...sm2(progress.srs[r.review.key], r.review.quality), lr: localDate() } } }
      }
      s = r.state
    }
    expect(isFinished(s)).toBe(true)
    expect(new Set(writes).size).toBe(writes.length)
    expect(writes.sort()).toEqual([...deck].sort())
    expect(dueItems(progress, learned).length).toBe(before - writes.length)
    expect(reviewedToday(progress)).toBe(writes.length)
    expect(currentCard(s)).toBeUndefined()
  })
})
