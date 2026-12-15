import { CHAPTER_BY_ID } from '../data/chapters.js'
import { DIALOGS } from '../data/dialogs.js'
import { sentencesForStation } from './sentences.js'
import { isNodeDone, isRequiredStation, isWaivedNode, furthestDoneIndex, goalReached, pathNodeMeta } from './path.js'

// ─── Rückschau am Ziel (Gipfel) ──────────────────────────────────────────────
// Das Ziel auf der Karte ist antippbar (Stufe 9) und zeigt, was der Abschnitt bis
// dorthin gebracht hat: Welten, erledigte Kapitel mit Sternen, gemeisterte Szenen und
// die Zahl der Sätze (s:-Karten, lib/sentences.js) der erledigten Stationen – oder,
// solange es gesperrt ist, was noch fehlt. Abschnitt = vom Reisebeginn bzw. vom
// vorigen Ziel bis zu diesem (wie goalStars). Rein, ohne React.
//
// starsOf(chapterId) → angezeigte Sterne (lib/chapters: chapterStarsShown), als
// Parameter wie bei goalStars.
// → { worlds: [{ world, sub }] (erreicht: nur Etappen mit erlebtem Kapitel/Szene; japanischer Name + deutscher Untertitel), chapters: [{ id, title, stars }], scenes: [{ id, title }],
//     sentences, missing: [Label der fehlenden Pflicht-Stationen], reached }
export function goalRecap(path, goalId, progress, starsOf = () => 0) {
  const gi = path.findIndex(n => n.type === 'goal' && n.id === goalId)
  if (gi < 0) return null
  let from = 0
  for (let i = gi - 1; i >= 0; i--) if (path[i].type === 'goal') { from = i + 1; break }
  const frontier = furthestDoneIndex(path, progress)
  const out = { worlds: [], chapters: [], scenes: [], sentences: 0, missing: [], reached: true }
  for (let i = from; i < gi; i++) {
    const n = path[i]
    if (n.world) { out.worlds.push({ world: n.world, sub: n.sub || '' }); continue }
    const done = isNodeDone(n, progress)
    if (done) {
      out.sentences += sentencesForStation(n.id).length
      if ((n.type === 'chapter' || n.type === 'dialog') && out.worlds.length) out.worlds[out.worlds.length - 1].lived = true
      if (n.type === 'chapter') out.chapters.push({ id: n.id, title: CHAPTER_BY_ID[n.id]?.title || n.id, stars: starsOf(n.id) })
      if (n.type === 'dialog') out.scenes.push({ id: n.id, title: DIALOGS.find(d => d.id === n.id)?.title || n.id })
    } else if (isRequiredStation(n) && !isWaivedNode(path, i, progress, frontier)) {
      out.missing.push(pathNodeMeta(n).label)
    }
  }
  // Welt-Überschrift vor dem Abschnitt (das Ziel liegt meist mitten in einer Welt).
  if (!out.worlds.length || path[from]?.world == null) {
    for (let i = from - 1; i >= 0; i--) if (path[i].world) { out.worlds.unshift({ world: path[i].world, sub: path[i].sub || '' }); break }
  }
  // Gleiche Regel wie auf der Karte: Ist das Ziel erreicht, fehlt nichts – auch wenn nach
  // der Neuordnung davor noch Etappen offen sind (lib/path.js: goalReached).
  out.reached = goalReached(path, gi, progress, frontier)
  if (out.reached) {
    out.missing = []
    // Unter „Geschafft!“ keine Etappe, in der noch keine Geschichte und keine Szene erlebt
    // ist (Bestandsnutzer mit altem Gipfel, aber ohne Tokyo). Die eigene Etappe immer.
    out.worlds = out.worlds.filter((w, k) => w.lived || k === out.worlds.length - 1)
  }
  out.worlds = out.worlds.map(({ world, sub }) => ({ world, sub }))
  return out
}
