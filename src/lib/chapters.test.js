import { describe, it, expect } from 'vitest'
import { weakChapterList, chapterSrsKeys, newChapterWords, learnedChapterWords } from './chapters.js'
import { chapterFlowStart, chapterFlowStep, chapterFlowAnswer, chapterFlowAdvance, chapterFlowIsLast, RETRY_MAX } from './chapters.js'
import { chapterStarsShown, chapterStarsFaded, shouldTypeSentence } from './chapters.js'
import { currentStageIndex, srsStageIndex } from './srs.js'
import { CHAPTERS } from '../data/chapters.js'

const c1 = CHAPTERS[0], c2 = CHAPTERS[1]

// SRS-Einträge für alle Vokabeln der Kapitel mit gegebenem Intervall.
function srsFor(chapters, interval) {
  const srs = {}
  chapters.forEach(c => chapterSrsKeys(c).forEach(k => { srs[k] = { interval, reps: 3, ease: 2.5, due: '2099-01-01' } }))
  return srs
}

describe('weakChapterList (schwache Kapitel)', () => {
  it('ist leer ohne erlebte Kapitel', () => {
    expect(weakChapterList({})).toEqual([])
  })

  it('frisch erlebte Kapitel (1 Stern, keine Wiederholung) gelten als schwach', () => {
    const p = { completedChapters: [c1.id, c2.id], srs: {}, chapterStars: {} }
    expect(weakChapterList(p).map(c => c.id)).toEqual([c1.id, c2.id])
  })

  it('nach der ersten fälligen Wiederholung (Intervall 1 → 2 Sterne) nicht mehr schwach', () => {
    const p = { completedChapters: [c1.id, c2.id], srs: srsFor([c1, c2], 1), chapterStars: {} }
    expect(weakChapterList(p)).toEqual([])
  })

  it('mischt korrekt: nur das ungeübte Kapitel bleibt schwach', () => {
    const p = { completedChapters: [c1.id, c2.id], srs: srsFor([c1], 8), chapterStars: {} }
    expect(weakChapterList(p).map(c => c.id)).toEqual([c2.id])
  })

  it('gespeicherter Sterne-Höchststand zählt ebenfalls (Sterne fallen nie)', () => {
    const p = { completedChapters: [c1.id], srs: {}, chapterStars: { [c1.id]: 3 } }
    expect(weakChapterList(p)).toEqual([])
  })
})

describe('newChapterWords (nachträglich ergänzte Kapitel-Vokabeln)', () => {
  it('meldet alle Kapitel-Wörter als neu, wenn noch nichts im SRS steht', () => {
    expect(newChapterWords(c1, {})).toEqual(chapterSrsKeys(c1))
  })

  it('meldet nur Wörter ohne SRS-Eintrag – z. B. nachträglich hinzugefügte', () => {
    const keys = chapterSrsKeys(c1)
    const srs = { [keys[0]]: { interval: 4, reps: 3, ease: 2.5, due: '2099-01-01' } }
    expect(newChapterWords(c1, { srs })).toEqual(keys.slice(1))
  })

  it('ist leer, sobald jedes Kapitel-Wort einen SRS-Eintrag hat', () => {
    const srs = {}
    chapterSrsKeys(c1).forEach(k => { srs[k] = { interval: 1, reps: 1, ease: 2.5, due: '2099-01-01' } })
    expect(newChapterWords(c1, { srs })).toEqual([])
  })
})

describe('learnedChapterWords (Kapitel-Vokabeln für die Wiederholungs-Stapel)', () => {
  it('ist leer ohne erlebte Kapitel – auch wenn SRS-Einträge existieren', () => {
    const srs = { [chapterSrsKeys(c1)[0]]: { interval: 1, reps: 1, ease: 2.5, due: '2099-01-01' } }
    expect(learnedChapterWords({ srs })).toEqual([])
  })

  it('liefert nur eingeführte Wörter erlebter Kapitel (mit SRS-Eintrag)', () => {
    const keys = chapterSrsKeys(c1)
    const srs = { [keys[0]]: { interval: 1, reps: 1, ease: 2.5, due: '2099-01-01' } }
    expect(learnedChapterWords({ completedChapters: [c1.id], srs })).toEqual([keys[0]])
  })

  it('vereinigt mehrere Kapitel ohne Duplikate', () => {
    const srs = {}
    ;[...chapterSrsKeys(c1), ...chapterSrsKeys(c2)].forEach(k => { srs[k] = { interval: 1, reps: 1, ease: 2.5, due: '2099-01-01' } })
    const out = learnedChapterWords({ completedChapters: [c1.id, c2.id], srs })
    expect(out.length).toBe(new Set([...chapterSrsKeys(c1), ...chapterSrsKeys(c2)]).size)
  })
})


// Spielt ein Kapitel mit `total` Schritten durch; wrong = Schritte, die beim ersten
// Versuch falsch sind. → Liste der gespielten Schritt-Indizes bis zum Abschluss.
function playThrough(total, wrong = [], wrongInRetry = []) {
  let s = chapterFlowStart()
  const played = []
  for (let guard = 0; guard < 100 && !s.finished; guard++) {
    const i = chapterFlowStep(s)
    played.push(i)
    const ok = s.round === 'main' ? !wrong.includes(i) : !wrongInRetry.includes(i)
    s = chapterFlowAnswer(s, ok)
    s = chapterFlowAdvance(s, total)
  }
  return { played, state: s }
}

describe('Kapitel-Ablauf: Nochmal-Block (Fehler haben Folgen)', () => {
  it('keine Fehler → kein Block, direkt fertig', () => {
    const { played, state } = playThrough(5)
    expect(played).toEqual([0, 1, 2, 3, 4])
    expect(state.finished).toBe(true)
    expect(state.retry).toEqual([])
  })
  it('falsche Schritte kommen am Ende noch einmal, in ihrer Reihenfolge', () => {
    const { played } = playThrough(6, [4, 1])
    expect(played).toEqual([0, 1, 2, 3, 4, 5, 1, 4])
  })
  it(`höchstens ${RETRY_MAX} Schritte – die ersten falschen`, () => {
    const { played } = playThrough(8, [1, 2, 5, 6, 7])
    expect(played).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 1, 2, 5])
  })
  it('Fehler im Nochmal-Block verlängern nichts', () => {
    const { played, state } = playThrough(4, [0, 3], [0, 3])
    expect(played).toEqual([0, 1, 2, 3, 0, 3])
    expect(state.finished).toBe(true)
  })
  it('derselbe Schritt zählt nur einmal; richtige Antworten sammeln nichts', () => {
    let s = chapterFlowStart()
    s = chapterFlowAnswer(s, false)
    s = chapterFlowAnswer(s, false)
    s = chapterFlowAnswer(s, true)
    expect(s.missed).toEqual([0])
  })
  it('Knopftext: „abschließen“ erst beim wirklich letzten Schritt', () => {
    let s = chapterFlowStart()
    s = chapterFlowAdvance(s, 2)          // Schritt 1 (letzter der ersten Runde)
    expect(chapterFlowIsLast(s, 2)).toBe(true)
    s = chapterFlowAnswer(s, false)
    expect(chapterFlowIsLast(s, 2)).toBe(false) // danach kommt der Block
    s = chapterFlowAdvance(s, 2)
    expect(s.round).toBe('retry')
    expect(chapterFlowStep(s)).toBe(1)
    expect(chapterFlowIsLast(s, 2)).toBe(true)
    s = chapterFlowAdvance(s, 2)
    expect(s.finished).toBe(true)
    expect(chapterFlowAdvance(s, 2)).toBe(s)
  })
})

describe('Verblasste Sterne und Stufe von heute (Stufe 13)', () => {
  const T = '2026-12-15'
  const withLr = (c, interval, lr) => Object.fromEntries(chapterSrsKeys(c).map(k => [k, { interval, reps: 4, ease: 2.5, due: '2026-12-20', lr }]))
  it('currentStageIndex: erst ab einem ganzen Intervall und einer Woche Verspätung', () => {
    const e = (interval, lr) => ({ interval, reps: 4, due: '2026-01-01', lr })
    expect(currentStageIndex(e(30, '2026-11-15'), T)).toBe(3)   // pünktlich
    expect(currentStageIndex(e(30, '2026-10-20'), T)).toBe(3)   // 26 Tage drüber
    expect(currentStageIndex(e(30, '2026-10-10'), T)).toBe(2)   // 36 Tage drüber
    expect(currentStageIndex(e(30, '2026-08-10'), T)).toBe(1)   // dreifach
    expect(currentStageIndex(e(1, '2026-12-11'), T)).toBe(1)    // 3 Tage drüber: noch nicht
    expect(currentStageIndex(undefined, T)).toBe(0)
  })
  it('Bestwert bleibt, Darstellung verblasst – und kommt mit den Wiederholungen zurück', () => {
    const p = { completedChapters: [c1.id], chapterStars: { [c1.id]: 4 }, srs: withLr(c1, 30, '2026-08-01') }
    expect(chapterStarsShown(c1, p)).toBe(4)
    expect(chapterStarsFaded(c1, p, T)).toBe(true)
    expect(chapterStarsFaded(c1, { ...p, srs: withLr(c1, 30, '2026-12-01') }, T)).toBe(false)
    expect(chapterStarsFaded(c1, { ...p, completedChapters: [] }, T)).toBe(false)
    expect(chapterStarsFaded(c1, { ...p, srs: {} }, T)).toBe(false)
  })
  it('Satz tippen nur, wenn die Wörter heute noch sitzen', () => {
    const word = chapterSrsKeys(c1)[0]
    const p = lr => ({ srs: { [word]: { interval: 40, reps: 5, due: '2026-12-20', lr } } })
    const only = srsStageIndex(p(T).srs[word])
    expect(only).toBe(3)
    const typed = lr => shouldTypeSentence(word, { srs: new Proxy(p(lr).srs, { get: (t, k) => t[k] || t[word] }) }, T)
    expect(typed('2026-12-01')).toBe(true)
    expect(typed('2026-06-01')).toBe(false)
  })
})
