import { describe, it, expect } from 'vitest'
import { dayPlus, localDate, elapsedDays, sm2, addDays, addHours, localDateTime, LAPSE_RETRY_HOURS, dueKana, dueItems, computeStats, isDeniedError, emptyProgress, DEFAULT_PROGRESS, progressView, afterListenerError } from './useProgress.js'

// Werte unten sind von Hand anhand der sm2()-Formel nachgerechnet (siehe
// useProgress.js), nicht aus der Implementierung zurückgewonnen.
describe('sm2 (SRS-Algorithmus)', () => {
  it('startet eine neue Karte bei Erfolg mit Intervall 1 Tag und unverändertem Ease', () => {
    const r = sm2(undefined, 4) // quality=4 ("Gut") lässt ease laut Formel unverändert (Delta=0)
    expect(r.reps).toBe(1)
    expect(r.interval).toBe(1)
    expect(r.ease).toBe(2.5)
    expect(r.due).toBe(addDays(1))
  })

  it('zweite erfolgreiche Wiederholung springt auf 6 Tage', () => {
    const first = sm2(undefined, 4)
    const second = sm2(first, 4)
    expect(second.reps).toBe(2)
    expect(second.interval).toBe(6)
    expect(second.due).toBe(addDays(6))
  })

  it('dritte Erfolgs-Wiederholung: Intervall = vorheriges Intervall × Ease, gerundet', () => {
    let card = sm2(undefined, 4) // reps=1, interval=1, ease=2.5
    card = sm2(card, 4)          // reps=2, interval=6, ease=2.5
    const third = sm2(card, 4)   // reps=3, interval=round(6×2.5)=15
    expect(third.reps).toBe(3)
    expect(third.interval).toBe(15)
    expect(third.due).toBe(addDays(15))
  })

  it('Vergessen (quality<3) fällt nur eine Kenntnisstufe zurück, nicht auf 0', () => {
    // Karte in Stufe „Gefestigt" (Intervall 45, zwischen den Grenzen 30 und 120).
    const established = { ease: 2.5, interval: 45, reps: 5, due: addDays(0) }
    const r = sm2(established, 1)
    expect(r.interval).toBe(7) // fällt auf die Untergrenze der Stufe „Vertraut" (7 Tage)
    expect(r.reps).toBe(4)     // Multiplikator-Pfad bleibt erhalten (reps-1, min. 2)
    expect(r.ease).toBeCloseTo(1.96, 2)
    // Untertägiger Wiederholungsschritt: in ein paar Stunden erneut fällig
    // (Zeitstempel-Format), nicht erst morgen. Obergrenze statt Gleichheit,
    // damit ein Minutenwechsel zwischen den beiden Aufrufen den Test nicht kippt.
    expect(r.due).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    expect(r.due > localDateTime()).toBe(true)
    expect(r.due <= addHours(LAPSE_RETRY_HOURS)).toBe(true)
  })

  it('Ease-Faktor fällt nie unter die Grenze 1.3', () => {
    let card
    for (let i = 0; i < 20; i++) card = sm2(card, 3) // viele "Schwer"-Bewertungen in Folge
    expect(card.ease).toBeCloseTo(1.3, 2)
  })
})

describe('sm2 nach langer Pause (Stufe 13)', () => {
  const TODAY = localDate()
  const ago = n => dayPlus(TODAY, -n)
  it('lange Pause, sicher gewusst: mindestens 80 % der überstandenen Tage', () => {
    // 15 Tage geplant, 100 Tage vergangen: 15×2.5=38 → 80
    const r = sm2({ ease: 2.5, interval: 15, reps: 3, due: ago(85), lr: ago(100) }, 4)
    expect(r.interval).toBe(80)
    expect(r.due).toBe(addDays(80))
    expect('lapsed' in r).toBe(false)
  })
  it('pünktlich wiederholt: wie bisher Intervall × Ease', () => {
    expect(sm2({ ease: 2.5, interval: 15, reps: 3, due: TODAY, lr: ago(15) }, 4).interval).toBe(38)
  })
  it('ohne lr zählt due − interval; verteilte Fälligkeiten täuschen nicht, wenn lr da ist', () => {
    expect(elapsedDays({ interval: 10, due: ago(40) })).toBe(50)
    expect(elapsedDays({ interval: 10, due: dayPlus(TODAY, 3), lr: ago(60) })).toBe(60)
    expect(elapsedDays({ interval: 10, due: dayPlus(TODAY, 30) })).toBe(0)
    expect(elapsedDays(undefined)).toBe(0)
    expect(elapsedDays({ note: 'x' })).toBe(0)
    expect(sm2({ ease: 2.5, interval: 10, reps: 3, due: ago(90) }, 5).interval).toBe(80)
  })
  it('„Schwer“ und nie bestandene Karten bekommen nichts angerechnet', () => {
    expect(sm2({ ease: 2.5, interval: 15, reps: 3, due: ago(85), lr: ago(100) }, 3).interval).toBe(38)
    expect(sm2({ ease: 2.5, interval: 0, reps: 0, due: ago(90) }, 4).interval).toBe(1)
    expect(sm2({ note: 'nur Notiz' }, 4).interval).toBe(1)
  })
  it('nach „Nochmal“ bringt das nächste Bestehen höchstens 7 Tage, danach normal weiter', () => {
    const lapse = sm2({ ease: 2.5, interval: 200, reps: 8, due: TODAY, lr: ago(200) }, 1)
    expect(lapse).toMatchObject({ interval: 30, lapsed: true })
    const pass = sm2({ ...lapse, lr: TODAY }, 4)
    expect(pass).toMatchObject({ interval: 7, due: addDays(7), lapsed: false })
    const again = sm2({ ...pass, due: TODAY, lr: ago(7) }, 4)
    expect(again.interval).toBe(Math.round(7 * pass.ease))
  })
  it('auch wenn zwischen Vergessen und Bestehen Wochen liegen', () => {
    const lapse = { ...sm2({ ease: 2.5, interval: 45, reps: 5, due: TODAY }, 1), lr: ago(60) }
    expect(sm2(lapse, 5).interval).toBe(7)
  })
  it('ältere App-Version auf einem zweiten Gerät: „T“ zählt auch neben lapsed: false', () => {
    const r = sm2({ ease: 2.3, interval: 30, reps: 8, due: `${TODAY}T10:00`, lr: TODAY, lapsed: false }, 4)
    expect(r).toMatchObject({ interval: 7, lapsed: false })
  })
  it('Rückfall von vor dem Update (nur untertägige Fälligkeit, kein Feld) zählt auch', () => {
    const r = sm2({ ease: 2, interval: 30, reps: 4, due: `${ago(1)}T09:00`, lr: ago(1) }, 4)
    expect(r).toMatchObject({ interval: 7, lapsed: false })
  })
})

describe('dueKana', () => {
  it('ist ein Alias von dueItems (alter Name bleibt gültig)', () => {
    expect(dueKana).toBe(dueItems)
    expect(dueItems({ srs: { 'g:g1': { due: addDays(3) } } }, ['g:g1', '山'])).toEqual(['山'])
  })

  it('eine Karte ohne SRS-Eintrag gilt als fällig', () => {
    const due = dueKana({ srs: {} }, ['あ'])
    expect(due).toContain('あ')
  })

  it('eine Karte mit zukünftiger Fälligkeit ist nicht fällig', () => {
    const due = dueKana({ srs: { 'あ': { due: addDays(5) } } }, ['あ'])
    expect(due).not.toContain('あ')
  })

  it('eine Karte mit vergangener Fälligkeit ist fällig', () => {
    const due = dueKana({ srs: { 'あ': { due: addDays(-1) } } }, ['あ'])
    expect(due).toContain('あ')
  })

  it('Tages-Fälligkeit „heute" gilt ab Tagesbeginn (gemischter Formatvergleich)', () => {
    const due = dueKana({ srs: { 'あ': { due: addDays(0) } } }, ['あ'])
    expect(due).toContain('あ')
  })

  it('Zeitstempel-Fälligkeit: vergangene Uhrzeit fällig, zukünftige nicht', () => {
    const past = dueKana({ srs: { 'あ': { due: '2020-01-01T08:00' } } }, ['あ'])
    expect(past).toContain('あ')
    const future = dueKana({ srs: { 'あ': { due: addHours(2) } } }, ['あ'])
    expect(future).not.toContain('あ')
  })
})

describe('computeStats', () => {
  it('Level beginnt bei 1 und steigt alle 1000 XP', () => {
    expect(computeStats({ xpByDate: {} }).level).toBe(1)
    expect(computeStats({ xpByDate: { '2020-01-01': 999 } }).level).toBe(1)
    expect(computeStats({ xpByDate: { '2020-01-01': 1000 } }).level).toBe(2)
  })
})

describe('isDeniedError (gesperrt bei offener App)', () => {
  it('erkennt nur permission-denied', () => {
    expect(isDeniedError({ code: 'permission-denied' })).toBe(true)
  })
  it('ignoriert andere Fehler', () => {
    expect(isDeniedError({ code: 'unavailable' })).toBe(false)
    expect(isDeniedError(undefined)).toBe(false)
    expect(isDeniedError(new Error('x'))).toBe(false)
  })
})

describe('emptyProgress', () => {
  it('setzt jedes Lernstand-Feld zurück und behält nur die Einstellungen', () => {
    const e = emptyProgress({ options: 4 })
    expect(Object.keys(e).sort()).toEqual(Object.keys(DEFAULT_PROGRESS).sort())
    expect(e.settings).toEqual({ options: 4 })
    expect(e.srs).toEqual({}); expect(e.completedLessons).toEqual([])
  })
})

describe('progressView (kein Stand einer anderen Sprache sichtbar)', () => {
  const data = { ...DEFAULT_PROGRESS, completedLessons: ['h1'] }
  it('gleicher Schlüssel mit Snapshot: Daten, nicht am Laden, Rechnen erlaubt', () => {
    expect(progressView({ key: 'u|ja', data, known: true }, 'u|ja'))
      .toEqual({ progress: data, loading: false, canCompute: true })
  })
  it('gleicher Schlüssel, Fehler vor dem ersten Snapshot: Standardwerte, nicht am Laden, Rechnen gesperrt', () => {
    expect(progressView({ key: 'u|ja', data: DEFAULT_PROGRESS, known: false }, 'u|ja'))
      .toEqual({ progress: DEFAULT_PROGRESS, loading: false, canCompute: false })
  })
  it('anderer Schlüssel: Standardwerte, am Laden, Rechnen gesperrt', () => {
    expect(progressView({ key: 'u|ja', data, known: true }, 'u|ne'))
      .toEqual({ progress: DEFAULT_PROGRESS, loading: true, canCompute: false })
  })
  it('noch nichts geladen: Standardwerte, am Laden, Rechnen gesperrt', () => {
    expect(progressView(null, 'u|ja')).toEqual({ progress: DEFAULT_PROGRESS, loading: true, canCompute: false })
  })
})

describe('afterListenerError', () => {
  it('behält bereits geladene Daten desselben Schlüssels', () => {
    const prev = { key: 'u|ja', data: { ...DEFAULT_PROGRESS, completedLessons: ['h1'] }, known: true }
    expect(afterListenerError(prev, 'u|ja')).toBe(prev)
  })
  it('ohne Daten für den Schlüssel: Standardwerte, aber unbekannter Stand', () => {
    expect(afterListenerError(null, 'u|ja')).toEqual({ key: 'u|ja', data: DEFAULT_PROGRESS, known: false })
    const other = { key: 'u|ne', data: DEFAULT_PROGRESS, known: true }
    expect(afterListenerError(other, 'u|ja')).toEqual({ key: 'u|ja', data: DEFAULT_PROGRESS, known: false })
  })
})

describe('DEFAULT_PROGRESS', () => {
  it('ist tief eingefroren (wird als Live-Zustand geteilt)', () => {
    expect(Object.isFrozen(DEFAULT_PROGRESS)).toBe(true)
    for (const v of Object.values(DEFAULT_PROGRESS)) expect(Object.isFrozen(v)).toBe(true)
  })
})

describe('Wiedereinstieg: neue Felder nur optional', () => {
  it('lastActive, comebackAt, comebackDone leer, etappeStatus leeres Objekt – reset leert sie mit', () => {
    expect(DEFAULT_PROGRESS).toMatchObject({ lastActive: null, comebackAt: null, comebackDone: null, etappeStatus: {}, etappeStatusAt: null })
    expect(emptyProgress()).toMatchObject({ lastActive: null, comebackAt: null, comebackDone: null, etappeStatus: {}, etappeStatusAt: null })
  })
  it('dayPlus rechnet auf Tages-Strings, auch über Monats- und Jahresgrenzen', () => {
    expect(dayPlus('2026-12-14', 1)).toBe('2026-12-15')
    expect(dayPlus('2026-12-31', 1)).toBe('2027-01-01')
    expect(dayPlus('2026-03-01', -1)).toBe('2026-02-28')
    expect(dayPlus('2026-12-14T09:30', 14)).toBe('2026-12-28')
  })
})
