import { useContext, useRef } from 'react'
import { ProgressCtx } from '../state/ProgressContext.js'

// ─── „Nur fällige Karten bewegen den Plan“ – an EINER Stelle ─────────────────
// Alle Karteikarten-Übungen (SRSQuiz, MixQuiz/MixStep, CardPractice auf der Reise, auch
// Grammatik-Karten über GrammarSrsCard) schreiben ihre Bewertungen nur über diesen Hook in
// den Wiederholungsplan (reviewCard). Regeln:
//   • Nur Karten, die beim Start der Übung fällig waren, bewegen den Plan. Sonst ließe
//     sich das Intervall (und damit die Kapitel-Sterne) am selben Tag durch mehrfaches
//     Durchspielen hochpumpen – freies Üben bringt den Plan nicht durcheinander.
//   • Jede Karte höchstens EINMAL je Übung, mit ihrer ERSTEN Bewertung.
// Die Wiederholung (SRSQuiz) entscheidet „fällig + erste Bewertung“ schon über ihre
// Sitzungsregeln (lib/reviewSession.js: pending/rateCard) und reicht das Ergebnis als
// { wasDue } herein; der Hook ist dann nur noch die eine Schreibstelle (doppelt hält
// besser: auch hier geht keine Karte zweimal in den Plan). Die anderen Übungen geben
// beim Start die fälligen Schlüssel als Schnappschuss mit (dueKeys).
// XP vergeben die Übungen weiter selbst – je Verwendung wie bisher.

// Reiner Kern (ohne React), damit die Regel ohne Rendern testbar ist.
export function createReviewGate(dueKeys) {
  return { due: new Set(dueKeys || []), moved: new Set() }
}

// Darf diese Bewertung den Plan bewegen? Merkt sich die Karte dann als bewegt.
// wasDue (optional) übersteuert den Schnappschuss – z. B. aus reviewSession.rateCard.
export function passReviewGate(gate, key, { wasDue } = {}) {
  const due = wasDue ?? gate.due.has(key)
  if (!due || gate.moved.has(key)) return false
  gate.moved.add(key)
  return true
}

// dueKeys: Array oder Funktion (einmal beim ersten Rendern ausgewertet = Schnappschuss
// beim Start der Übung). → { rate(key, quality, { wasDue }?) → true, wenn reviewCard
// lief; moved = so viele Karten hat diese Übung bisher im Plan bewegt }.
export function useReview(dueKeys) {
  const { reviewCard } = useContext(ProgressCtx)
  const gate = useRef(null)
  if (!gate.current) gate.current = createReviewGate(typeof dueKeys === 'function' ? dueKeys() : dueKeys)
  const rate = (key, quality, opts) => {
    if (!passReviewGate(gate.current, key, opts)) return false
    reviewCard(key, quality)
    return true
  }
  return { rate, moved: gate.current.moved.size }
}
