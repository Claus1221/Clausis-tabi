import { KANA_LESSON_BY_ID } from '../data/kana.js'
import { WORD_BLOCKS } from '../data/words.js'
import { GRAMMAR } from '../data/grammar.js'
import { CHAPTER_BY_ID } from '../data/chapters.js'
import { DIALOGS } from '../data/dialogs.js'
import { TALK_BY_ID } from '../data/talks.js'

// Reine Pfad-Logik der Reise-Karte (kein React). Gegenstück zu src/ne/lib/path.js.
// Der Lernstand hängt an IDs, nicht an Positionen: isNodeDone fragt nur die
// completed*-Listen ab. Wo eine Station im Pfad steht, entscheidet allein
// stationStates – deshalb darf der Pfad umsortiert werden, ohne dass etwas verloren geht.

// Welches Fortschritts-Feld eine Station abhakt. 'talk' (freies Gespräch nach einer
// Szene, ID 't-dX') nutzt das bestehende completedTalks. Das Ziel ('goal') und der
// Etappen-Check ('check') haben kein Feld: das Ziel leitet stationStates ab, der
// Check bekommt sein Feld mit Schritt 11.
const DONE_FIELD = {
  kana: 'completedLessons',
  word: 'completedWordBlocks',
  grammar: 'completedGrammar',
  chapter: 'completedChapters',
  dialog: 'completedDialogs',
  talk: 'completedTalks',
}

export function isNodeDone(node, progress) {
  const field = node && DONE_FIELD[node.type]
  return !!field && (progress?.[field] || []).includes(node.id)
}

export function pathNodeMeta(node) {
  // Kana-Lektion; die Sonder-Lektion hx1 (keine eigenen Grundzeichen) zeigt が.
  if (node.type === 'kana') {
    const l = KANA_LESSON_BY_ID[node.id]
    if (!l) return { face: 'あ', label: 'Kana', kind: 'Hiragana' }
    if (!l.kana.length) return { face: l.cards?.[0]?.face || 'が', label: l.sub || l.title, kind: 'Kleine Zeichen' }
    return { face: l.kana[0], label: l.title, kind: l.script }
  }
  if (node.type === 'word') { const b = WORD_BLOCKS.find(x => x.id === node.id); return { face: b.words[0].kanji, label: b.title, kind: 'Wörter' } }
  if (node.type === 'grammar') { const g = GRAMMAR.find(x => x.id === node.id); return { face: g.glyph, label: g.title, kind: 'Grammatik' } }
  if (node.type === 'chapter') { const c = CHAPTER_BY_ID[node.id]; return { face: '物', label: c ? c.title : 'Geschichte', kind: 'Kapitel' } }
  if (node.type === 'dialog') { const d = DIALOGS.find(x => x.id === node.id); return { face: '話', label: d ? d.title : 'Gespräch', kind: 'Gespräch' } }
  // Freies Gespräch nach einer Szene (optional, braucht einen eigenen KI-Key).
  if (node.type === 'talk') { const t = TALK_BY_ID[node.id]; return { face: '談', label: t ? t.title : 'Frei sprechen', kind: 'Gespräch frei' } }
  return { face: '富', label: 'Gipfel', kind: 'Ziel' }
}

// ─── Stationszustände ────────────────────────────────────────────────────────
// Station = Pfad-Eintrag mit Typ (keine Welt-Überschrift). Inhalt = Station außer dem
// Ziel. Pflicht = Inhalt ohne optional:true – nur Pflicht-Stationen bestimmen, wie weit
// jemand ist, und nur sie können 'current' werden.
const isStation = n => !!n && !n.world && !!n.type
const isContent = n => isStation(n) && n.type !== 'goal'
const isRequired = n => isContent(n) && !n.optional
// Für Zähler außerhalb dieser Datei (Reise-Kopf, Mein Japanisch): Pflicht-Station?
export const isRequiredStation = isRequired

// Stationstypen, die sich auch AUSSERHALB der Reise abschließen lassen: Szenen
// ('dialog') und freie Gespräche ('talk') laufen auch im Üben-Tab („Situationen“,
// lib/situations.js – freigegeben nach denselben Zuständen wie hier, also auch die
// 'current'-Szene). Sie dürfen den Stand nicht verschieben, sonst würden Pflicht-
// Stationen dazwischen still 'open' und der Pfad ließe sich überspringen.
const OFF_PATH_TYPES = new Set(['dialog', 'talk'])
const marksFrontier = n => isRequired(n) && !OFF_PATH_TYPES.has(n.type)

// Stand: Index der am weitesten hinten liegenden erledigten Pflicht-Station, die nur
// über die Reise abgeschlossen werden kann (siehe OFF_PATH_TYPES), sonst -1.
export function furthestDoneIndex(path, progress) {
  for (let i = path.length - 1; i >= 0; i--) {
    if (marksFrontier(path[i]) && isNodeDone(path[i], progress)) return i
  }
  return -1
}

// Index der nächsten offenen Station ('current'): die erste nicht erledigte
// Pflicht-Station HINTER dem am weitesten erledigten Knoten. So wirft eine Station,
// die neu VOR dem bisherigen Stand eingefügt wird, niemanden zurück – sie wird
// 'open' (nachholbar). Gibt es dahinter nichts mehr, aber noch Lücken davor, wird die
// erste Lücke 'current', damit nie „alles geschafft" angezeigt wird, solange etwas fehlt.
// Alles erledigt → path.length.
export function nextOpenIndex(path, progress) {
  const frontier = furthestDoneIndex(path, progress)
  const open = i => isRequired(path[i]) && !isNodeDone(path[i], progress)
  for (let i = frontier + 1; i < path.length; i++) if (open(i)) return i
  for (let i = 0; i < frontier; i++) if (open(i)) return i
  return path.length
}

// ─── Nachholbare Stationen (catchUp: true) ───────────────────────────────────
// Eine Station, die nachträglich VOR den Stand vieler Lernender eingefügt wurde (z. B.
// hx1 „Kleine Zeichen & Striche“). Für Neue ist sie eine ganz normale Pflicht-Station
// (kann 'current' werden). Wer schon an ihr vorbei ist (Stand dahinter), dem wird sie
// erlassen: Sie bleibt 'open' und spielbar, zählt aber weder gegen das Ziel noch gegen
// Welt-Stempel und Stations-Zähler – sonst verlöre ein Bestandsnutzer Gipfel und
// Stempel, die er schon hatte. Ist sie erledigt, zählt sie ganz normal mit.
export function isWaivedNode(path, i, progress, frontier = furthestDoneIndex(path, progress)) {
  const n = path[i]
  return !!n?.catchUp && isRequired(n) && i < frontier && !isNodeDone(n, progress)
}

// Pflicht-Stationen gezählt (ohne erlassene, siehe isWaivedNode), optional nur die vor
// Index `end`. → { done, total }
export function requiredTally(path, progress, { end = path.length } = {}) {
  const frontier = furthestDoneIndex(path, progress)
  let done = 0, total = 0
  for (let i = 0; i < Math.min(end, path.length); i++) {
    if (!isRequired(path[i]) || isWaivedNode(path, i, progress, frontier)) continue
    total++
    if (isNodeDone(path[i], progress)) done++
  }
  return { done, total }
}

// Zustand je Pfad-Eintrag (gleich lang wie path; Überschriften → null):
//  'done'    erledigt – immer, egal wo die Station steht (wiederholbar)
//  'current' die eine empfohlene nächste Station (nextOpenIndex)
//  'open'    nicht erledigt, aber frei spielbar: liegt VOR dem am weitesten erledigten
//            Knoten (z. B. nach einer Umsortierung neu eingefügt) oder ist optional
//            ('talk', Kurz-Test). Sperrt nie etwas.
//  'waived'  Etappen-Check ('check'), an dem der Lernende schon vorbei ist: gilt als
//            erlassen, wird nur angeboten („Stempel abholen") und nie gespeichert.
//  'locked'  noch nicht dran
// Das Ziel ('goal') ist 'done', sobald alle Pflicht-Stationen VOR ihm erledigt (oder
// erlassen, siehe isWaivedNode) sind, sonst 'locked' – unabhängig davon, was nach ihm kommt.
export function stationStates(path, progress) {
  const frontier = furthestDoneIndex(path, progress)
  const current = nextOpenIndex(path, progress)
  return path.map((n, i) => {
    if (!isStation(n)) return null
    if (n.type === 'goal') {
      return path.slice(0, i).every((m, j) => !isRequired(m) || isNodeDone(m, progress) || isWaivedNode(path, j, progress, frontier)) ? 'done' : 'locked'
    }
    if (isNodeDone(n, progress)) return 'done'
    if (n.optional) return 'open'
    if (i === current) return 'current'
    if (i < frontier) return n.type === 'check' ? 'waived' : 'open'
    return 'locked'
  })
}

// Anzeige-Zustände für die Karte: Ein Talk-Knoten ist für die Logik immer 'open'
// (optional, blockiert nie – auch nicht nach der Migration). Auf der Karte sähe er so
// aber weit vorn zwischen lauter 🔒-Stationen spielbar aus. Deshalb wird er dort wie
// gesperrt gezeichnet, solange seine Szene (die Station direkt davor) noch gesperrt
// ist. stationStates bleibt unverändert; nur die Optik folgt der Szene.
export function mapStates(path, states) {
  return states.map((s, i) => {
    if (path[i]?.type !== 'talk' || s !== 'open') return s
    for (let j = i - 1; j >= 0; j--) {
      if (states[j] == null) continue
      return states[j] === 'locked' ? 'locked' : s
    }
    return s
  })
}

// Zustände, in denen eine Station antippbar ist (das Ziel ausgenommen).
export const PLAYABLE_STATES = new Set(['done', 'current', 'open', 'waived'])

// ─── Karten-Geometrie ────────────────────────────────────────────────────────
// Zickzack-Spur: jede Station bekommt (x, y), jede Welt-Überschrift eine Zeile und ein
// Kulissen-Band mit dem `theme` aus dem Welt-Eintrag (Standard 'mountain'). Die Bänder
// liegen lückenlos aneinander; das letzte endet an der letzten Station, trackH
// enthält noch einen Rand darunter.
export const LAYOUT = { R: 30, AMP: 86, CENTER: 160, XPAT: [0, 1, 0, -1], TOP: 22, HEADER_H: 50, GAP: 56, TAIL: 60 }
export const DEFAULT_THEME = 'mountain'

export function layoutMap(path, states, opts = {}) {
  const { R, AMP, CENTER, XPAT, TOP, HEADER_H, GAP, TAIL } = { ...LAYOUT, ...opts }
  const bands = [], headers = [], laid = []
  let y = TOP, ni = 0, bandStart = null, bandIdx = -1, bandTheme = DEFAULT_THEME
  path.forEach((it, i) => {
    if (it.world) {
      if (bandIdx >= 0) bands.push({ top: bandStart, bottom: y, idx: bandIdx, theme: bandTheme })
      bandIdx++
      bandStart = y
      bandTheme = it.theme || DEFAULT_THEME
      headers.push({ y, world: it.world, sub: it.sub, idx: bandIdx })
      y += HEADER_H
      return
    }
    if (!isStation(it)) return
    laid.push({ node: it, idx: i, state: states[i], x: CENTER + AMP * XPAT[ni % XPAT.length], y: y + R })
    y += 2 * R + GAP
    ni++
  })
  if (bandIdx >= 0) bands.push({ top: bandStart, bottom: y, idx: bandIdx, theme: bandTheme })
  return { laid, headers, bands, trackH: y + TAIL }
}

// ─── Sterne und Fortschritt ──────────────────────────────────────────────────
// Sterne je Ziel: gerundeter Schnitt der Kapitel-Sterne (> 0) im Abschnitt seit
// Reisebeginn bzw. seit dem vorigen Ziel. `starsOf(chapterId)` liefert die angezeigten
// Sterne (lib/chapters: chapterStarsShown) – als Parameter, damit diese Datei keine
// Kante zu lib/chapters braucht.
export function goalStars(path, starsOf) {
  const out = {}
  let seg = []
  for (const n of path) {
    if (n.type === 'chapter') seg.push(n.id)
    else if (n.type === 'goal') {
      const vals = seg.map(starsOf).filter(v => v > 0)
      out[n.id] = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0
      seg = []
    }
  }
  return out
}

// Fortschritt je Welt bzw. Etappe: { world, sub, theme, start (Index der Überschrift),
// done, total (Pflicht-Stationen), stars (Schnitt der Kapitel-Sterne > 0, eine
// Nachkommastelle, oder null) }. Optionale Stationen und das Ziel zählen nicht mit.
export function etappeProgress(path, progress, starsOf = () => 0) {
  const frontier = furthestDoneIndex(path, progress)
  const out = []
  let cur = null, starVals = []
  const close = () => {
    if (!cur) return
    cur.stars = starVals.length ? Math.round(starVals.reduce((a, b) => a + b, 0) / starVals.length * 10) / 10 : null
    out.push(cur)
  }
  path.forEach((n, i) => {
    if (n.world) {
      close()
      cur = { world: n.world, sub: n.sub, theme: n.theme || DEFAULT_THEME, start: i, done: 0, total: 0 }
      starVals = []
      return
    }
    if (!cur || !isRequired(n) || isWaivedNode(path, i, progress, frontier)) return
    cur.total++
    if (isNodeDone(n, progress)) cur.done++
    if (n.type === 'chapter') { const s = starsOf(n.id); if (s > 0) starVals.push(s) }
  })
  close()
  return out
}
