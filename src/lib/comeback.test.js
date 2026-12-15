import { describe, it, expect } from 'vitest'
import {
  daysBetween, shiftDay, lastActiveBefore, gapDays, stageForGap, comebackState, effectiveGoal, halved,
  minutesFor, comebackSteps, nextComebackStep, recapBeats, lastMasteredScene, buildQuickTest, scoreQuickTest,
  etappeStatusPatch, refreshWorlds, quickTestDone, freshEtappeStatus, worldsOf, germanOfPrompt, seededRandom, COMEBACK_WEEK_DAYS,
  QUICK_TEST_PER_WORLD, QUICK_TEST_WORLDS, comebackMemoSteps, comebackSceneScaffold,
} from './comeback.js'
import { PATH } from '../data/path.js'
import { CHAPTER_BY_ID } from '../data/chapters.js'
import c20 from '../../test/fixtures/progress-c20.json'
import beginner from '../../test/fixtures/progress-beginner.json'

// Feste Tage – keine echte Uhr.
const TODAY = '2026-12-14'
const xpOn = (...days) => Object.fromEntries(days.map(d => [d, 50]))

describe('Datums-Arithmetik', () => {
  it('Tage zwischen zwei Daten, auch über Monats- und Jahresgrenzen', () => {
    expect(daysBetween('2026-12-05', TODAY)).toBe(9)
    expect(daysBetween('2026-10-19', TODAY)).toBe(56)
    expect(shiftDay('2026-12-30', 3)).toBe('2027-01-02')
    expect(shiftDay('2026-03-28', 2)).toBe('2026-03-30') // Sommerzeit-Wechsel stört nicht
  })
})

describe('Erkennung', () => {
  it('letzter aktiver Tag zählt nur Tage VOR heute', () => {
    const p = { xpByDate: { ...xpOn('2026-12-01', '2026-12-05'), [TODAY]: 20 } }
    expect(lastActiveBefore(p, TODAY)).toBe('2026-12-05')
    expect(gapDays(p, TODAY)).toBe(9)
  })
  it('Tage ohne XP zählen nicht', () => {
    expect(lastActiveBefore({ xpByDate: { '2026-12-10': 0, '2026-12-01': 5 } }, TODAY)).toBe('2026-12-01')
  })
  it('lastActive ergänzt xpByDate (z. B. Sitzung nur mit „Nochmal“ ohne XP)', () => {
    const p = { xpByDate: xpOn('2026-11-01'), lastActive: '2026-12-12' }
    expect(gapDays(p, TODAY)).toBe(2)
    // heute geschriebenes lastActive verschiebt die Lücke nicht
    expect(gapDays({ xpByDate: xpOn('2026-11-01'), lastActive: TODAY }, TODAY)).toBe(43)
  })
  it('nie aktiv → keine Lücke', () => {
    expect(gapDays({}, TODAY)).toBeNull()
    expect(stageForGap(null)).toBe('normal')
  })
  it('Stufen 0–3 normal, 4–13 kurz, 14–41 Pause, ab 42 lang', () => {
    expect([0, 3, 4, 13, 14, 41, 42, 300].map(stageForGap))
      .toEqual(['normal', 'normal', 'kurz', 'kurz', 'pause', 'pause', 'lang', 'lang'])
  })
})

describe('comebackState', () => {
  it('neue Rückkehr nach 9 Tagen: kurz, startNeeded, offen, 15 Karten, keine halbe Woche', () => {
    const s = comebackState({ xpByDate: xpOn('2026-12-05') }, TODAY)
    expect(s).toMatchObject({ stage: 'kurz', gap: 9, at: TODAY, startNeeded: true, pending: true, done: false, week: false, cards: 15 })
  })
  it('gap bleibt nach der ersten XP des Tages stabil', () => {
    const before = comebackState({ xpByDate: xpOn('2026-10-19'), comebackAt: TODAY }, TODAY)
    const after = comebackState({ xpByDate: { ...xpOn('2026-10-19'), [TODAY]: 30 }, lastActive: TODAY, comebackAt: TODAY }, TODAY)
    expect(before).toMatchObject({ stage: 'lang', gap: 56, startNeeded: false })
    expect(after).toEqual(before)
  })
  it('über mehrere Tage stabil: Stufe aus der Lücke vor comebackAt, Ablauf bleibt bis zu 5 Tage offen', () => {
    const p = { xpByDate: { ...xpOn('2026-11-20', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14') }, comebackAt: '2026-12-10' }
    const s = comebackState(p, '2026-12-12')
    expect(s).toMatchObject({ stage: 'pause', gap: 20, at: '2026-12-10', startNeeded: false, pending: true, week: true, cards: 20 })
    const late = comebackState(p, shiftDay('2026-12-10', COMEBACK_WEEK_DAYS))
    expect(late).toMatchObject({ stage: 'pause', pending: false, week: false })
  })
  it('abgeschlossen: comebackDone ≥ comebackAt beendet den Ablauf, die Woche bleibt', () => {
    const p = { xpByDate: { ...xpOn('2026-11-20'), '2026-12-10': 40 }, comebackAt: '2026-12-10', comebackDone: '2026-12-10' }
    expect(comebackState(p, '2026-12-11')).toMatchObject({ done: true, pending: false, week: true })
  })
  it('ein altes comebackDone gilt nicht für eine neue Rückkehr', () => {
    const p = { xpByDate: xpOn('2026-11-01'), comebackAt: '2026-10-01', comebackDone: '2026-10-02' }
    expect(comebackState(p, TODAY)).toMatchObject({ stage: 'lang', startNeeded: true, pending: true, done: false })
  })
  it('regelmäßig Lernende und Neue: normal', () => {
    expect(comebackState({ xpByDate: xpOn('2026-12-12', '2026-12-13') }, TODAY).stage).toBe('normal')
    expect(comebackState({}, TODAY).stage).toBe('normal')
  })
  it('ein abgelaufenes comebackAt einer längst vergangenen kurzen Pause stört nicht', () => {
    const p = { xpByDate: xpOn('2026-11-01', '2026-11-10', '2026-12-13'), comebackAt: '2026-11-10', comebackDone: '2026-11-10' }
    expect(comebackState(p, TODAY)).toMatchObject({ stage: 'kurz', pending: false, week: false })
  })
})

describe('Wiedereinstiegswoche', () => {
  it('halbiert Tagesziel und Umfang ab Stufe Pause', () => {
    expect(halved(30)).toBe(15)
    expect(halved(45)).toBe(23)
    const pause = { xpByDate: xpOn('2026-11-20'), comebackAt: TODAY }
    expect(effectiveGoal(pause, 200, TODAY)).toBe(100)
    expect(effectiveGoal({ xpByDate: xpOn('2026-12-05'), comebackAt: TODAY }, 200, TODAY)).toBe(200) // kurz: voll
  })
  it('„Heute ca. 6 Min.“ für 15 Karten', () => {
    expect(minutesFor(15)).toBe(6)
  })
})

describe('Ablauf', () => {
  it('Schritte je Stufe', () => {
    expect(comebackSteps('kurz')).toEqual(['cards'])
    expect(comebackSteps('pause')).toEqual(['recap', 'cards', 'scene'])
    expect(comebackSteps('lang')).toEqual(['test', 'recap', 'cards', 'scene'])
  })
  it('fehlender Stoff entfällt', () => {
    expect(comebackSteps('lang', { hasRecap: false, hasScene: false, hasTest: false })).toEqual(['cards'])
  })
  it('nächster offener Schritt, danach finish', () => {
    const steps = comebackSteps('lang')
    expect(nextComebackStep(steps, {})).toBe('test')
    expect(nextComebackStep(steps, { test: true })).toBe('recap')
    expect(nextComebackStep(steps, { test: true, recap: true, cards: true })).toBe('scene')
    expect(nextComebackStep(steps, new Set(steps))).toBe('finish')
  })
})

describe('Inhalte', () => {
  it('Rückblick: die letzten 3 Story-Beats bis zum am weitesten erledigten Kapitel', () => {
    const beats = recapBeats(c20)
    expect(beats).toHaveLength(3)
    expect(beats[beats.length - 1].chapterId).toBe('c20')
    const c20Story = CHAPTER_BY_ID.c20.steps.filter(s => s.kind === 'story')
    expect(beats[beats.length - 1].text).toBe(c20Story[c20Story.length - 1].text)
    // Erklär-Zeilen sind keine Handlung – in keinem Kapitel
    const all = recapBeats({ completedChapters: Object.keys(CHAPTER_BY_ID) }, { count: 999 })
    expect(all.filter(b => /^(Neu|Schon bekannt)\b/.test(b.text))).toEqual([])
    expect(recapBeats({ completedChapters: ['c4'] }).every(b => b.jp)).toBe(true)
  })
  it('ohne erledigtes Kapitel kein Rückblick', () => {
    expect(recapBeats({ completedChapters: [] })).toEqual([])
  })
  it('zuletzt gemeisterte Szene ohne Wiederholungs-Knoten', () => {
    expect(lastMasteredScene(c20).id).toBe('d8')
    expect(lastMasteredScene({ completedDialogs: ['d1', 'dr1'] }).id).toBe('d1')
    expect(lastMasteredScene({ completedDialogs: [] })).toBeNull()
  })
  it('deutsche Vorgabe aus dem Satzbau-Prompt', () => {
    expect(germanOfPrompt('Bilde den Satz: „Das ist ein Berg."')).toBe('Das ist ein Berg.')
    expect(germanOfPrompt('Bilde: „Ich schaue in den Himmel.“')).toBe('Ich schaue in den Himmel.')
    expect(germanOfPrompt('ohne Zitat')).toBeNull()
  })
  it('jeder Satzbau-Prompt im Bestand liefert eine deutsche Vorgabe', () => {
    for (const c of Object.values(CHAPTER_BY_ID)) {
      for (const s of c.steps) if (s.kind === 'build') expect(germanOfPrompt(s.prompt), `${c.id}: ${s.prompt}`).toBeTruthy()
    }
  })
})

describe('Kurz-Test', () => {
  const tasks = buildQuickTest(c20, { rng: seededRandom(7) })
  it('höchstens 12 Aufgaben, je höchstens 4 aus den letzten 3 Welten mit erledigten Kapiteln', () => {
    expect(tasks.length).toBeLessThanOrEqual(QUICK_TEST_WORLDS * QUICK_TEST_PER_WORLD)
    expect(tasks.length).toBeGreaterThanOrEqual(10)
    const worlds = [...new Set(tasks.map(t => t.worldKey))]
    // c20 ist nach der alten Ordnung gespielt: der Fuji (e7) liegt dort vor Tokyo.
    expect(worlds).toEqual(['e5', 'e6', 'e8'])
    for (const w of worlds) expect(tasks.filter(t => t.worldKey === w).length).toBeLessThanOrEqual(QUICK_TEST_PER_WORLD)
    // Welten mit genug Stoff bekommen volle vier Aufgaben
    expect(tasks.filter(t => t.worldKey === 'e8').length).toBe(QUICK_TEST_PER_WORLD)
  })
  it('alle drei Aufgabenarten kommen vor', () => {
    expect(new Set(tasks.map(t => t.kind))).toEqual(new Set(['listen', 'build', 'scene']))
  })
  it('Hör-Aufgaben: drei verschiedene Bedeutungen, die richtige dabei', () => {
    for (const t of tasks.filter(x => x.kind === 'listen')) {
      expect(t.options).toHaveLength(3)
      expect(new Set(t.options).size).toBe(3)
      expect(t.options).toContain(t.answer)
      expect(t.say).not.toMatch(/\(/) // keine Furigana-Klammern in der Aussprache
    }
  })
  it('kein Satz zweimal in einer Welt', () => {
    for (const w of new Set(tasks.map(t => t.worldKey))) {
      const keys = tasks.filter(t => t.worldKey === w).map(t => t.say || t.step.tr || t.id)
      expect(new Set(keys).size).toBe(keys.length)
    }
  })
  it('Anfänger ohne Prüfstoff: kein Test', () => {
    expect(buildQuickTest({ completedChapters: [] })).toEqual([])
    expect(Array.isArray(buildQuickTest(beginner))).toBe(true)
  })
  it('Wertung je Welt: < 50 % auffrischen, 50–80 % ok, > 80 % sicher', () => {
    const t = [
      ...[1, 2, 3, 4].map(i => ({ id: `a${i}`, worldKey: 'A', world: 'A' })),
      ...[1, 2, 3, 4].map(i => ({ id: `b${i}`, worldKey: 'B', world: 'B' })),
      ...[1, 2, 3, 4].map(i => ({ id: `c${i}`, worldKey: 'C', world: 'C' })),
    ]
    const res = { a1: true, b1: true, b2: true, b3: true, c1: true, c2: true, c3: true, c4: true }
    const scores = scoreQuickTest(t, res)
    expect(scores.map(s => [s.key, s.status])).toEqual([['A', 'auffrischen'], ['B', 'ok'], ['C', 'sicher']])
    expect(etappeStatusPatch(scores)).toEqual({ A: 'auffrischen', B: 'ok', C: 'sicher' })
  })
  // Rückkehr heute nach langer Pause, Kurz-Test heute gemacht.
  const back = { ...c20, xpByDate: xpOn('2026-10-01'), lastActive: '2026-10-01', comebackAt: TODAY }
  it('Welten zum Auffrischen samt Kapitel zum Üben', () => {
    const p = { ...back, etappeStatusAt: TODAY, etappeStatus: { e8: 'auffrischen', e7: 'ok' } }
    expect(refreshWorlds(p, { today: TODAY })).toEqual([{ key: 'e8', world: '友達', sub: 'Mit Yuki unterwegs', chapterId: 'c20' }])
  })
  it('Kurz-Test erledigt, sobald etappeStatusAt ab dem Tag der Rückkehr gesetzt ist (übersteht einen App-Neustart)', () => {
    expect(quickTestDone({ etappeStatusAt: TODAY }, TODAY)).toBe(true)
    expect(quickTestDone({ etappeStatusAt: '2026-12-16' }, TODAY)).toBe(true)
    expect(quickTestDone({ etappeStatusAt: '2026-10-01' }, TODAY)).toBe(false)
    expect(quickTestDone({}, TODAY)).toBe(false)
    expect(quickTestDone({ etappeStatusAt: TODAY }, null)).toBe(false)
  })
  it('„auffrischen“ aus dem Kurz-Test einer früheren Rückkehr gilt nicht mehr', () => {
    const status = { e8: 'auffrischen' }
    const old = { ...back, etappeStatusAt: '2026-08-01', etappeStatus: status }
    expect(freshEtappeStatus(old, TODAY)).toEqual({})
    expect(refreshWorlds(old, { today: TODAY })).toEqual([])
    // ohne Test-Datum (oder ganz ohne Rückkehr) ebenfalls nicht
    expect(refreshWorlds({ ...back, etappeStatus: status }, { today: TODAY })).toEqual([])
    expect(freshEtappeStatus({ ...c20, xpByDate: xpOn('2026-12-13'), etappeStatusAt: TODAY, etappeStatus: status }, TODAY)).toEqual({})
  })
  it('nur die Welten des aktuellen Kurz-Tests gelten (etappeStatusKeys), ältere Einträge der Map nicht', () => {
    // Map per Deep-Merge: e7 stammt aus einem früheren Test, diesmal nur e8 geprüft.
    const p = { ...back, etappeStatusAt: TODAY, etappeStatusKeys: ['e8'], etappeStatus: { e7: 'auffrischen', e8: 'ok' } }
    expect(freshEtappeStatus(p, TODAY)).toEqual({ e8: 'ok' })
    expect(refreshWorlds(p, { today: TODAY })).toEqual([])
    // Lernstand ohne das neue Feld: ganze Map wie bisher
    const legacy = { ...back, etappeStatusAt: TODAY, etappeStatus: { e7: 'auffrischen' } }
    expect(freshEtappeStatus(legacy, TODAY)).toEqual({ e7: 'auffrischen' })
  })
  it('Welt-Schlüssel sind eindeutig', () => {
    const keys = worldsOf(PATH).map(w => w.key)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('Ablauf-Memo und Szenen-Hilfe', () => {
  it('gespeicherte Schritte zählen nur für dieselbe Rückkehr', () => {
    const p = { comebackMemo: { at: TODAY, steps: ['recap', 'scene'] } }
    expect(comebackMemoSteps(p, TODAY)).toEqual({ recap: true, scene: true })
    expect(comebackMemoSteps(p, '2026-12-15')).toEqual({})
    expect(comebackMemoSteps({}, TODAY)).toEqual({})
    expect(comebackMemoSteps({ comebackMemo: { at: TODAY } }, TODAY)).toEqual({})
    expect(comebackMemoSteps(p, null)).toEqual({})
  })
  it('Szene im Wiedereinstieg wird nie schwerer: gleiche Stufe, nach langer Pause eine leichter', () => {
    for (const s of ['voll', 'mittel', 'frei']) {
      expect(comebackSceneScaffold('kurz', s)).toBe(s)
      expect(comebackSceneScaffold('pause', s)).toBe(s)
    }
    expect(comebackSceneScaffold('lang', 'frei')).toBe('mittel')
    expect(comebackSceneScaffold('lang', 'mittel')).toBe('voll')
    expect(comebackSceneScaffold('lang', 'voll')).toBe('voll')
    expect(comebackSceneScaffold('pause', undefined)).toBe('voll')
  })
})
