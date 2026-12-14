import { computeStats, localDate, dayPlus } from '../useProgress.js'

// ─── Motivation ohne Druck (DIDAKTIK.md: „kein Streak-Druck“) ────────────────
// Statt „Tage in Folge“, die nach einem verpassten Tag auf 0 fallen, zeigt die App
// „aktive Tage diese Woche x/7“ und „Lerntage gesamt“. Die Serien-Abzeichen messen
// sich an der längsten je erreichten Serie (bestStreak) und gehen so nie wieder verloren.
// computeStats bleibt in useProgress.js (der Nepali-Zweig liest dort weiter `streak`).

// Alle Tage mit XP > 0, aufsteigend sortiert.
export function activeDays(xpByDate) {
  return Object.entries(xpByDate || {}).filter(([, v]) => (v || 0) > 0).map(([d]) => d).sort()
}

// Lerntage gesamt.
export const totalActiveDays = xpByDate => activeDays(xpByDate).length

// Aktive Tage in den letzten 7 Tagen einschließlich heute (wie der Wochen-Rückblick
// und das Wochen-Diagramm, die ebenfalls die letzten 7 Tage zeigen).
export function activeDaysThisWeek(xpByDate, today = localDate()) {
  const from = dayPlus(today, -6)
  return activeDays(xpByDate).filter(d => d >= from && d <= today).length
}

// Längste Serie aufeinanderfolgender aktiver Tage, die es je gab.
export function bestStreak(xpByDate) {
  let best = 0, run = 0, prev = null
  for (const d of activeDays(xpByDate)) {
    run = prev && dayPlus(prev, 1) === d ? run + 1 : 1
    if (run > best) best = run
    prev = d
  }
  return best
}

// computeStats plus die sanften Kennzahlen.
export function learningStats(progress, today = localDate()) {
  const xp = progress?.xpByDate || {}
  return {
    ...computeStats(progress || {}),
    activeWeek: activeDaysThisWeek(xp, today),
    activeTotal: totalActiveDays(xp),
    bestStreak: bestStreak(xp),
  }
}

// Wochen-Balken des Monats-Diagramms (lib/progress.js: periodBuckets 'monat', vier
// Wochen, älteste zuerst) mit Pausen-Markierung: eine Woche ohne XP, vor der schon
// einmal gelernt wurde, ist eine „Pause“ statt eines leeren Balkens. Wochen vor dem
// allerersten Lerntag bleiben leer.
export function markPauseWeeks(buckets, xpByDate, today = localDate()) {
  const first = activeDays(xpByDate)[0]
  const n = buckets.length
  return buckets.map((b, i) => {
    const start = dayPlus(today, -((n - 1 - i) * 7 + 6))
    return { ...b, pause: b.xp === 0 && !!first && first < start }
  })
}
