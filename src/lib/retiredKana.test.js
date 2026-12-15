import { describe, it, expect } from 'vitest'
import {
  learnedItems, isRetiredKana, retiredKanaSet, kanaWordSupport, CONFUSABLE_KANA,
} from './learned.js'
import { rankDueCards, buildReviewDeck, cardClass } from './reviewPlan.js'
import { weakKanaInfo } from './weakKana.js'
import { stationCardSummary } from './today.js'
import { sentencesToSchedule } from './sentences.js'
import { completedKanaList } from './kanaStats.js'
import { srsStageIndex } from './srs.js'
import { sm2, localDate } from '../useProgress.js'
import { KANA_DATA } from '../data/kana.js'
import { WORD_BY_KANJI } from '../data/words.js'
import { CHAPTER_WORD } from '../data/chapters.js'
import { PATH } from '../data/path.js'

// Stufe 8 / Lernlogik E: Kana treten zurück. Stilllegung ist ein reiner Lese-Filter –
// srs bleibt unverändert, und die Regel ist jederzeit umkehrbar.

// Karten-Eintrag mit Intervall (Tage) → Kenntnisstufe: <7 Lernphase (1), ≥7 Vertraut (2),
// ≥30 Gefestigt (3), ≥120 Gemeistert (4).
const card = (interval, due = '2026-12-01') => ({ ease: 2.5, interval, reps: 4, due })
const NOW = new Date(2026, 11, 15, 10, 0)

// Wort-/Kapitelkarten, deren Lesung `ch` enthält (auch mit ゛/゜: が übt か mit).
const wordKeysWith = ch => [
  ...Object.entries(WORD_BY_KANJI).filter(([, w]) => w.kana.normalize('NFD').includes(ch)).map(([k]) => k),
  ...Object.entries(CHAPTER_WORD).filter(([k, w]) => !WORD_BY_KANJI[k] && w.reading.normalize('NFD').includes(ch)).map(([k]) => k),
]

describe('isRetiredKana – die zwei Regeln', () => {
  it('eigene Karte ab „Gefestigt“ (Stufe ≥ 3) → stillgelegt, darunter nicht', () => {
    expect(isRetiredKana('あ', { srs: { あ: card(30) } })).toBe(true)
    expect(isRetiredKana('あ', { srs: { あ: card(120) } })).toBe(true)
    expect(isRetiredKana('あ', { srs: { あ: card(29) } })).toBe(false)
    expect(isRetiredKana('あ', { srs: {} })).toBe(false)
  })
  it('≥ 3 Wortkarten mit Stufe ≥ 2, deren Lesung das Zeichen enthält → stillgelegt', () => {
    const keys = wordKeysWith('か')
    expect(keys.length).toBeGreaterThanOrEqual(3)
    const srs = { か: card(3) }
    keys.slice(0, 2).forEach(k => { srs[k] = card(7) })
    expect(isRetiredKana('か', { srs })).toBe(false)          // nur 2 Wörter
    srs[keys[2]] = card(3)
    expect(isRetiredKana('か', { srs })).toBe(false)          // 3. Wort erst Lernphase
    srs[keys[2]] = card(7)
    expect(isRetiredKana('か', { srs })).toBe(true)           // 3 Wörter „Vertraut“
    expect(kanaWordSupport({ srs }).get('か')).toBe(3)
  })
  it('Dakuten zählen zum Grundzeichen (が in der Lesung übt か)', () => {
    const reading = k => WORD_BY_KANJI[k]?.kana ?? CHAPTER_WORD[k]?.reading ?? ''
    const key = [...Object.keys(WORD_BY_KANJI), ...Object.keys(CHAPTER_WORD)].find(k => reading(k).includes('が') && !reading(k).includes('か'))
    expect(key).toBeTruthy()
    expect(kanaWordSupport({ srs: { [key]: card(7) } }).get('か')).toBe(1)
  })
  it('Verwechslungspaare bleiben immer im Stapel – auch gemeistert und in vielen Wörtern', () => {
    expect([...CONFUSABLE_KANA].sort()).toEqual([...'シツソンぬめるろわれね'].sort())
    for (const ch of CONFUSABLE_KANA) {
      const srs = { [ch]: card(200) }
      wordKeysWith(ch).forEach(k => { srs[k] = card(60) })
      expect(isRetiredKana(ch, { srs }), ch).toBe(false)
    }
  })
  it('eigene Karte gerade mit „Nochmal“ zurückgefallen → bleibt im Stapel (trotz vertrauter Wörter)', () => {
    const keys = wordKeysWith('さ').slice(0, 3)
    expect(keys).toHaveLength(3)
    const srs = Object.fromEntries(keys.map(k => [k, card(10)]))
    const p = { completedLessons: ['h1', 'h2', 'h3'], srs: { ...srs, さ: card(3) } }
    expect(isRetiredKana('さ', p)).toBe(true)                  // vorher: über die Wörter still
    // „Nochmal“ heute: sm2 schreibt eine untertägige Fälligkeit (Zeitstempel) und lr.
    const lapsed = { ...p, srs: { ...srs, さ: { ease: 2.3, interval: 1, reps: 2, due: '2026-12-15T14:00', lr: '2026-12-15' } } }
    expect(isRetiredKana('さ', lapsed)).toBe(false)
    const later = new Date(2026, 11, 15, 15, 0)
    const c = rankDueCards(lapsed, { now: later }).find(x => x.key === 'さ')
    expect(c?.retry).toBe(true)                                 // die Auffrischung kommt
    expect(weakKanaInfo(lapsed).weak).toBeGreaterThanOrEqual(1)
    // Auch eine gemeisterte Karte, die nach dem Rückfall noch „Gefestigt“ ist, bleibt da.
    expect(isRetiredKana('あ', { srs: { あ: { ease: 2.3, interval: 30, reps: 6, due: '2026-12-15T14:00', lr: '2026-12-15' } } })).toBe(false)
    // Auffrischung bestanden (Fälligkeit wieder ein Tag) → wieder still.
    expect(isRetiredKana('さ', { ...p, srs: { ...srs, さ: { ease: 2.3, interval: 1, reps: 3, due: '2026-12-16', lr: '2026-12-15' } } })).toBe(true)
  })
  it('nur Kana-Schlüssel: Wörter, Sätze, Grammatik sind nie „stillgelegt“', () => {
    expect(isRetiredKana('山', { srs: { 山: card(200) } })).toBe(false)
    expect(isRetiredKana('g:g1', { srs: { 'g:g1': card(200) } })).toBe(false)
  })
  it('umkehrbar und ohne Schreiben: fällt die Karte zurück, ist das Kana wieder da; srs bleibt gleich', () => {
    const srs = { あ: card(30) }
    const p = { completedLessons: ['h1'], srs }
    const before = JSON.stringify(p)
    expect(retiredKanaSet(p).has('あ')).toBe(true)
    expect(JSON.stringify(p)).toBe(before)
    expect(retiredKanaSet({ ...p, srs: { あ: card(1) } }).has('あ')).toBe(false)
  })
})

describe('Wirkung: Deck, Zähler, wackelige Kana', () => {
  // h1–h3 gelernt; あ gefestigt (still), い wackelt (Lernphase), beide fällig.
  const p = { completedLessons: ['h1', 'h2', 'h3'], srs: { あ: card(30), い: card(2), う: card(10) } }
  it('rankDueCards/buildReviewDeck ignorieren stillgelegte Kana, behalten wackelige', () => {
    const keys = rankDueCards(p, { now: NOW }).map(c => c.key)
    expect(keys).not.toContain('あ')
    expect(keys).toContain('い')
    expect(buildReviewDeck(p, { now: NOW })).not.toContain('あ')
    // learnedItems (Fleiß, Statistik) bleibt vollständig.
    expect(learnedItems(p)).toContain('あ')
  })
  it('Stations-Stand zählt stillgelegte Kana nicht als fällig', () => {
    const s = stationCardSummary({ type: 'kana', id: 'h1' }, p, { now: NOW })
    expect(s.keys).toContain('あ')          // „Kurz üben“ darf weiter alle üben
    expect(s.due).toBe(2)                   // い, う – nicht あ
  })
  it('weakKana: stillgelegte Kana gelten nie als wackelig', () => {
    const keys = wordKeysWith('お').slice(0, 3)
    expect(keys).toHaveLength(3)
    const srs = { お: card(1) }
    keys.forEach(k => { srs[k] = card(10) })
    const prog = { completedLessons: ['h1'], srs: { ...srs, あ: card(10), い: card(10), う: card(10), え: card(10) } }
    expect(weakKanaInfo(prog).weak).toBe(0)
    expect(weakKanaInfo({ ...prog, srs: { ...prog.srs, [keys[0]]: card(1) } }).weak).toBe(1)
  })
  it('ein Profil, in dem die Kana noch wackeln, behält sie alle im Stapel', () => {
    const lessons = ['h1', 'h2', 'h3', 'k1', 'k2']
    const kana = completedKanaList(lessons)
    const prog = { completedLessons: lessons, srs: Object.fromEntries(kana.map(k => [k, card(3)])) }
    expect(retiredKanaSet(prog).size).toBe(0)
    expect(rankDueCards(prog, { now: NOW }).filter(c => c.cls === 'kana')).toHaveLength(kana.length)
  })
})

// Ein „erfahrenes“ Profil: der ganze Pfad gespielt, alle 92 Kana, alle Wort- und
// Kapitelkarten und die Satzkarten im Plan. Die eigenen Hiragana-Karten sind höchstens
// „Vertraut“ (Intervall 7–29 Tage, die eigene Regel greift nie) – stillgelegt werden sie
// anfangs nur über die Wörter. Katakana stecken kaum in Wort-Lesungen (Lehnwörter fehlen
// im Wortschatz) und treten über die eigene Karte zurück (Intervall 15–75 Tage).
// Wörter 1–46 Tage, ein Teil noch in der Lernphase;
// Fälligkeiten über den Dezember verteilt. Dann 90 Tage lang jeden Tag die Wiederholung
// (Tagesumfang 30), jede Karte „Gut“.
const isHira = k => k >= '\u3040' && k <= '\u309f'
function seasonedProfile() {
  const FIELD = { kana: 'completedLessons', word: 'completedWordBlocks', grammar: 'completedGrammar', chapter: 'completedChapters', dialog: 'completedDialogs' }
  const p = { completedLessons: [], completedWordBlocks: [], completedGrammar: [], completedChapters: [], completedDialogs: [] }
  for (const n of PATH) if (FIELD[n.type]) p[FIELD[n.type]].push(n.id)
  // Alle Schlüssel, die mit vollem Plan im Umlauf wären (Kapitel-Vokabeln brauchen einen Eintrag).
  const everything = new Proxy({}, { get: () => ({ due: '2020-01-01' }) })
  const keys = [...new Set([...learnedItems({ ...p, srs: everything }), ...sentencesToSchedule(p)])]
  const day = n => `2026-12-${String(1 + n % 28).padStart(2, '0')}`
  const srs = {}
  keys.forEach((k, i) => {
    srs[k] = cardClass(k) === 'kana'
      ? { ease: 2.5, interval: isHira(k) ? 7 + (i * 7) % 23 : 15 + (i * 7) % 61, reps: 6, due: day(i * 3) }
      : { ease: 2.5, interval: 1 + (i * 11) % 46, reps: 4, due: day(i * 5) }
  })
  return { ...p, srs }
}

describe('Kana-Anteil im Wiederholungsdeck (Profil mit allen 92 Kana)', () => {
  const p0 = seasonedProfile()
  it('das Profil hat alle 92 Kana und mehrere hundert Karten', () => {
    expect(learnedItems(p0).filter(k => cardClass(k) === 'kana')).toHaveLength(92)
    expect(learnedItems(p0).length).toBeGreaterThan(350)
  })
  it('über 90 Tage Wiederholung: Kana-Anteil < 5 %', () => {
    let p = p0
    let total = 0, kana = 0
    for (let d = 0; d < 90; d++) {
      const now = new Date(2026, 11, 15 + d, 10)
      const deck = buildReviewDeck(p, { limit: 30, now })
      total += deck.length
      kana += deck.filter(k => KANA_DATA[k] && cardClass(k) === 'kana').length
      const srs = { ...p.srs }
      for (const k of deck) {
        const next = sm2(srs[k], 4)
        const due = new Date(now); due.setDate(due.getDate() + next.interval)
        srs[k] = { ...next, due: localDate(due), lr: localDate(now) }
      }
      p = { ...p, srs }
    }
    expect(total).toBeGreaterThan(300)
    expect(kana / total).toBeLessThan(0.05)
  })
  it('gemischte Lage: ein Teil der Wörter in der Lernphase, stillgelegt nur über die Wortregel', () => {
    const words = Object.entries(p0.srs).filter(([k]) => cardClass(k) !== 'kana')
    const young = words.filter(([, e]) => srsStageIndex(e) < 2).length
    expect(young / words.length).toBeGreaterThan(0.1)
    const hira = learnedItems(p0).filter(k => cardClass(k) === 'kana' && isHira(k))
    expect(hira).toHaveLength(46)
    expect(hira.every(k => srsStageIndex(p0.srs[k]) < 3)).toBe(true)
    // Fast alle Hiragana (außer Verwechslungspaaren und seltenen wie を) nur über Wörter still.
    const retired = retiredKanaSet(p0)
    expect(hira.filter(k => retired.has(k)).length).toBeGreaterThan(30)
    // Die Wortregel zählt nur Wörter ab „Vertraut“: mit allen Wörtern (auch Lernphase)
    // gezählt hätten mehr Kana genug Stützen – die Stufe macht also einen Unterschied.
    const support = kanaWordSupport(p0)
    const allWords = kanaWordSupport({ srs: Object.fromEntries(words.map(([k, e]) => [k, { ...e, interval: Math.max(7, e.interval) }])) })
    const total = m => [...m.values()].reduce((a, b) => a + b, 0)
    expect(total(allWords)).toBeGreaterThan(total(support))
  })
  it('die Verwechslungspaare bleiben dabei im Stapel', () => {
    const retired = retiredKanaSet(p0)
    for (const ch of CONFUSABLE_KANA) expect(retired.has(ch), ch).toBe(false)
    expect(retired.size).toBeGreaterThan(60)
  })
})
