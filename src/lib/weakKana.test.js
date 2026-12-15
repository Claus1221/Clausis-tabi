import { describe, it, expect } from 'vitest'
import { weakKanaInfo, WEAK_KANA_SHARE, WEAK_KANA_MIN } from './weakKana.js'
import { completedKanaList } from './kanaStats.js'
import { LESSONS } from '../data/kana.js'

// Karten-Eintrag mit einem bestimmten Intervall (Tage) – die Kenntnisstufe hängt nur daran.
const card = interval => ({ ease: 2.5, interval, reps: 3, due: '2099-01-01' })
const lessons = ['h1', 'h2']                     // 10 Hiragana
const kana = completedKanaList(lessons)
const srsWith = (weakCount) => Object.fromEntries(kana.map((k, i) => [k, card(i < weakCount ? 3 : 30)]))

describe('weakKanaInfo – sollen die Schrift-Werkzeuge aufgeklappt sein?', () => {
  it('nichts gelernt → nicht schwach (Werkzeuge bleiben zu)', () => {
    expect(weakKanaInfo({})).toEqual({ learned: 0, weak: 0, share: 0, isWeak: false })
    expect(weakKanaInfo(null).isWeak).toBe(false)
  })
  it('frisch gelernt, noch ohne Plan-Eintrag → alle wackeln', () => {
    const r = weakKanaInfo({ completedLessons: lessons, srs: {} })
    expect(r.learned).toBe(10)
    expect(r.weak).toBe(10)
    expect(r.isWeak).toBe(true)
  })
  it('Schwelle: ab 30 % wackeliger Kana (Stufe < 2) aufgeklappt, darunter zu', () => {
    expect(WEAK_KANA_SHARE).toBe(0.3)
    expect(weakKanaInfo({ completedLessons: lessons, srs: srsWith(3) }).isWeak).toBe(true)  // 3/10
    expect(weakKanaInfo({ completedLessons: lessons, srs: srsWith(2) }).isWeak).toBe(false) // 2/10
    expect(weakKanaInfo({ completedLessons: lessons, srs: srsWith(0) })).toMatchObject({ weak: 0, isWeak: false })
  })
  it('Lernphase (Intervall < 7 Tage) und vergessene Karten (Intervall 0) zählen als wackelig, Vertraut nicht', () => {
    const srs = srsWith(0)
    srs[kana[0]] = card(0)   // heute vergessen
    srs[kana[1]] = card(6)   // Lernphase
    srs[kana[2]] = card(7)   // Vertraut – sitzt
    srs[kana[3]] = { note: 'nur eine Notiz' } // ohne Fälligkeit = noch nicht eingeplant
    expect(weakKanaInfo({ completedLessons: lessons, srs }).weak).toBe(3)
  })
  it(`weniger als ${WEAK_KANA_MIN} gelernte Kana → nie aufgeklappt (Erkennen/Hören brauchen 4 Zeichen)`, () => {
    // Nur Karten ungelernter Lektionen im Plan: die zählen nicht mit.
    expect(weakKanaInfo({ completedLessons: [], srs: { あ: card(0) } }).isWeak).toBe(false)
    // Eine kurze Lektion (z. B. や・ゆ・よ) allein: alles wackelt, aber zu wenig für einen Drill.
    const short = LESSONS.find(l => l.kana.length < WEAK_KANA_MIN)
    const r = weakKanaInfo({ completedLessons: [short.id], srs: {} })
    expect(r).toMatchObject({ learned: short.kana.length, weak: short.kana.length, share: 1, isWeak: false })
  })
})
