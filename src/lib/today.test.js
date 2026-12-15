import { describe, it, expect } from 'vitest'
import {
  nextAction, mainStationsToday, currentStation, lastOpenTalk, stationCardSummary,
  isMainStation, practiceChapter, pickNextStep, REVIEW_FIRST, BACKLOG_FACTOR, MAIN_PER_DAY,
} from './today.js'
import { chapterSrsKeys, weakChapterList } from './chapters.js'
import { pathNodeMeta } from './path.js'
import { learnedItems } from './learned.js'
import { completedKanaList } from './kanaStats.js'
import { WORD_BLOCKS } from '../data/words.js'
import { CHAPTER_BY_ID } from '../data/chapters.js'
import { PATH } from '../data/path.js'
import { sentencesForStation, sentenceKey } from './sentences.js'
import c20 from '../../test/fixtures/progress-c20.json'

// Fester Zeitpunkt (lokale Zeit) – keine echte Uhr.
const NOW = new Date(2026, 11, 14, 10, 0)
const TODAY = '2026-12-14'
const PAST = '2026-12-13'     // seit gestern fällig
const FUTURE = '2026-12-30'   // noch nicht fällig
const card = (due, extra = {}) => ({ ease: 2.5, interval: 3, reps: 2, due, ...extra })
const settings = {} // Tagesumfang mittel = 30

const FIELD = { kana: 'completedLessons', word: 'completedWordBlocks', grammar: 'completedGrammar', chapter: 'completedChapters', dialog: 'completedDialogs' }

// Lernstand: alle Pfad-Stationen bis einschließlich `id` erledigt (ohne Ziel/Überschriften).
function doneThrough(id, extra = {}) {
  const p = { completedLessons: [], completedWordBlocks: [], completedGrammar: [], completedChapters: [], completedDialogs: [], completedTalks: [], srs: {}, history: {}, xpByDate: {} }
  for (const n of PATH) {
    if (FIELD[n.type]) p[FIELD[n.type]].push(n.id)
    if (n.id === id) break
  }
  return { ...p, ...extra }
}
const allDone = extra => doneThrough(PATH[PATH.length - 1].id, extra)

// Alle gelernten Karten in den Plan: `dueKeys` fällig, der Rest in der Zukunft.
function withSrs(p, { due = 0, reviewedToday = 0 } = {}) {
  const keys = learnedItems(p)
  const srs = {}
  keys.forEach((k, i) => {
    if (i < reviewedToday) srs[k] = card(FUTURE, { lr: TODAY })
    else if (i < reviewedToday + due) srs[k] = card(PAST)
    else srs[k] = card(FUTURE)
  })
  return { ...p, srs }
}

const label = id => pathNodeMeta(PATH.find(n => n.id === id)).label
const act = (p, opts = {}) => nextAction(p, opts.settings || settings, { now: NOW, ...opts })

describe('nextAction – Weiter (Normalfall)', () => {
  it('nächste Station als einzige Aktion, ohne Fälliges kein Zweitknopf', () => {
    const a = act(withSrs(doneThrough('h2')))
    expect(a.kind).toBe('next')
    expect(a.primary).toMatchObject({ action: 'next', label: `Weiter: ${label('h3')}` })
    expect(a.primary.node.id).toBe('h3')
    expect(a.secondary).toBeNull()
    expect(a.today).toBe(0)
  })
  it('wenige fällige Karten: Weiter bleibt Primär, „N wiederholen“ als Zweitknopf', () => {
    const a = act(withSrs(doneThrough('h2'), { due: 3 }))
    expect(a.kind).toBe('next')
    expect(a.secondary).toEqual({ action: 'review', label: '3 wiederholen' })
    expect(a.today).toBe(3)
  })
  it('liefert die Kennzahlen mit, die UI braucht keine zweite Quelle', () => {
    const a = act(withSrs(doneThrough('h2'), { due: 3 }))
    expect(a).toMatchObject({ due: 3, today: 3, limit: 30, doneToday: 0 })
  })
})

describe('nextAction – Wiederholen zuerst', () => {
  it(`ab ${REVIEW_FIRST} Karten heute: Wiederholen mit Kartenzahl und Minuten`, () => {
    const p = withSrs(doneThrough('hx1'), { due: 15 }) // 15 Kana (h1–h3, hx1 ohne Karten), nächste Station c1
    const a = act(p)
    expect(a.kind).toBe('review')
    expect(a.primary).toEqual({ action: 'review', label: 'Wiederholen (15 Karten, ~6 Min.)' })
    expect(a.secondary).toMatchObject({ action: 'next', label: `Weiter: ${label('c1')}` })
    expect(a.secondary.node.id).toBe('c1')
  })
  it('14 Karten reichen nicht: Weiter bleibt Primär', () => {
    const a = act(withSrs(doneThrough('hx1'), { due: 14 }))
    expect(a.today).toBe(14)
    expect(a.kind).toBe('next')
    expect(a.secondary).toEqual({ action: 'review', label: '14 wiederholen' })
  })
  it(`Rückstand: genau ${BACKLOG_FACTOR}× Tagesumfang fällig reicht nicht, einer mehr schon`, () => {
    const klein = { dailySize: 'klein' } // 15 Karten
    // 2 heute schon bewertet → heute noch 13 (< 15)
    const exact = act(withSrs(doneThrough('h7'), { reviewedToday: 2, due: 30 }), { settings: klein })
    expect(exact).toMatchObject({ due: 30, limit: 15, today: 13, kind: 'next' })
    const more = act(withSrs(doneThrough('h7'), { reviewedToday: 2, due: 31 }), { settings: klein })
    expect(more).toMatchObject({ due: 31, today: 13, kind: 'review' })
    expect(more.primary.label).toBe('Wiederholen (13 Karten, ~5 Min.)')
  })
  it('Tagesumfang geschafft (today = 0): kein Wiederholen-Druck trotz großem Rückstand', () => {
    const p = withSrs(doneThrough('k10'), { reviewedToday: 15, due: 70 })
    const a = act(p, { settings: { dailySize: 'klein' } })
    expect(a.due).toBe(70)
    expect(a.today).toBe(0)
    expect(a.kind).toBe('next')
    expect(a.secondary).toBeNull()
  })
  it('Pluralform: 1 Karte', () => {
    // nur Rückstands-Regel kann bei einer Karte greifen: 1 Karte heute, Rückstand > 2 × 15
    const p = withSrs(doneThrough('k10'), { reviewedToday: 14, due: 40 })
    const a = act(p, { settings: { dailySize: 'klein' } })
    expect(a.today).toBe(1)
    expect(a.primary.label).toBe('Wiederholen (1 Karte, ~1 Min.)')
  })
})

describe('nextAction – höchstens eine neue Hauptstation am Tag', () => {
  const today = h => ({ history: { [TODAY]: h } })
  it('Kapitel als nächste Station, heute schon ein Kapitel: Pause statt Kapitel, Trotzdem-weiter bleibt', () => {
    const a = act(withSrs(doneThrough('hx1', today({ chapters: 1 }))))
    expect(a.kind).toBe('rest')
    expect(a.capped).toBe(true)
    expect(a.primary).toMatchObject({ action: 'rest', label: 'Für heute geschafft ✓' })
    expect(a.secondary).toMatchObject({ action: 'next', label: `Trotzdem weiter: ${label('c1')}` })
    expect(a.secondary.node.id).toBe('c1')
  })
  it('… mit fälligen Karten: Wiederholen (auch unter 15)', () => {
    const a = act(withSrs(doneThrough('hx1', today({ chapters: 1 })), { due: 3 }))
    expect(a.kind).toBe('review')
    expect(a.primary.label).toBe('Wiederholen (3 Karten, ~1 Min.)')
    expect(a.secondary.label).toBe(`Trotzdem weiter: ${label('c1')}`)
  })
  it('… schwaches Kapitel ohne fällige Karte: Pause statt wirkungsloser Übung', () => {
    // c1 heute erlebt, seine Wörter wie nach scheduleNew ab morgen eingeplant (Stufe 0
    // → 1 Stern). „Kurz üben“ bewegte nichts, der Kopf bliebe in einer Schleife stehen.
    const c1Keys = chapterSrsKeys(CHAPTER_BY_ID.c1)
    const p = withSrs(doneThrough('h7', today({ chapters: 1 })))
    c1Keys.forEach(k => { p.srs[k] = card(FUTURE, { interval: 0, reps: 0 }) })
    expect(currentStation(p).id).toBe('c2')
    expect(weakChapterList(p).map(c => c.id)).toContain('c1')
    const a = act(p)
    expect(a.kind).toBe('rest')
    expect(a.primary.label).toBe('Für heute geschafft ✓')
    expect(a.secondary.label).toBe(`Trotzdem weiter: ${label('c2')}`)
    // auch ganz ohne Plan-Einträge (Wörter nie eingeplant): nichts fällig → Pause
    expect(act(withSrs(doneThrough('h7', today({ chapters: 1 })))).kind).toBe('rest')
  })
  it('… Tagesumfang geschafft, schwaches Kapitel mit fälligen Karten: Festigen', () => {
    const c1Keys = chapterSrsKeys(CHAPTER_BY_ID.c1)
    const p = doneThrough('h7', today({ chapters: 1 }))
    const srs = {}
    // 15 Karten heute schon bewertet (Tagesumfang klein), c1-Wörter fällig mit Stufe 0
    learnedItems(p).filter(k => !c1Keys.includes(k)).forEach((k, i) => { srs[k] = i < 15 ? card(FUTURE, { lr: TODAY }) : card(FUTURE) })
    c1Keys.forEach(k => { srs[k] = card(PAST, { interval: 0, reps: 0 }) })
    const a = act({ ...p, srs }, { settings: { dailySize: 'klein' } })
    expect(a.today).toBe(0)
    expect(a.due).toBeGreaterThan(0)
    expect(a.kind).toBe('practice')
    expect(a.primary).toMatchObject({ action: 'practice', label: `Festigen: ${CHAPTER_BY_ID.c1.title}`, chapterId: 'c1' })
    expect(a.secondary.label).toBe(`Trotzdem weiter: ${label('c2')}`)
    expect(practiceChapter({ ...p, srs }, '2026-12-14T10:00').id).toBe('c1')
  })
  it('… Wiederholen geht vor Festigen (schwaches Kapitel und Fälliges)', () => {
    const p = withSrs(doneThrough('h7', today({ chapters: 1 })), { due: 3 })
    expect(weakChapterList(p).length).toBeGreaterThan(0)
    const a = act(p)
    expect(a.kind).toBe('review')
    expect(a.capped).toBe(true)
    expect(a.primary.label).toBe('Wiederholen (3 Karten, ~1 Min.)')
    expect(a.secondary.label).toBe(`Trotzdem weiter: ${label('c2')}`)
  })
  it('Wiederholungs-Szene (dr1) wird nie als neue Hauptstation zurückgehalten', () => {
    expect(isMainStation({ type: 'dialog', id: 'dr1' })).toBe(false)
    expect(isMainStation({ type: 'dialog', id: 'dr2' })).toBe(false)
    expect(isMainStation({ type: 'dialog', id: 'd3' })).toBe(true)
    expect(isMainStation({ type: 'chapter', id: 'c8' })).toBe(true)
    expect(isMainStation({ type: 'kana', id: 'h1' })).toBe(false)
    const p = withSrs(doneThrough('d3', today({ scenes: 1 })))
    expect(currentStation(p).id).toBe('dr1')
    const a = act(p)
    expect(a.kind).toBe('next')
    expect(a.primary.node.id).toBe('dr1')
  })
  it('Szene als nächste Station: heute schon eine Szene → keine zweite empfohlen', () => {
    const stars = { chapterStars: { c1: 3 } }
    const p = withSrs(doneThrough('g8', { ...stars, ...today({ scenes: 1 }) }))
    expect(currentStation(p).id).toBe('d1')
    const a = act(p)
    expect(a.kind).toBe('rest')
    expect(a.secondary.label).toBe(`Trotzdem weiter: ${label('d1')}`)
    // ohne heutige Szene: die Szene ist dran
    const free = act(withSrs(doneThrough('g8', stars)))
    expect(free.kind).toBe('next')
    expect(free.primary.node.id).toBe('d1')
  })
  it('Kapitel und Szene zählen zusammen', () => {
    expect(mainStationsToday({ history: { [TODAY]: { chapters: 1, scenes: 1, kana: 5 } } }, TODAY)).toBe(2)
    expect(mainStationsToday({ history: { [PAST]: { chapters: 3 } } }, TODAY)).toBe(0)
    expect(mainStationsToday({}, TODAY)).toBe(0)
    expect(MAIN_PER_DAY).toBe(1)
  })
  it('Kana- und Grammatik-Stationen sind keine Hauptstationen: Weiter bleibt Primär', () => {
    const kana = act(withSrs(doneThrough('h2', today({ chapters: 1, scenes: 1 }))))
    expect(kana.kind).toBe('next')
    expect(kana.primary.node.id).toBe('h3')
    const grammar = act(withSrs(doneThrough('c1', today({ chapters: 2 }))))
    expect(grammar.kind).toBe('next')
    expect(grammar.primary.node).toMatchObject({ type: 'grammar', id: 'g2' })
  })
  it('gestern geschafft zählt nicht für heute', () => {
    const a = act(withSrs(doneThrough('hx1', { history: { [PAST]: { chapters: 1 } } })))
    expect(a.kind).toBe('next')
    expect(a.primary.node.id).toBe('c1')
  })
})

describe('nextAction – Rückkehr hat Vorrang', () => {
  const away = { xpByDate: { '2026-11-01': 50 } } // 43 Tage Pause
  it('Pause erkannt: Willkommen zurück, Weiter als Zweitknopf – auch bei vielen fälligen Karten', () => {
    const p = withSrs(doneThrough('hx1', away), { due: 15 })
    const a = act(p)
    expect(a.kind).toBe('comeback')
    expect(a.primary.action).toBe('comeback')
    expect(a.secondary).toMatchObject({ action: 'next', label: `Weiter: ${label('c1')}` })
  })
  it('Rückkehr schlägt auch die Tagesregel', () => {
    const a = act(withSrs(doneThrough('hx1', { ...away, history: { [TODAY]: { chapters: 1 } } })))
    expect(a.kind).toBe('comeback')
    expect(a.secondary.label).toBe(`Weiter: ${label('c1')}`)
  })
  it('Ablauf abgeschlossen: normale Rangfolge', () => {
    const p = withSrs(doneThrough('hx1', { ...away, comebackAt: TODAY, comebackDone: TODAY }), { due: 15 })
    expect(act(p).kind).toBe('review')
  })
  it('Fixture Stand c20 mit langer Pause', () => {
    const a = act({ ...c20, xpByDate: { '2026-10-01': 80 } })
    expect(a.kind).toBe('comeback')
    expect(a.secondary.node.id).toBe(currentStation(c20).id)
  })
})

describe('nextAction – alles erledigt', () => {
  it('ohne KI-Key: alles erledigt, nichts fällig → Pause', () => {
    const a = act(withSrs(allDone()))
    expect(a.current).toBeNull()
    expect(a.kind).toBe('done')
    expect(a.primary).toEqual({ action: 'rest', label: 'Alles erledigt 🎉' })
    expect(a.secondary).toBeNull()
  })
  it('ohne KI-Key mit fälligen Karten: Alles erledigt – Wiederholen', () => {
    const a = act(withSrs(allDone(), { due: 3 }))
    expect(a.kind).toBe('done')
    expect(a.primary).toEqual({ action: 'review', label: 'Alles erledigt 🎉 – Wiederholen' })
  })
  it('mit KI-Key: frei sprechen zur zuletzt gemeisterten Szene im Pfad', () => {
    const p = withSrs(allDone(), { due: 3 })
    const a = act(p, { aiReady: true })
    const lastScene = [...PATH].reverse().find(n => n.type === 'dialog')
    expect(a.kind).toBe('talk')
    expect(a.primary.talk.sceneId).toBe(lastScene.id)
    expect(a.primary.label).toBe(`Frei sprechen: ${a.primary.talk.title}`)
    expect(a.secondary).toEqual({ action: 'review', label: '3 wiederholen' })
  })
  it('frei sprechen nur, wenn alles erledigt ist – nie statt der nächsten Station', () => {
    const a = act(withSrs(doneThrough('c3', { chapterStars: { c1: 3, c2: 3, c3: 3 } })), { aiReady: true })
    expect(a.kind).toBe('next')
  })
  it('mit KI-Key, aber ohne passendes Gespräch: weiter zu „alles erledigt“', () => {
    const path = PATH.slice(0, PATH.findIndex(n => n.id === 'h3') + 1) // keine Szene im Pfad
    const p = withSrs(doneThrough('hx1'))
    expect(lastOpenTalk(p, path)).toBeNull()
    const a = act(p, { aiReady: true, path })
    expect(a.current).toBeNull()
    expect(a.kind).toBe('done')
    expect(a.primary).toEqual({ action: 'rest', label: 'Alles erledigt 🎉' })
  })
  it('viel fällig schlägt auch frei sprechen', () => {
    expect(act(withSrs(allDone(), { due: 20 }), { aiReady: true }).kind).toBe('review')
  })
  it('lastOpenTalk: nur Gespräche zu gemeisterten Szenen', () => {
    expect(lastOpenTalk(doneThrough('hx1'))).toBeNull()
    expect(lastOpenTalk(doneThrough('d1')).sceneId).toBe('d1')
  })
})

describe('nextAction – Etappen-Stempel', () => {
  const stamp = { stampedAtLaunch: [] }
  it('Etappe fertig: „Stempel abholen“ als Zweitknopf neben Weiter, auch statt „N wiederholen“', () => {
    const a = act(withSrs(doneThrough('d1'), { due: 3 }), { settings: stamp })
    expect(a.primary.node.id).toBe('h5')
    expect(a.secondary).toMatchObject({ action: 'check', label: 'Stempel abholen: Ankommen', stageId: 'e1', node: { id: 'check-e1' } })
  })
  it('in der nächsten Etappe angekommen oder schon gestempelt: kein Hinweis mehr', () => {
    expect(act(withSrs(doneThrough('h5')), { settings: stamp }).secondary).toBeNull()
    expect(act(withSrs(doneThrough('d1')), { settings: { stampedAtLaunch: ['e1'] } }).secondary).toBeNull()
    expect(act(withSrs(doneThrough('d1', { checks: { e1: { best: 80, passed: true } } })), { settings: stamp }).secondary).toBeNull()
  })
  it('viel fällig: der Zweitknopf bleibt der Weg zur nächsten Station', () => {
    const a = act(withSrs(doneThrough('d1'), { due: 20 }), { settings: stamp })
    expect(a.kind).toBe('review')
    expect(a.secondary.action).toBe('next')
  })
  it('alles erledigt: Primär, wenn sonst nichts ansteht, sonst Zweitknopf; nur die letzte Etappe', () => {
    const a = act(withSrs(allDone()), { settings: stamp })
    expect(a.kind).toBe('check')
    expect(a.primary.label).toBe('Stempel abholen: Abschied')
    expect(act(withSrs(allDone(), { due: 3 }), { settings: stamp }).secondary.stageId).toBe('e10')
    expect(act(withSrs(allDone()), { settings: stamp, aiReady: true })).toMatchObject({ kind: 'talk', secondary: { action: 'check' } })
  })
  it('der Check ist keine Hauptstation der Tagesregel', () => {
    expect(isMainStation({ type: 'check', id: 'check-e1', optional: true })).toBe(false)
  })
  it('im Abschluss des Checks selbst wird er nicht noch einmal empfohlen', () => {
    const a = act(withSrs(allDone()), { settings: stamp })
    expect(pickNextStep(a, { skip: x => x.action === 'check' && x.stageId === 'e10' })).toBeNull()
  })
})

describe('nextAction – Zweitknopf und Reinheit', () => {
  const cases = [
    withSrs(doneThrough('h2')),
    withSrs(doneThrough('hx1'), { due: 15 }),
    withSrs(doneThrough('hx1', { history: { [TODAY]: { chapters: 1 } } })),
    withSrs(doneThrough('h7', { history: { [TODAY]: { chapters: 1 } } })),
    withSrs(doneThrough('hx1', { xpByDate: { '2026-11-01': 50 } })),
    withSrs(doneThrough('c3', { history: { [TODAY]: { scenes: 1 } } }), { due: 2 }),
    c20,
  ]
  it('gibt es eine nächste Station und empfiehlt der Kopf etwas anderes, führt der Zweitknopf dorthin', () => {
    for (const p of cases) {
      for (const aiReady of [false, true]) {
        const a = act(p, { aiReady })
        if (a.current && a.primary.action !== 'next') {
          expect(a.secondary?.action).toBe('next')
          expect(a.secondary.node).toBe(a.current)
        }
      }
    }
  })
  it('liest nur: eingefrorener Lernstand, gleiches Ergebnis bei gleichem `now`', () => {
    const deepFreeze = o => { Object.values(o).forEach(v => v && typeof v === 'object' && deepFreeze(v)); return Object.freeze(o) }
    const p = deepFreeze(withSrs(doneThrough('hx1', { history: { [TODAY]: { chapters: 1 } } }), { due: 3 }))
    const a = act(p)
    expect(act(p)).toEqual(a)
  })
  it('ohne Lernstand: die erste Station', () => {
    const a = nextAction(undefined, undefined, { now: NOW })
    expect(a.kind).toBe('next')
    expect(a.primary.node.id).toBe(PATH.find(n => n.type).id)
  })
})

describe('stationCardSummary', () => {
  it('Wortblock: Karten mit gefestigt und fällig', () => {
    const wb1 = WORD_BLOCKS.find(b => b.id === 'wb1')
    const keys = wb1.words.map(w => w.kanji)
    const srs = {
      [keys[0]]: card(FUTURE, { interval: 40 }), // gefestigt
      [keys[1]]: card(PAST, { interval: 40 }),   // gefestigt und fällig
      [keys[2]]: card(PAST),                     // fällig
    }
    const s = stationCardSummary({ type: 'word', id: 'wb1' }, { srs }, { now: NOW })
    expect(s.keys).toEqual(keys)
    expect(s).toMatchObject({ total: keys.length, firm: 2, due: 2 })
  })
  it('Kana-Lektion: ihre Zeichen; Karten ohne Plan-Eintrag gelten nicht als fällig', () => {
    const s = stationCardSummary({ type: 'kana', id: 'h1' }, { srs: {} }, { now: NOW })
    expect(s.keys).toEqual(completedKanaList(['h1']))
    expect(s).toMatchObject({ total: 5, firm: 0, due: 0 })
  })
  it('Grammatik: keine Karteikarten', () => {
    expect(stationCardSummary({ type: 'grammar', id: 'g2' }, {}, { now: NOW }).total).toBe(0)
  })
  it('Szenen: ihre Satzkarten (s:<id>); ohne Plan-Eintrag nicht fällig', () => {
    const keys = sentencesForStation('d4').map(s => sentenceKey(s.id))
    const s = stationCardSummary({ type: 'dialog', id: 'd4' }, { srs: { [keys[0]]: card(PAST) } }, { now: NOW })
    expect(s.keys).toEqual(keys)
    expect(s).toMatchObject({ total: keys.length, firm: 0, due: 1 })
  })
})

// Stufe 6: optionale Talk-Knoten ('t-dX') direkt nach den Szenen.
describe('Nachholbare Stationen (Stufe 10) drängen sich nicht auf', () => {
  it('Stand c20: empfohlen wird nur c21, nie eine Station vor dem Stand', () => {
    for (const p of [withSrs(c20), withSrs(c20, { due: 20 }), withSrs({ ...c20, history: { [TODAY]: { chapters: 1 } } })]) {
      const a = act(p)
      expect(a.current.id).toBe('c21')
      for (const b of [a.primary, a.secondary]) if (b?.action === 'next') expect(b.node.id).toBe('c21')
    }
  })
})

describe('Talk-Knoten auf der Reise', () => {
  it('ein Talk-Knoten ist keine Hauptstation (Tagesregel)', () => {
    expect(isMainStation({ type: 'talk', id: 't-d1', optional: true })).toBe(false)
  })
  it('nach einer Szene ist nie der Talk-Knoten die nächste Station', () => {
    // Bis d1 gespielt, t-d1 offen: Weiter geht es mit der Station NACH dem Talk.
    const p = doneThrough('d1')
    const a = act(p)
    expect(a.current?.type).not.toBe('talk')
    expect(a.current?.id).toBe('h5')
    expect(a.primary.node?.type).not.toBe('talk')
  })
  it('nextAction empfiehlt nirgends einen Talk-Knoten als „next“', () => {
    for (const n of PATH.filter(x => x.type === 'dialog')) {
      const a = act(doneThrough(n.id), { aiReady: true })
      for (const b of [a.primary, a.secondary]) if (b?.action === 'next') expect(b.node.type, n.id).not.toBe('talk')
    }
  })
  it('alles erledigt außer den Talks: „Frei sprechen“ bleibt die Empfehlung (lastOpenTalk)', () => {
    const a = act(withSrs(allDone()), { aiReady: true })
    expect(a.current).toBeNull()
    expect(a.kind).toBe('talk')
    expect(a.primary.talk.id).toBe('t-d9')
  })
  it('ein erledigter Talk-Knoten verschiebt den Stand nicht', () => {
    const p = doneThrough('d1', { completedTalks: ['t-d1', 't-d2'] })
    expect(currentStation(p).id).toBe('h5')
  })
})
