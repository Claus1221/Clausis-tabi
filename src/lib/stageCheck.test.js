import { describe, it, expect } from 'vitest'
import { stageCheckDeck, stageCheckPassed, checkNeeded, completeStages, stageStamp, stageStamps, stampOffer, checkNodeOf, CHECK_MIN, CHECK_MAX } from './stageCheck.js'
import { checkPatch } from './checkScore.js'
import { seededRandom, worldsOf } from './comeback.js'
import { stationStates, isNodeDone, isRequiredStation } from './path.js'
import { sentenceOfKey, sentenceTiles, trivialBuild } from './sentences.js'
import { PATH } from '../data/path.js'
import { STAGES } from '../data/stages.js'
import { SENTENCES } from '../data/sentences.js'
import { KANA_LESSON_BY_ID } from '../data/kana.js'
import { DEFAULT_PROGRESS, emptyProgress } from '../useProgress.js'

const FIELD = { kana: 'completedLessons', word: 'completedWordBlocks', grammar: 'completedGrammar', chapter: 'completedChapters', dialog: 'completedDialogs' }
// Alle Pflicht-Stationen bis einschließlich `id` erledigt.
function doneThrough(id, extra = {}) {
  const p = { completedLessons: [], completedWordBlocks: [], completedGrammar: [], completedChapters: [], completedDialogs: [], completedTalks: [], srs: {}, xpByDate: {} }
  for (const n of PATH) { if (FIELD[n.type]) p[FIELD[n.type]].push(n.id); if (n.id === id) break }
  return { ...p, ...extra }
}
const nodesOf = id => worldsOf(PATH).find(w => w.key === id).nodes
const launch = (...ids) => ({ stampedAtLaunch: ids })

describe('stageCheckDeck', () => {
  for (const stage of STAGES) {
    it(`${stage.id}: 8–10 Aufgaben, nur aus der Etappe, keine doppelt, Kann-Satz dabei`, () => {
      const ids = new Set(nodesOf(stage.id).map(n => n.id))
      const words = new Set(nodesOf(stage.id).filter(n => n.type === 'kana').flatMap(n => KANA_LESSON_BY_ID[n.id].words.map(w => w.kana)))
      for (let seed = 1; seed <= 20; seed++) {
        const deck = stageCheckDeck(stage.id, { rng: seededRandom(seed), speechSupported: true })
        expect(deck.length).toBeGreaterThanOrEqual(CHECK_MIN)
        expect(deck.length).toBeLessThanOrEqual(CHECK_MAX)
        expect(new Set(deck.map(t => t.id)).size).toBe(deck.length)
        expect(deck.some(t => t.key === `s:${stage.canDoSentence}`)).toBe(true)
        for (const t of deck) {
          if (t.kind === 'sentence') expect(ids.has(sentenceOfKey(t.key).station), t.key).toBe(true)
          else expect(words.has(t.word.kana), t.id).toBe(true)
        }
      }
    })
  }
  it('zu wenige Sätze (e1): alle Sätze, aufgefüllt mit Wort-Hörfragen auf 8', () => {
    for (const id of ['e1']) {
      const own = new Set(nodesOf(id).map(n => n.id))
      const n = SENTENCES.filter(s => own.has(s.station)).length
      expect(n).toBeLessThan(CHECK_MIN)
      const deck = stageCheckDeck(id, { rng: seededRandom(4) })
      expect(deck).toHaveLength(CHECK_MIN)
      expect(deck.filter(t => t.kind === 'sentence')).toHaveLength(n)
      for (const t of deck.filter(x => x.kind === 'word')) {
        expect(t.options.filter(o => o.kana === t.word.kana)).toHaveLength(1)
        expect(t.options.length).toBeGreaterThanOrEqual(3)
        expect(new Set(t.options.map(o => o.de)).size).toBe(t.options.length)
      }
    }
  })
  it('alle drei Formate mit Spracherkennung, ohne sie nie Sprechen', () => {
    const on = stageCheckDeck('e3', { rng: seededRandom(2), speechSupported: true }).map(t => t.format)
    expect(new Set(on)).toEqual(new Set(['listen', 'build', 'speak']))
    for (const s of STAGES) expect(stageCheckDeck(s.id, { rng: seededRandom(2) }).some(t => t.format === 'speak')).toBe(false)
  })
  it('kurze Sätze ohne eigene Ablenker bekommen fremde aus der Etappe, nie ein Füllwort', () => {
    for (const stage of STAGES) {
      const own = SENTENCES.filter(s => nodesOf(stage.id).some(n => n.id === s.station))
      const first = new Set(own.map(s => sentenceTiles(s)[0]))
      for (const t of stageCheckDeck(stage.id, { rng: seededRandom(5) }).filter(x => x.kind === 'sentence')) {
        const s = sentenceOfKey(t.key)
        expect(t.extra.length, t.key).toBe(trivialBuild(s) ? 2 : 0)
        for (const x of t.extra) {
          expect(first.has(x), x).toBe(true)
          expect([...sentenceTiles(s), 'はい', 'ちょっと', 'これ']).not.toContain(x)
        }
      }
    }
  })
  it('ohne Spracherkennung höchstens die Hälfte Hören', () => {
    for (const stage of STAGES) {
      for (let seed = 1; seed <= 20; seed++) {
        const f = stageCheckDeck(stage.id, { rng: seededRandom(seed) }).filter(t => t.kind === 'sentence').map(t => t.format)
        expect(f.filter(x => x === 'listen').length, stage.id).toBeLessThanOrEqual(f.length / 2)
      }
    }
  })
  it('mit Lernstand: kein Satz aus nie gespielten (erlassenen) Stationen, solange genug da ist', () => {
    const p = doneThrough('c12')
    p.completedDialogs = p.completedDialogs.filter(id => id !== 'd7')
    for (let seed = 1; seed < 10; seed++) {
      const deck = stageCheckDeck('e4', { rng: seededRandom(seed), progress: p })
      expect(deck.length).toBeGreaterThanOrEqual(CHECK_MIN)
      expect(deck.filter(t => t.kind === 'sentence').some(t => sentenceOfKey(t.key).station === 'd7')).toBe(false)
    }
  })
  it('unbekannte Etappe: leer', () => expect(stageCheckDeck('e99')).toEqual([]))
})

describe('Wertung', () => {
  it('bestanden ab 70 %, ganzzahlig gerechnet', () => {
    for (const [c, t, ok] of [[7, 10, true], [6, 10, false], [7, 9, true], [6, 9, false], [6, 8, true], [5, 8, false], [10, 10, true], [0, 10, false], [0, 0, false]]) {
      expect(stageCheckPassed(c, t), `${c}/${t}`).toBe(ok)
    }
    for (const t of [8, 9, 10]) { expect(stageCheckPassed(checkNeeded(t), t)).toBe(true); expect(stageCheckPassed(checkNeeded(t) - 1, t)).toBe(false) }
  })
  it('checkPatch: best und passed steigen nur, erstes Bestehen genau einmal, at = Tag des Bestehens', () => {
    const a = checkPatch(undefined, { correct: 5, total: 10 }, '2026-12-15')
    expect(a).toEqual({ entry: { best: 50, at: '2026-12-15' }, firstPass: false })
    const b = checkPatch(a.entry, { correct: 8, total: 10 }, '2026-12-16')
    expect(b).toEqual({ entry: { best: 80, at: '2026-12-16', passed: true }, firstPass: true })
    expect(checkPatch(b.entry, { correct: 2, total: 10 }, '2026-12-17')).toEqual({ entry: null, firstPass: false })
    expect(checkPatch(b.entry, { correct: 10, total: 10 }, '2026-12-18')).toEqual({ entry: { best: 100, at: '2026-12-18', passed: true }, firstPass: false })
    expect(checkPatch(b.entry, { correct: 7, total: 10 }, '2026-12-18').entry).toEqual({ at: '2026-12-18', passed: true })
  })
  it('ein nicht bestandener Durchgang schreibt nie passed – auch nicht von einem Gerät mit altem Stand', () => {
    for (const prev of [undefined, { best: 40, at: '2026-12-01' }, { best: 40, at: '2026-12-01', passed: false }, { best: 90, at: '2026-12-01', passed: true }]) {
      expect(checkPatch(prev, { correct: 5, total: 10 }, '2026-12-15').entry || {}).not.toHaveProperty('passed')
    }
  })
  it('Zurücksetzen leert checks und die Stempel von früher, nicht die übrigen Einstellungen', () => {
    expect(DEFAULT_PROGRESS.checks).toEqual({})
    expect(emptyProgress({ options: 4, stampedAtLaunch: ['e1'] }).settings).toEqual({ options: 4, stampedAtLaunch: [] })
    expect(emptyProgress({ options: 4 }).settings).toEqual({ options: 4 })
  })
})

describe('stationStates: Check-Knoten', () => {
  const state = (p, id) => stationStates(PATH, p)[PATH.indexOf(checkNodeOf(id))]
  it('gesperrt, solange Pflicht-Stationen fehlen, dann offen, bestanden erledigt', () => {
    expect(state(doneThrough('g8'), 'e1')).toBe('locked')
    expect(state(doneThrough('d1'), 'e1')).toBe('open')
    expect(state(doneThrough('d1', { checks: { e1: { best: 60, passed: false } } }), 'e1')).toBe('open')
    expect(state(doneThrough('d1', { checks: { e1: { best: 80, passed: true } } }), 'e1')).toBe('done')
  })
  it('erlassene Lücken und freie Gespräche halten ihn nicht auf', () => {
    const p = doneThrough('c12')
    p.completedLessons = p.completedLessons.filter(id => id !== 'hx1')
    expect(state(p, 'e1')).toBe('open')
  })
  it('blockiert nie: kein Check ist je die nächste Station', () => {
    for (const n of PATH.filter(isRequiredStation)) {
      const s = stationStates(PATH, doneThrough(n.id))
      PATH.forEach((x, i) => { if (x.type === 'check') expect(s[i]).not.toBe('current') })
    }
  })
})

describe('stageStamp', () => {
  const today = '2026-12-15'
  const st = (p, settings) => stageStamp('e1', p, settings, { today })
  const passed = { e1: { best: 90, at: '2026-12-01', passed: true } }
  it('none → ready → stamped', () => {
    expect(st(doneThrough('g8'), launch())).toBe('none')
    expect(st(doneThrough('d1'), launch())).toBe('ready')
    expect(st(doneThrough('d1', { checks: { e1: { best: 60, passed: false } } }), launch())).toBe('ready')
    expect(st(doneThrough('d1', { checks: passed }), launch())).toBe('stamped')
  })
  it('vor Einführung fertig (stampedAtLaunch): gestempelt ohne Check; nur diese Etappen', () => {
    const p = doneThrough('dr1')
    expect(stageStamps(p, launch('e1'), { today })).toMatchObject({ e1: 'stamped', e2: 'ready', e3: 'none' })
    // auch aus progress.settings gelesen
    expect(stageStamp('e2', { ...p, settings: launch('e1') }, undefined, { today })).toBe('ready')
  })
  it('Feld fehlt noch (erster Start): fertige Etappen gelten als gestempelt', () => {
    expect(st(doneThrough('d1'), {})).toBe('stamped')
    expect(st(doneThrough('g8'), {})).toBe('none')
  })
  it('faded: gestempelt, aber laut Kurz-Test dieser Rückkehr auffrischen', () => {
    const back = { xpByDate: { '2026-10-01': 50 }, comebackAt: today, etappeStatus: { e1: 'auffrischen' }, etappeStatusAt: today, etappeStatusKeys: ['e1'] }
    expect(st(doneThrough('d1', back), launch('e1'))).toBe('faded')
    expect(st(doneThrough('d1', { ...back, checks: passed }), launch())).toBe('faded')
    // ohne Stempel verblasst nichts
    expect(st(doneThrough('d1', back), launch())).toBe('ready')
    // seit dem Kurz-Test wieder bestanden: frischer Stempel
    expect(st(doneThrough('d1', { ...back, checks: { e1: { best: 90, at: today, passed: true } } }), launch())).toBe('stamped')
  })
  it('unbekannte Etappe und leerer Lernstand: none', () => {
    expect(stageStamp('e99', {}, {})).toBe('none')
    expect(completeStages({})).toEqual([])
    expect(completeStages(null)).toEqual([])
  })
})

describe('stampOffer: höchstens der eine frische Stempel', () => {
  it('direkt nach der Etappe, bis in der nächsten etwas erledigt ist', () => {
    expect(stampOffer(doneThrough('g8'), launch())).toBeNull()
    expect(stampOffer(doneThrough('d1'), launch())).toMatchObject({ stageId: 'e1', title: 'Ankommen', node: { id: 'check-e1' } })
    expect(stampOffer(doneThrough('h5'), launch())).toBeNull()
    expect(stampOffer(doneThrough('d1'), launch('e1'))).toBeNull()
  })
  it('für jede Etappe am Ende genau ihre eigene, auch e7 (Fuji) und e10', () => {
    for (const s of STAGES) {
      const last = nodesOf(s.id).filter(isRequiredStation).at(-1)
      const p = doneThrough(last.id)
      expect(isNodeDone(last, p)).toBe(true)
      expect(stampOffer(p, launch())?.stageId, s.id).toBe(s.id)
    }
  })
})

describe('Sätze des Gegenübers und Alltagssätze im Check (Stufe 12)', () => {
  const allDone = { completedLessons: [], completedWordBlocks: [], completedGrammar: [], completedChapters: [], completedDialogs: [], srs: {} }
  const FIELD = { kana: 'completedLessons', word: 'completedWordBlocks', grammar: 'completedGrammar', chapter: 'completedChapters', dialog: 'completedDialogs' }
  for (const s of STAGES) for (const n of nodesOf(s.id)) if (FIELD[n.type]) allDone[FIELD[n.type]].push(n.id)
  const sentencesOf = deck => deck.filter(t => t.kind === 'sentence').map(t => sentenceOfKey(t.key))
  it('nie geübte Alltagssätze kommen nicht dran, solange genug anderes da ist', () => {
    for (const id of ['e2', 'e3', 'e4', 'e6', 'e7', 'e8', 'e9', 'e10']) for (let seed = 1; seed <= 20; seed++) {
      const deck = sentencesOf(stageCheckDeck(id, { rng: seededRandom(seed), progress: allDone }))
      expect(deck.filter(s => s.source.type === 'everyday').map(s => s.id), id).toEqual([])
    }
  })
  it('geübte Alltagssätze sind dabei', () => {
    const srs = Object.fromEntries(SENTENCES.map(s => [`s:${s.id}`, { reps: 2, interval: 6, ease: 2.5, due: '2999-01-01' }]))
    const seen = [1, 2, 3, 4, 5].flatMap(seed => sentencesOf(stageCheckDeck('e6', { rng: seededRandom(seed), progress: { ...allDone, srs } })))
    expect(seen.some(s => s.source.type === 'everyday')).toBe(true)
  })
  it('höchstens drei reine Hörsätze, auch wenn fast die ganze Etappe erlassen ist', () => {
    const none = { ...allDone, completedGrammar: ['g23'], completedChapters: [], completedDialogs: [], completedWordBlocks: [], completedLessons: [] }
    for (const id of ['e3', 'e5', 'e6']) for (let seed = 1; seed <= 40; seed++) {
      const deck = stageCheckDeck(id, { rng: seededRandom(seed), progress: none })
      expect(sentencesOf(deck).filter(s => s.hearOnly).length, id).toBeLessThanOrEqual(3)
    }
  })
})
