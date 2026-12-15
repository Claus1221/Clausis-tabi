import { KANA_LESSON_BY_ID } from '../data/kana.js'
import { WORD_BLOCKS } from '../data/words.js'
import { GRAMMAR } from '../data/grammar.js'
import { CHAPTER_BY_ID } from '../data/chapters.js'
import { DIALOGS } from '../data/dialogs.js'
import { TALK_BY_ID } from '../data/talks.js'
import { STAGE_BY_ID } from '../data/stages.js'

// Reine Pfad-Logik der Reise-Karte (kein React). Gegenstück zu src/ne/lib/path.js.
// Der Lernstand hängt an IDs, nicht an Positionen: isNodeDone fragt nur die
// completed*-Listen ab. Wo eine Station im Pfad steht, entscheidet allein
// stationStates – deshalb darf der Pfad umsortiert werden, ohne dass etwas verloren geht.

// Welches Fortschritts-Feld eine Station abhakt. 'talk' (freies Gespräch nach einer
// Szene, ID 't-dX') nutzt das bestehende completedTalks. Das Ziel ('goal') hat kein
// Feld: stationStates leitet es ab. Der Etappen-Check ('check', ID 'check-eX') steht
// nicht in einer Liste, sondern als progress.checks[eX] = { best, at, passed }.
const DONE_FIELD = {
  kana: 'completedLessons',
  word: 'completedWordBlocks',
  grammar: 'completedGrammar',
  chapter: 'completedChapters',
  dialog: 'completedDialogs',
  talk: 'completedTalks',
}

// Etappen-ID eines Check-Knotens ('check-e3' → 'e3') und zurück.
export const checkNodeId = stageId => `check-${stageId}`
export const checkStageId = node => (node?.type === 'check' ? String(node.id).replace(/^check-/, '') : null)

export function isNodeDone(node, progress) {
  if (node?.type === 'check') return progress?.checks?.[checkStageId(node)]?.passed === true
  const field = node && DONE_FIELD[node.type]
  return !!field && (progress?.[field] || []).includes(node.id)
}

// Knotengröße auf der Karte (Stufe 9): Meilensteine (Kapitel, Szenen, Ziel) groß,
// Wörter und Grammatik mittel, Kana-Trittsteine und freie Gespräche als kleine Punkte.
export function nodeSize(node) {
  const t = node?.type
  if (t === 'kana' || t === 'talk') return 'small'
  if (t === 'word' || t === 'grammar' || t === 'check') return 'mid'
  return 'milestone'
}

// Erstes Bild eines Kapitels (Rückfall, falls das Kapitel kein eigenes emoji hat).
const firstStepEmoji = c => c?.steps?.find(s => s.emoji)?.emoji || null

// Anzeige-Daten einer Station: face (Zeichen auf der Knotenfläche), label (voller
// Titel – Sheet, „Weiter: …“), shortLabel (Beschriftung auf der Karte), kind, size
// (nodeSize) und emoji (Name für <Emoji>, nur Meilensteine; null = face zeigen).
export function pathNodeMeta(node) {
  const size = nodeSize(node)
  const m = (face, label, kind, extra = {}) => ({ face, label, shortLabel: label, kind, size, emoji: null, ...extra })
  // Kana-Lektion; die Sonder-Lektion hx1 (keine eigenen Grundzeichen) zeigt が.
  if (node.type === 'kana') {
    const l = KANA_LESSON_BY_ID[node.id]
    if (!l) return m('あ', 'Kana', 'Hiragana')
    if (!l.kana.length) return m(l.cards?.[0]?.face || 'が', l.sub || l.title, 'Kleine Zeichen', { shortLabel: 'Kleine Zeichen' })
    return m(l.kana[0], l.title, l.script)
  }
  if (node.type === 'word') { const b = WORD_BLOCKS.find(x => x.id === node.id); return m(b.words[0].kanji, b.title, 'Wörter', { shortLabel: b.shortDe || b.title }) }
  // Grammatik: deutsches Kurzlabel (shortDe); auf der Fläche ein echtes Zeichen des
  // Themas (face, sonst glyph) statt eines erfundenen Symbol-Kanji.
  if (node.type === 'grammar') { const g = GRAMMAR.find(x => x.id === node.id); return m(g.face || g.glyph, g.title, 'Grammatik', { shortLabel: g.shortDe || g.title }) }
  if (node.type === 'chapter') { const c = CHAPTER_BY_ID[node.id]; return m('物', c ? c.title : 'Geschichte', 'Kapitel', { emoji: c ? c.emoji || firstStepEmoji(c) : null }) }
  // Wiederholungs-Szenen: ⭐ steht auf der Karte schon für Sterne – dort 📚 statt ⭐.
  if (node.type === 'dialog') { const d = DIALOGS.find(x => x.id === node.id); return m('話', d ? d.title : 'Gespräch', 'Gespräch', { emoji: d?.review ? 'books' : d?.emoji || null }) }
  // Freies Gespräch nach einer Szene (optional, braucht einen eigenen KI-Key).
  if (node.type === 'talk') { const t = TALK_BY_ID[node.id]; return m('談', t ? t.title : 'Frei sprechen', 'Gespräch frei', { shortLabel: 'Frei sprechen' }) }
  // Etappen-Check: bringt den Stempel der Etappe (lib/stageCheck.js).
  if (node.type === 'check') { const s = STAGE_BY_ID[checkStageId(node)]; return m('印', s ? `Etappen-Check: ${s.title}` : 'Etappen-Check', 'Etappen-Check', { shortLabel: 'Etappen-Check' }) }
  return m('富', 'Gipfel', 'Ziel', { emoji: 'fuji' })
}

// ─── Stationszustände ────────────────────────────────────────────────────────
// Station = Pfad-Eintrag mit Typ (keine Welt-Überschrift). Inhalt = Station außer dem
// Ziel. Pflicht = Inhalt ohne optional:true und ohne Etappen-Check – nur Pflicht-Stationen bestimmen, wie weit
// jemand ist, und nur sie können 'current' werden.
const isStation = n => !!n && !n.world && !!n.type
const isContent = n => isStation(n) && n.type !== 'goal'
const isRequired = n => isContent(n) && !n.optional && n.type !== 'check'
// Für Zähler außerhalb dieser Datei (Reise-Kopf, Mein Japanisch): Pflicht-Station?
export const isRequiredStation = isRequired

// Stationstypen, die sich auch AUSSERHALB der Reise abschließen lassen: Szenen
// ('dialog') und freie Gespräche ('talk') laufen auch im Üben-Tab („Situationen“,
// lib/situations.js – freigegeben nach denselben Zuständen wie hier, also auch die
// 'current'-Szene). Sie dürfen den Stand nicht verschieben, sonst würden Pflicht-
// Stationen dazwischen still 'open' und der Pfad ließe sich überspringen.
const OFF_PATH_TYPES = new Set(['dialog', 'talk'])
// Ebenso wenig Stationen mit anchor: false (data/path.js: NO_ANCHOR): Sie lagen vor der
// Neuordnung früher im Pfad; wer sie damals erledigt hat, ist an den Etappen, die jetzt
// davor stehen, noch nicht vorbei.
export const marksFrontier = n => isRequired(n) && n.anchor !== false && !OFF_PATH_TYPES.has(n.type)

// Stand: Index der am weitesten hinten liegenden erledigten Pflicht-Station, die nur
// über die Reise abgeschlossen werden kann (siehe OFF_PATH_TYPES, anchor), sonst -1.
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

// Erledigte Stationen in der Reihenfolge, in der sie (vermutlich) erlebt wurden – für „zuletzt
// erlebt“ im Wiedereinstieg. Meist die Pfad-Reihenfolge. Ausnahme: Stationen mit
// anchor: false, die hinter einer noch offenen Station erledigt sind, stammen aus der alten
// Ordnung (Fuji lag vor Tokyo); sie rücken vor die erste verankerte Station, die damals auf
// sie folgte (c7). Ist die noch nicht erledigt, bleiben sie das Letzte. Etappen-Checks fehlen
// hier: Sie lassen sich jederzeit nachholen und sagen nichts darüber, wann die Etappe dran war.
export function experiencedOrder(path, progress) {
  const firstLate = path.findIndex(n => n.anchor === false)
  const at = firstLate < 0 ? -1 : path.findIndex((n, i) => i > firstLate && marksFrontier(n) && isNodeDone(n, progress))
  const before = [], moved = [], after = []
  let gap = false
  path.forEach((n, i) => {
    if (n.type === 'check') return
    if (!isNodeDone(n, progress)) { if (at >= 0 && i > at && isRequired(n)) gap = true; return }
    if (at < 0 || i < at) before.push(n)
    else (gap && n.anchor === false ? moved : after).push(n)
  })
  return [...before, ...moved, ...after]
}

// ─── Nachholbare Stationen ───────────────────────────────────────────────────
// Jede unerledigte Pflicht-Station VOR dem Stand ist nachholbar: Sie liegt dort nur,
// weil sie nachträglich eingefügt (hx1) oder beim Umordnen nach vorn gezogen wurde
// (Stufe 10: g11, g26, g27 …) – wer der Reihe nach spielt, lässt keine Lücke. Sie ist
// 'open' („NEU“) und spielbar, wird aber erlassen: Sie zählt weder gegen das Ziel noch
// gegen Etappen-Stempel und Stations-Zähler – sonst verlöre ein Bestandsnutzer Gipfel
// und Stempel, die er schon hatte. Ist sie erledigt, zählt sie ganz normal mit.
export function isWaivedNode(path, i, progress, frontier = furthestDoneIndex(path, progress)) {
  const n = path[i]
  return isRequired(n) && i < frontier && !isNodeDone(n, progress)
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

// Ziel (oder Etappen-Check) an Index i erreicht? Alle Pflicht-Stationen SEINER Etappe davor
// sind erledigt oder erlassen. Wer der Reihe nach spielt, hat dann auch alles davor; die Etappe allein zählt,
// damit ein Gipfel aus der alten Ordnung (Fuji lag vor Tokyo) erreicht bleibt, obwohl
// jetzt noch offene Etappen davor liegen.
export function goalReached(path, i, progress, frontier = furthestDoneIndex(path, progress)) {
  for (let j = i - 1; j >= 0 && !path[j].world; j--) {
    if (isRequired(path[j]) && !isNodeDone(path[j], progress) && !isWaivedNode(path, j, progress, frontier)) return false
  }
  return true
}

// Stand des Abzeichens „Ziel erreicht“: Pflicht-Stationen bis zum Ziel; ist es erreicht,
// gilt es als voll, auch wenn davor noch Etappen offen sind. → { done, total }
export function goalTally(path, goalId, progress) {
  const i = path.findIndex(n => n.type === 'goal' && n.id === goalId)
  if (i < 0) return { done: 0, total: 0 }
  const t = requiredTally(path, progress, { end: i })
  return goalReached(path, i, progress) ? { done: t.total, total: t.total } : t
}

// Zustand je Pfad-Eintrag (gleich lang wie path; Überschriften → null):
//  'done'    erledigt – immer, egal wo die Station steht (wiederholbar)
//  'current' die eine empfohlene nächste Station (nextOpenIndex)
//  'open'    nicht erledigt, aber frei spielbar: liegt VOR dem am weitesten erledigten
//            Knoten (z. B. nach einer Umsortierung neu eingefügt) oder ist optional
//            ('talk'). Sperrt nie etwas.
//  'locked'  noch nicht dran
// Der Etappen-Check ('check') ist 'done', wenn er bestanden ist; 'locked', solange in seiner
// Etappe Pflicht-Stationen fehlen (erlassene zählen nicht); sonst 'open' („Stempel
// abholen“). Er wird nie 'current' und sperrt nie etwas. Einen eigenen Zustand „erlassen“
// ('waived', bis Stufe 10 vorgesehen) braucht er nicht: Wer an einer Etappe schon vorbei
// ist, dem sind ihre Lücken erlassen – ihr Check ist also von selbst 'open', freiwillig und
// ohne Folgen. Ob die Etappe trotzdem schon gestempelt ist: lib/stageCheck.js: stageStamp.
// Das Ziel ('goal') ist 'done', sobald seine Etappe geschafft ist (goalReached), sonst
// 'locked' – unabhängig davon, was nach ihm kommt.
export function stationStates(path, progress) {
  const frontier = furthestDoneIndex(path, progress)
  const current = nextOpenIndex(path, progress)
  return path.map((n, i) => {
    if (!isStation(n)) return null
    if (n.type === 'goal') {
      return goalReached(path, i, progress, frontier) ? 'done' : 'locked'
    }
    if (isNodeDone(n, progress)) return 'done'
    if (n.type === 'check') return goalReached(path, i, progress, frontier) ? 'open' : 'locked'
    if (n.optional) return 'open'
    if (i === current) return 'current'
    return i < frontier ? 'open' : 'locked'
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
export const PLAYABLE_STATES = new Set(['done', 'current', 'open'])

// ─── Karten-Geometrie ────────────────────────────────────────────────────────
// Zickzack-Spur: jede Station bekommt (x, y) und ihre Größe (nodeSize → R und GAP =
// Platz für die zweizeilige Beschriftung samt Sternen/Abzeichen darunter), jede
// Welt-Überschrift eine Zeile und ein Kulissen-Band mit dem `theme` aus dem
// Welt-Eintrag (Standard 'mountain'). Die Bänder liegen lückenlos aneinander; das
// letzte endet an der letzten Station, trackH enthält noch einen Rand darunter.
//
// opts.collapsed: Menge der Pfad-Indizes eingeklappter Welt-Überschriften (siehe
// collapsibleWorlds). Eine eingeklappte Welt ist nur noch eine kompakte Zeile
// (COLLAPSED_H); ihre Stationen fehlen in `laid` (außer einem Ziel, das darunter
// liegen bleibt), ihr Band ist entsprechend kurz.
// opts.fog: Anzahl gesperrter Stationen nach der aktuellen, die noch ihren Titel
// zeigen (fogStartIndex); alle gesperrten danach bekommen `fogged: true` und werden
// – ohne Beschriftung, ohne Zeichen – als schlichte Punkte (FOG_R, FOG_GAP) gezeichnet. Das Ziel liegt nie im
// Nebel (Wegmarke, antippbar). Ohne opts.fog kein Nebel.
export const LAYOUT = {
  SIZES: {
    milestone: { R: 36, GAP: 64 },
    mid: { R: 26, GAP: 52 },
    small: { R: 15, GAP: 46 },
  },
  AMP: 86, CENTER: 160, XPAT: [0, 1, 0, -1], TOP: 22, HEADER_H: 62, COLLAPSED_H: 66, FOG_R: 14, FOG_GAP: 22, TAIL: 60,
}
export const DEFAULT_THEME = 'mountain'

export function layoutMap(path, states, opts = {}) {
  const { SIZES, AMP, CENTER, XPAT, TOP, HEADER_H, COLLAPSED_H, FOG_R, FOG_GAP, TAIL, collapsed, fog } = { ...LAYOUT, ...opts }
  const bands = [], headers = [], laid = []
  // Vorlauf: Pfad-Indizes der gezeichneten Stationen → ab welcher der Nebel beginnt.
  let fogFrom = Infinity
  if (fog != null && fog !== false) {
    const shown = []
    let hide = false
    path.forEach((it, i) => { if (it.world) hide = !!collapsed?.has(i); else if (!hide && isStation(it)) shown.push(i) })
    const k = fogStartIndex(shown.map(i => states[i]), fog)
    if (k >= 0) fogFrom = shown[k]
  }
  let y = TOP, ni = 0, bandStart = null, bandIdx = -1, bandTheme = DEFAULT_THEME, skip = false
  path.forEach((it, i) => {
    if (it.world) {
      if (bandIdx >= 0) bands.push({ top: bandStart, bottom: y, idx: bandIdx, theme: bandTheme })
      bandIdx++
      bandStart = y
      bandTheme = it.theme || DEFAULT_THEME
      skip = !!collapsed?.has(i)
      headers.push({ y, world: it.world, sub: it.sub, idx: bandIdx, start: i, collapsed: skip })
      y += skip ? COLLAPSED_H : HEADER_H
      return
    }
    // Das Ziel (Gipfel) bleibt auch in einer eingeklappten Welt liegen – unter der
    // kompakten Zeile, antippbar für die Rückschau; das Band wächst entsprechend.
    if (!isStation(it) || (skip && it.type !== 'goal')) return
    const size = nodeSize(it)
    const fogged = i >= fogFrom && states[i] === 'locked' && it.type !== 'goal'
    const R = fogged ? FOG_R : SIZES[size].R
    laid.push({ node: it, idx: i, state: states[i], size, R, fogged, x: CENTER + AMP * XPAT[ni % XPAT.length], y: y + R })
    y += 2 * R + (fogged ? FOG_GAP : SIZES[size].GAP)
    ni++
  })
  if (bandIdx >= 0) bands.push({ top: bandStart, bottom: y, idx: bandIdx, theme: bandTheme })
  return { laid, headers, bands, trackH: y + TAIL }
}

// ─── Einklappen erledigter Welten ────────────────────────────────────────────
// Welten (Pfad-Index ihrer Überschrift), die eingeklappt werden dürfen: alle
// Pflicht-Stationen erledigt (gleiche Zählung wie etappeProgress – erlassene zählen
// nicht), keine Pflicht-Station 'current' oder 'open' (nachholbar, „NEU“)
// darin, und weder die Welt mit der aktuellen Station noch die direkt davor. Offene
// OPTIONALE Stationen (freie Gespräche, Etappen-Check) hindern nicht: Sie sperren nie etwas und sind
// nach dem Aufklappen weiter spielbar. Ohne current (alles geschafft) bleiben die
// letzten beiden Welten offen. `states` = stationStates(path, progress).
export function collapsibleWorlds(path, states, progress) {
  const worlds = etappeProgress(path, progress)
  const out = new Set()
  if (!worlds.length) return out
  const cur = states.indexOf('current')
  let curW = worlds.length - 1
  if (cur >= 0) curW = worlds.reduce((k, w, j) => (w.start < cur ? j : k), 0)
  const keepFrom = cur >= 0 ? curW - 1 : worlds.length - 2
  worlds.forEach((w, j) => {
    if (j >= keepFrom || !w.total || w.done < w.total) return
    const end = j + 1 < worlds.length ? worlds[j + 1].start : path.length
    for (let i = w.start + 1; i < end; i++) {
      if (isRequired(path[i]) && (states[i] === 'current' || states[i] === 'open')) return
    }
    out.add(w.start)
  })
  return out
}

// ─── Nebel über der fernen Zukunft ───────────────────────────────────────────
// Die nächsten `reveal` gesperrten Stationen nach der aktuellen zeigen ihren Titel;
// ab der nächsten gesperrten liegt Nebel über der Spur. `laidStates` = Zustände der
// gezeichneten Stationen in Reihenfolge (layoutMap: laid.map(n => n.state)). → Index
// in laid, ab dem gesperrte Stationen im Nebel liegen, oder -1 (kein Nebel).
export function fogStartIndex(laidStates, reveal = 3) {
  let n = 0
  for (let i = laidStates.indexOf('current') + 1; i < laidStates.length; i++) {
    if (laidStates[i] === 'locked' && ++n > reveal) return i
  }
  return -1
}

// Sterne-Schnitt für die Anzeige: deutsches Komma, eine Nachkommastelle („2,4“).
export const formatStars = v => (v == null ? '' : (Math.round(v * 10) / 10).toFixed(1).replace('.', ','))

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

// Fortschritt je Welt bzw. Etappe: { world, sub, theme, etappe, start (Index der Überschrift),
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
      cur = { world: n.world, sub: n.sub, theme: n.theme || DEFAULT_THEME, etappe: n.etappe, start: i, done: 0, total: 0 }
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
