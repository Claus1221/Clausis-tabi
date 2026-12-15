// ─── Etappen-Check: Wertung ──────────────────────────────────────────────────
// Rein und ohne Importe: useProgress.js (mit Nepali geteilt) rechnet hiermit, ohne die
// japanischen Daten mitzuziehen. Alles andere zum Check: lib/stageCheck.js.

// Bestanden ab 70 % richtigen Aufgaben.
export const CHECK_PASS_PERCENT = 70

// Ganzzahlig verglichen (kein Runden, kein Gleitkomma): 7/10 reicht, 6/9 (66,7 %) nicht.
export function stageCheckPassed(correct, total) {
  return total > 0 && correct * 100 >= total * CHECK_PASS_PERCENT
}

// So viele richtige Aufgaben braucht es mindestens (8 → 6, 9 → 7, 10 → 7).
export const checkNeeded = total => Math.ceil((total * CHECK_PASS_PERCENT) / 100)

export const checkPercent = (correct, total) => (total > 0 ? Math.round((correct * 100) / total) : 0)

// Was ein Durchgang an progress.checks[eX] ändert (wird per Merge geschrieben):
//   best    höchster Prozentwert
//   passed  bleibt true, wenn einmal bestanden
//   at      Tag des letzten BESTANDENEN Durchgangs (noch nie bestanden: des letzten Versuchs)
// `entry` enthält nur, was sich gegenüber `prev` ändert, und passed nur als true: Ein Gerät mit
// altem Stand (offline) löscht so mit einem schwachen Durchgang nie den Stempel, den ein
// anderes geholt hat. Ändert sich nichts, ist entry null.
// firstPass: erstes Bestehen – nur dafür gibt es XP.
export function checkPatch(prev, { correct, total }, today) {
  const ok = stageCheckPassed(correct, total)
  const was = prev?.passed === true
  const best = checkPercent(correct, total)
  const entry = {}
  if (prev?.best == null || best > prev.best) entry.best = best
  if ((ok || !was) && prev?.at !== today) entry.at = today
  if (ok) entry.passed = true
  return { entry: Object.keys(entry).length ? entry : null, firstPass: ok && !was }
}
