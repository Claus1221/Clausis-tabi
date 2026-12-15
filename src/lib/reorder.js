import { PATH } from '../data/path.js'
import { isNodeDone } from './path.js'

// ─── Hinweis „Deine Reise wurde neu geordnet“ (Stufe 10) ─────────────────────
// Rein, ohne React. Gesehen-Merker: settings.seenReorder = REORDER_VERSION.
export const REORDER_VERSION = 1
// Ab diesem Tag (lokal) kennt man nur noch die neue Ordnung.
export const REORDER_SINCE = '2026-12-16'

// Zeigen? Nur wer schon mindestens eine Station erledigt, vor der Neuordnung begonnen
// (frühester Tag in xpByDate; ohne Tage: im Zweifel ja) und den Hinweis noch nicht
// gesehen hat. Der Wiedereinstieg nach einer Pause (cb = comebackState) hat Vorrang:
// Solange er offen ist oder gerade beginnt, wartet der Hinweis.
export function showReorderNote(progress, settings, cb, path = PATH) {
  if (cb?.pending || cb?.startNeeded) return false
  if ((settings?.seenReorder || 0) >= REORDER_VERSION) return false
  if (!path.some(n => n.type && isNodeDone(n, progress))) return false
  const first = Object.keys(progress?.xpByDate || {}).sort()[0]
  return !first || first < REORDER_SINCE
}
