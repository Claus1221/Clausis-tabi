import { describe, it, expect } from 'vitest'
import { activeDays, totalActiveDays, activeDaysThisWeek, bestStreak, learningStats, markPauseWeeks } from './stats.js'

const TODAY = '2026-12-14'
const xpOn = (...days) => Object.fromEntries(days.map(d => [d, 30]))

describe('sanfte Kennzahlen statt Tage in Folge', () => {
  const xp = { ...xpOn('2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-12-09', '2026-12-11', TODAY), '2026-12-10': 0 }
  it('aktive Tage: nur Tage mit XP > 0', () => {
    expect(activeDays(xp)).toHaveLength(7)
    expect(totalActiveDays(xp)).toBe(7)
  })
  it('aktive Tage der letzten 7 Tage einschließlich heute', () => {
    expect(activeDaysThisWeek(xp, TODAY)).toBe(3)
    expect(activeDaysThisWeek(xpOn('2026-12-07'), TODAY)).toBe(0) // 8 Tage her
    expect(activeDaysThisWeek(xpOn('2026-12-08'), TODAY)).toBe(1)
  })
  it('längste Serie bleibt, auch wenn die aktuelle abgerissen ist', () => {
    expect(bestStreak(xp)).toBe(4)
    expect(bestStreak({})).toBe(0)
    expect(bestStreak(xpOn('2026-12-31', '2027-01-01', '2027-01-02'))).toBe(3) // über den Jahreswechsel
  })
  it('learningStats ergänzt computeStats', () => {
    const s = learningStats({ xpByDate: xp }, TODAY)
    expect(s).toMatchObject({ activeWeek: 3, activeTotal: 7, bestStreak: 4, totalXp: 210 })
    expect(s).toHaveProperty('level')
  })
})

describe('Pausenwochen im Monatsblick', () => {
  const buckets = [{ label: 'a', xp: 0 }, { label: 'b', xp: 40 }, { label: 'c', xp: 0 }, { label: 'd', xp: 10 }]
  it('Woche ohne XP nach dem ersten Lerntag = Pause, davor leer', () => {
    // erster Lerntag in Woche b (2026-11-24 … 2026-11-30)
    const out = markPauseWeeks(buckets, xpOn('2026-11-25', TODAY), TODAY)
    expect(out.map(b => b.pause)).toEqual([false, false, true, false])
  })
  it('Lernstand von vor dem Zeitraum: auch die erste leere Woche ist Pause', () => {
    const out = markPauseWeeks(buckets, xpOn('2026-01-01', TODAY), TODAY)
    expect(out.map(b => b.pause)).toEqual([true, false, true, false])
  })
  it('nie gelernt: keine Pause', () => {
    expect(markPauseWeeks(buckets, {}, TODAY).some(b => b.pause)).toBe(false)
  })
})
