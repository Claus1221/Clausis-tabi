import { PATH } from '../data/path.js'
import { localDate, localDateTime } from '../useProgress.js'
import { nextOpenIndex, pathNodeMeta, isNodeDone } from './path.js'
import { reviewSummary, cardCount, nodeCardKeys, isDueAt } from './reviewPlan.js'
import { comebackState, minutesFor } from './comeback.js'
import { weakChapterList, chapterSrsKeys } from './chapters.js'
import { talkForScene, talkGate } from './talk.js'
import { srsStageIndex } from './srs.js'
import { retiredKanaSet } from './learned.js'
import { stampOffer } from './stageCheck.js'
import { DIALOGS } from '../data/dialogs.js'

// ─── Heute-Kopf der Reise: die EINE nächste Aktion ───────────────────────────
// Reine Funktionen (kein React, nur Lesen). Der Kopf (components/reise/TodayBar.jsx)
// zeigt genau einen Primärknopf und einen kleinen Zweitknopf – nie eine Sperre:
// Wenn eine nächste Station existiert und der Primärknopf etwas anderes empfiehlt,
// führt der Zweitknopf immer dorthin. Datum nur über `now` (localDate(now)), damit
// Tests mit festen Tagen laufen.

// Ab so vielen Karten im heutigen Deck empfiehlt der Kopf zuerst das Wiederholen.
export const REVIEW_FIRST = 15
// … oder wenn mehr als so viele Tagesumfänge fällig sind (Rückstand wächst).
export const BACKLOG_FACTOR = 2
// Höchstens so viele NEUE Hauptstationen (Kapitel, Szene) empfiehlt der Kopf je Tag.
export const MAIN_PER_DAY = 1

// Neue Hauptstation: Kapitel oder Szene. Wiederholungs-Szenen (dr1, dr2: `review: true`,
// gemischte Wechsel aus schon gespielten Szenen) bringen nichts Neues und werden deshalb
// nie zurückgehalten.
const REVIEW_SCENES = new Set(DIALOGS.filter(d => d.review).map(d => d.id))
export function isMainStation(node) {
  if (!node) return false
  if (node.type === 'chapter') return true
  return node.type === 'dialog' && !REVIEW_SCENES.has(node.id)
}

// Heute erstmals abgeschlossene Hauptstationen, aus dem Tages-Journal
// progress.history[heute] (useProgress: histPatch, atomar mit dem Abschluss geschrieben).
// Warum das verlässlich nur ERSTE Abschlüsse zählt:
//  · chapters: reise.jsx bucht completeChapter nur, wenn das Kapitel noch nicht erledigt
//    war (`if (!already)`); Kapitel gibt es nur auf der Reise.
//  · scenes: completeDialog läuft über DialogPlay.onComplete, das players.jsx nur bei
//    !alreadyDone und gemeisterter Runde (≥ 2/3, lib/dialog.js: sceneMastered) ruft – auf
//    der Reise wie im Üben-Tab. Der Wiedereinstieg spielt seine Szene mit alreadyDone,
//    zählt also nicht; die Hörstufe bucht nie etwas.
//  · Auch completeTalk zählt `scenes` (Standard-stats { scenes: 1 }), aber nur beim ersten
//    erreichten Ziel eines freien Gesprächs (talk.jsx: goalReached && !alreadyDone).
//    Das lässt sich im Journal nicht von einer Szene trennen und gilt hier bewusst mit:
//    ein neues freies Gespräch ist ebenso eine große, neue Einheit des Tages – auch über
//    einen Talk-Knoten der Reise. Grammatik-Gespräche ('gt-…', Üben-Tab) buchen ohne
//    Journal-Zähler (stats {}) und zählen nicht.
//  · Talk-Knoten selbst sind nie Hauptstation (isMainStation) und nie die nächste
//    Station: sie sind optional, und nextOpenIndex (lib/path.js) überspringt Optionales.
//  · Grenze: Auch der Erstabschluss einer Wiederholungs-Szene (dr1, dr2) zählt dort als
//    `scenes` mit – das Journal kennt keinen Unterschied, und ein neues Feld im Lernstand
//    wollen wir dafür nicht. Wer heute dr1 schafft, bekommt das folgende Kapitel also nur
//    noch als „Trotzdem weiter“ angeboten. Bewusst hingenommen: eine Wiederholungs-Szene
//    ist ein volles Gespräch, und der Zweitknopf führt ohne Sperre weiter. Als
//    nächste Station wird eine Wiederholungs-Szene dagegen nie zurückgehalten
//    (isMainStation).
// Ohne neues Feld im Lernstand; ältere Tage spielen keine Rolle.
export function mainStationsToday(progress, today) {
  const h = progress?.history?.[today] || {}
  return (Number(h.chapters) || 0) + (Number(h.scenes) || 0)
}

// Die nächste offene Station (current) oder null, wenn alles erledigt ist.
export function currentStation(progress, path = PATH) {
  const i = nextOpenIndex(path, progress || {})
  return i < path.length ? path[i] : null
}

// Freies Gespräch zur zuletzt (Pfad-Reihenfolge) gemeisterten Szene, das offen ist.
export function lastOpenTalk(progress, path = PATH) {
  let found = null
  for (const n of path) {
    if (n.type !== 'dialog' || !isNodeDone(n, progress)) continue
    const t = talkForScene(n.id)
    if (t && talkGate(t, progress).open) found = t
  }
  return found
}

// Schwächstes erlebtes Kapitel (unter 2 ⭐), dessen Übung JETZT etwas bewegt: mindestens
// eine seiner Karten steht im Plan und ist fällig. „Kurz üben“ verschiebt nur fällige
// Karten (reise.jsx: CardPractice) – ein frisch erlebtes Kapitel (Karten ab morgen
// eingeplant) bliebe sonst den ganzen Tag als wirkungslose Empfehlung stehen.
export function practiceChapter(progress, nowStr) {
  const srs = progress?.srs || {}
  return weakChapterList(progress || {}).find(c => chapterSrsKeys(c).some(k => srs[k] && isDueAt(srs[k], nowStr))) || null
}

const nextLabel = node =>`Weiter: ${pathNodeMeta(node).label}`
const reviewLabel = n => `Wiederholen (${cardCount(n)}, ~${minutesFor(n)} Min.)`

// Die eine Aktion für den Heute-Kopf.
// → { kind, primary: { action, label, sub?, node?, chapterId?, talk?, stageId? },
//     secondary: { action, label, node? } | null,
//     current (nächste Station oder null), capped (Tagesregel griff), due, today, limit, doneToday }
// kind/action: 'comeback' | 'review' | 'next' | 'practice' | 'talk' | 'check' | 'rest' | 'done'.
// Rangfolge: (1) Rückkehr-Ablauf offen → (2) Wiederholen, wenn heute ≥ REVIEW_FIRST Karten
// anstehen oder mehr als BACKLOG_FACTOR × Tagesumfang fällig ist → (3) nächste Station
// (höchstens MAIN_PER_DAY neue Hauptstation am Tag, danach Wiederholen/Festigen/Pause
// mit „Trotzdem weiter“) → (4) frei sprechen, wenn alles erledigt ist und ein KI-Key da
// ist → (5) alles erledigt.
// Etappen-Stempel ('check', lib/stageCheck.js: stampOffer – höchstens der EINE der zuletzt
// beendeten Etappe): Zweitknopf neben „Weiter“ und an den Enden (4)/(5); Primärknopf, wenn
// sonst nichts ansteht (statt 'rest'). Empfiehlt der Kopf Wiederholen oder den
// Wiedereinstieg, bleibt der Zweitknopf der Weg zur nächsten Station („nie eine Sperre“).
// Der Check ist optional, wird nie `current` und ist keine Hauptstation (Tagesregel).
export function nextAction(progress, settings, { now = new Date(), path = PATH, aiReady = false } = {}) {
  const p = progress || {}
  const day = localDate(now)
  const { due, limit, doneToday, today } = reviewSummary(p, settings, { now })
  const current = currentStation(p, path)
  const base = { current, capped: false, due, today, limit, doneToday }
  const goNext = prefix => (current ? { action: 'next', label: `${prefix}${pathNodeMeta(current).label}`, node: current } : null)
  const review = { action: 'review', label: reviewLabel(today) }
  const offer = stampOffer(p, settings, { path, today: day })
  const stamp = offer ? { action: 'check', label: `Stempel abholen: ${offer.title}`, node: offer.node, stageId: offer.stageId } : null

  // (1) Rückkehr nach einer Pause: der Willkommens-Ablauf steht oben.
  if (comebackState(p, day).pending) {
    return { ...base, kind: 'comeback', primary: { action: 'comeback', label: 'Willkommen zurück' }, secondary: goNext('Weiter: ') }
  }

  // (2) Viel fällig: erst wiederholen (ersetzt die frühere Kapitel-Bremse).
  if (today > 0 && (today >= REVIEW_FIRST || due > BACKLOG_FACTOR * limit)) {
    return { ...base, kind: 'review', primary: review, secondary: goNext('Weiter: ') || stamp }
  }

  // (3) Die nächste Station – Kapitel und Szenen höchstens eine neue am Tag.
  if (current) {
    if (isMainStation(current) && mainStationsToday(p, day) >= MAIN_PER_DAY) {
      const capped = { ...base, capped: true, secondary: goNext('Trotzdem weiter: ') }
      const sub = 'Heute schon eine neue Station geschafft – das sitzt besser mit einer Nacht dazwischen.'
      if (today > 0) return { ...capped, kind: 'review', primary: { ...review, sub } }
      // Nur ein Kapitel mit fälligen Karten (Tagesumfang schon geschafft, Rest fällig).
      const weak = practiceChapter(p, localDateTime(now))
      if (weak) return { ...capped, kind: 'practice', primary: { action: 'practice', label: `Festigen: ${weak.title}`, chapterId: weak.id, sub } }
      if (stamp) return { ...capped, kind: 'check', primary: { ...stamp, sub } }
      return { ...capped, kind: 'rest', primary: { action: 'rest', label: 'Für heute geschafft ✓', sub } }
    }
    return {
      ...base, kind: 'next',
      primary: { action: 'next', label: nextLabel(current), node: current },
      secondary: stamp || (today > 0 ? { action: 'review', label: `${today} wiederholen` } : null),
    }
  }

  // (4) Alles erledigt: frei sprechen (nur mit eigenem KI-Key).
  const talk = aiReady ? lastOpenTalk(p, path) : null
  if (talk) {
    return {
      ...base, kind: 'talk',
      primary: { action: 'talk', label: `Frei sprechen: ${talk.title}`, talk },
      secondary: stamp || (today > 0 ? { action: 'review', label: `${today} wiederholen` } : null),
    }
  }

  // (5) Alles erledigt.
  if (stamp && !today) return { ...base, kind: 'check', primary: stamp, secondary: null }
  return {
    ...base, kind: 'done',
    primary: today > 0 ? { action: 'review', label: 'Alles erledigt 🎉 – Wiederholen' } : { action: 'rest', label: 'Alles erledigt 🎉' },
    secondary: stamp,
  }
}

// ─── Stand einer erledigten Station (StationSheet) ───────────────────────────
// Die Karteikarten der Station (reviewPlan: nodeCardKeys) mit ihrem Stand:
//   keys   die Karten (für „Kurz üben“)
//   total  Anzahl
//   firm   davon gefestigt oder besser (srsStageIndex ≥ 3, wie die Kapitel-Sterne)
//   due    davon jetzt fällig (nur Karten, die schon im Plan stehen; stillgelegte Kana
//          – lib/learned.js: isRetiredKana – zählen nicht, wie in der Wiederholung)
export function stationCardSummary(node, progress, { now = new Date() } = {}) {
  const keys = nodeCardKeys(node)
  const srs = progress?.srs || {}
  const nowStr = localDateTime(now)
  const retired = node?.type === 'kana' ? retiredKanaSet(progress) : new Set()
  let firm = 0, dueN = 0
  for (const k of keys) {
    const e = srs[k]
    if (srsStageIndex(e) >= 3) firm++
    if (e && isDueAt(e, nowStr) && !retired.has(k)) dueN++
  }
  return { keys, total: keys.length, firm, due: dueN }
}

// ─── Abschluss-Bildschirme: der nächste Schritt (<NextStep>) ─────────────────
// Aus nextAction den einen Knopf für einen Abschluss wählen (components/JourneyNext.jsx).
//   skip(aktion) → true: diese Aktion NICHT empfehlen – das, was gerade beendet wurde
//     und nichts mehr bewirken würde (z. B. „Wiederholen“ direkt am Ende der Wiederholung,
//     dieselbe Kapitel-Übung, dasselbe freie Gespräch). Fällt der Primärknopf weg, rückt
//     der Zweitknopf von nextAction nach („Trotzdem weiter: …“ bzw. „Weiter: …“).
//     Ausnahme Tagesregel (act.capped): dort ist der Zweitknopf immer „Trotzdem weiter: …“
//     – den macht ein Abschluss nie zum Hauptknopf (er drängte sonst genau zu der neuen
//     Station, die die Tagesregel bremsen soll); dann kein Schritt (null).
//   prefer 'station': die nächste Station der Reise zuerst (leere Übung: „Lerne erst
//     etwas auf der Reise“) – ohne nächste Station, im Wiedereinstieg ('comeback') und an
//     einem gedeckelten Tag (capped) wie sonst.
// 'comeback' heißt im Heute-Kopf „Willkommen zurück“ (dort ein ruhiger Hinweis über der
// Willkommens-Karte); als Knopf eines Abschlusses braucht er eine Handlung als Label.
// → { action, label, sub?, node?, chapterId?, talk?, stageId? } oder null. 'rest' kommt als ruhiger
//   Hinweis zurück (kein Ziel, NextStep zeigt ihn ohne Knopf).
export const COMEBACK_STEP_LABEL = 'Weiter mit dem Wiedereinstieg'
export function pickNextStep(act, { skip = () => false, prefer } = {}) {
  if (!act) return null
  if (prefer === 'station' && act.current && act.kind !== 'comeback' && !act.capped) {
    const station = { action: 'next', label: nextLabel(act.current), node: act.current }
    if (!skip(station)) return station
  }
  const options = act.capped ? [act.primary] : [act.primary, act.secondary]
  for (const a of options) {
    if (a && !skip(a)) return a.action === 'comeback' ? { ...a, label: COMEBACK_STEP_LABEL } : a
  }
  return null
}
