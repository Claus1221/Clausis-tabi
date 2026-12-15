import { PATH } from '../data/path.js'
import { CHAPTER_BY_ID } from '../data/chapters.js'
import { DIALOGS } from '../data/dialogs.js'
import { localDate } from '../useProgress.js'
import { isNodeDone, experiencedOrder } from './path.js'

// ─── Wiedereinstieg nach einer Pause ─────────────────────────────────────────
// Reine Funktionen (kein React), alle mit festem `today` ('YYYY-MM-DD') testbar.
// Gelesen werden nur bestehende bzw. optionale Felder: xpByDate, lastActive,
// comebackAt, comebackDone, comebackMemo, etappeStatus, etappeStatusAt, etappeStatusKeys.
// Geschrieben wird in useProgress.js (startComeback, finishComeback, saveQuickTest,
// markComebackStep).

// ── Datums-Arithmetik auf Tages-Strings (UTC, damit Sommerzeit nichts verschiebt) ──
function dayNumber(s) {
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86400000
}
// Ganze Tage von a nach b (b − a).
export function daysBetween(a, b) {
  return dayNumber(b) - dayNumber(a)
}
// Tages-String n Tage nach `day`.
export function shiftDay(day, n) {
  const d = new Date((dayNumber(day) + n) * 86400000)
  return d.toISOString().slice(0, 10)
}

// ── Erkennung ────────────────────────────────────────────────────────────────
// Letzter aktiver Tag VOR `day`: größtes Datum mit XP > 0 in xpByDate, ergänzt um das
// Feld lastActive (schreiben alle XP-Gutschriften, reviewCard und finishComeback mit –
// so zählt auch eine Sitzung, in der nur „Nochmal“ getippt wurde). Weil nur Tage vor
// `day` zählen, bleibt die Lücke stabil, auch nachdem heute die erste XP gutgeschrieben ist.
export function lastActiveBefore(progress, day) {
  let best = null
  const xp = progress?.xpByDate || {}
  for (const [d, v] of Object.entries(xp)) {
    if ((v || 0) > 0 && d < day && (!best || d > best)) best = d
  }
  const la = progress?.lastActive ? String(progress.lastActive).slice(0, 10) : null
  if (la && la < day && (!best || la > best)) best = la
  return best
}

// Tage seit dem letzten aktiven Tag (null = noch nie aktiv, also keine Rückkehr).
export function gapDays(progress, day) {
  const last = lastActiveBefore(progress, day)
  return last ? daysBetween(last, day) : null
}

// Stufen nach Pausenlänge (Tage). 'normal' = kein Wiedereinstieg.
export const COMEBACK_STAGES = [
  { id: 'lang', min: 42 },
  { id: 'pause', min: 14 },
  { id: 'kurz', min: 4 },
  { id: 'normal', min: 0 },
]
export function stageForGap(gap) {
  if (gap == null) return 'normal'
  return COMEBACK_STAGES.find(s => gap >= s.min).id
}

// So viele Karten frischt der Ablauf auf (Stufe → Karten).
export const COMEBACK_CARDS = { kurz: 15, pause: 20, lang: 20 }
// Wiedereinstiegswoche: so viele Tage ab comebackAt gilt halber Tagesumfang (ab Stufe
// „Pause“), und so lange wird ein nicht abgeschlossener Ablauf noch angeboten.
export const COMEBACK_WEEK_DAYS = 5
// Grobe Dauer je Karte für „Heute ca. N Min.“ (Sekunden).
const SECONDS_PER_CARD = 24

const NORMAL = Object.freeze({ stage: 'normal', gap: null, at: null, startNeeded: false, pending: false, done: false, week: false, cards: 0 })

// Wiedereinstiegs-Zustand an einem Tag:
//   stage        'normal' | 'kurz' | 'pause' | 'lang' der laufenden (oder gerade
//                erkannten) Rückkehr
//   gap          Pausenlänge in Tagen, gemessen am Tag der Rückkehr (comebackAt)
//   at           Tag der Rückkehr (gespeichertes comebackAt oder heute)
//   startNeeded  heute wurde eine neue Rückkehr erkannt, comebackAt ist noch nicht heute
//                → useProgress.startComeback() schreiben
//   pending      der Willkommens-Ablauf ist noch offen (höchstens COMEBACK_WEEK_DAYS lang)
//   done         Ablauf dieser Rückkehr abgeschlossen (comebackDone ≥ comebackAt)
//   week         Wiedereinstiegswoche: halber Tagesumfang und halbes XP-Ziel
//   cards        Kartenzahl des Ablaufs
// Die Stufe einer schon gespeicherten Rückkehr wird aus der Lücke VOR comebackAt
// berechnet – damit bleibt sie über mehrere Tage gleich, auch wenn inzwischen gelernt wurde.
//
// Bewusst so gewollt: Wer die App nach erkannter Rückkehr nur öffnet und nichts lernt
// (kein XP, keine Bewertung → lastActive bleibt alt), dem gilt am nächsten Tag die Pause
// als noch nicht beendet. Es wird ein neues comebackAt erkannt; Lücke, Stufe und das
// 5-Tage-Fenster rechnen ab diesem Tag, erledigte Schritte (comebackMemo) des alten Tags
// zählen nicht mehr. Die Karten-Auffrischung kommt an jedem Tag des offenen Ablaufs neu
// (sie zählt nur, was heute wiederholt wurde) – ein Ablauf über mehrere Tage frischt
// also jeden Tag ein wenig auf, statt einen Tag „Karten erledigt“ mitzuschleppen.
export function comebackState(progress, today = localDate()) {
  const p = progress || {}
  const stageNow = stageForGap(gapDays(p, today))
  let at = p.comebackAt ? String(p.comebackAt).slice(0, 10) : null
  let startNeeded = false
  if (stageNow !== 'normal' && at !== today) { at = today; startNeeded = true }
  if (!at || at > today) return NORMAL
  const gap = gapDays(p, at)
  const stage = stageForGap(gap)
  if (stage === 'normal') return NORMAL
  const age = daysBetween(at, today)
  const done = !startNeeded && !!p.comebackDone && String(p.comebackDone).slice(0, 10) >= at
  const fresh = age < COMEBACK_WEEK_DAYS
  return {
    stage, gap, at, startNeeded,
    pending: !done && fresh,
    done,
    week: fresh && (stage === 'pause' || stage === 'lang'),
    cards: COMEBACK_CARDS[stage],
  }
}

// Halber Umfang in der Wiedereinstiegswoche (aufgerundet, z. B. 30 → 15, 45 → 23).
export const halved = n => Math.ceil(n / 2)
// XP-Tagesziel unter Berücksichtigung der Wiedereinstiegswoche (200 → 100).
export function effectiveGoal(progress, goal, today = localDate()) {
  return comebackState(progress, today).week ? halved(goal) : goal
}
// „Heute ca. 6 Min.“
export const minutesFor = cards => Math.max(1, Math.round(cards * SECONDS_PER_CARD / 60))

// ── Ablauf ───────────────────────────────────────────────────────────────────
// Schritte je Stufe. 'test' = optionaler Kurz-Test, 'recap' = „Was bisher geschah“,
// 'cards' = Auffrischungs-Karten, 'scene' = zuletzt gemeisterte Szene noch einmal.
export const COMEBACK_STEPS = {
  kurz: ['cards'],
  pause: ['recap', 'cards', 'scene'],
  lang: ['test', 'recap', 'cards', 'scene'],
}

// Schritte, die es für diesen Lernstand wirklich gibt (ohne Kapitel kein Rückblick
// und kein Test, ohne gemeisterte Szene kein Szenen-Schritt).
export function comebackSteps(stage, { hasRecap = true, hasScene = true, hasTest = true } = {}) {
  return (COMEBACK_STEPS[stage] || []).filter(s =>
    (s !== 'recap' || hasRecap) && (s !== 'scene' || hasScene) && (s !== 'test' || hasTest))
}

// Nächster offener Schritt; 'finish', wenn alle erledigt sind. `done` = Menge bzw.
// Objekt { test, recap, cards, scene } der erledigten oder übersprungenen Schritte.
export function nextComebackStep(steps, done = {}) {
  const has = s => (done instanceof Set ? done.has(s) : !!done[s])
  return steps.find(s => !has(s)) || 'finish'
}

// Schritte, die für diese Rückkehr schon gespeichert sind (comebackMemo, übersteht einen
// App-Neustart). Ein Memo einer anderen Rückkehr (anderes `at`) zählt nicht.
// → { recap: true, scene: true, … }
export function comebackMemoSteps(progress, at) {
  const m = progress?.comebackMemo
  if (!m || !at || String(m.at || '').slice(0, 10) !== at || !Array.isArray(m.steps)) return {}
  return Object.fromEntries(m.steps.map(s => [s, true]))
}

// Hilfe-Stufe der Szene im Ablauf. Eine schon gemeisterte Szene spielt man sonst eine
// Stufe SCHWERER (players.jsx: HARDER_SCAFFOLD) – nach Wochen Pause wäre das verkehrt
// herum. Darum: bisherige Stufe behalten, nach langer Pause (≥ 6 Wochen) eine leichter.
const EASIER_SCAFFOLD = { frei: 'mittel', mittel: 'voll', voll: 'voll' }
export function comebackSceneScaffold(stage, scaffold) {
  const s = scaffold || 'voll'
  return stage === 'lang' ? (EASIER_SCAFFOLD[s] || s) : s
}

// ── Inhalte für Rückblick, Szene und Kurz-Test ───────────────────────────────
const isWorld = n => !!n && !!n.world
// Schlüssel einer Etappe für etappeStatus: ihre ID aus data/stages.js (Feld etappe der
// Überschrift). Ohne sie (Test-Pfade) der Name. Alte Einträge unter den früheren
// Welt-Namen bleiben wirkungslos liegen – der Status gilt ohnehin nur je Rückkehr.
export const etappeKey = header => header.etappe || header.id || header.world

// Welten in Pfad-Reihenfolge mit ihren Stationen: [{ key, world, sub, start, nodes }].
export function worldsOf(path = PATH) {
  const out = []
  path.forEach((n, i) => {
    if (isWorld(n)) out.push({ key: etappeKey(n), world: n.world, sub: n.sub, start: i, nodes: [] })
    else if (out.length && n.type) out[out.length - 1].nodes.push(n)
  })
  return out
}

// Welten, in denen schon etwas erledigt ist, die zuletzt erlebte am Ende (lib/path.js:
// experiencedOrder – der Fuji aus der alten Ordnung zählt vor Tokyo, nicht danach).
export function experiencedWorlds(progress, { path = PATH } = {}) {
  const pos = new Map(experiencedOrder(path, progress).map((n, i) => [n, i]))
  return worldsOf(path)
    .map(w => ({ w, last: Math.max(-1, ...w.nodes.map(n => pos.get(n) ?? -1)) }))
    .filter(x => x.last >= 0)
    .sort((a, b) => a.last - b.last)
    .map(x => x.w)
}

// Furigana-Schreibweise '日本(にほん)に着(つ)きました。' → '日本に着きました。'
const plainJp = s => String(s || '').replace(/\([^)]*\)/g, '')
// Deutsche Vorgabe aus einem Satzbau-Prompt: 'Bilde: „Ich schaue in den Himmel."'
export function germanOfPrompt(prompt) {
  const m = /„([^“”"]+)[“”"]/.exec(prompt || '')
  return m ? m[1].trim() : null
}

// „Was bisher geschah“: die letzten drei Story-Beats der erlebten Kapitel, endend
// mit dem zuletzt erlebten abgeschlossenen Kapitel (lib/path.js: experiencedOrder –
// Abschlusszeiten werden nicht gespeichert). Hat dieses Kapitel weniger als drei
// Beats, kommen die letzten des vorigen dazu. Erklär-Zeilen („Neu: …“,
// „Schon bekannt: …“) zählen nicht.
// → [{ chapterId, title, jp, tr, text }]
export function recapBeats(progress, { path = PATH, count = 3 } = {}) {
  const beats = []
  for (const n of experiencedOrder(path, progress)) {
    if (n.type !== 'chapter') continue
    const c = CHAPTER_BY_ID[n.id]
    if (!c) continue
    for (const s of c.steps) {
      // „Neu: …“- und „Schon bekannt: …“-Zeilen sind Grammatik-Erklärungen, keine Handlung – im Rückblick fehl am Platz.
      if (s.kind === 'story' && !/^(Neu|Schon bekannt)\b/.test(s.text || '')) beats.push({ chapterId: c.id, title: c.title, jp: s.jp || null, tr: s.tr || null, text: s.text || '' })
    }
  }
  return beats.slice(-count)
}

// Die zuletzt gemeisterte Szene (letzte erledigte Szene im Pfad mit eigenen Zügen;
// Wiederholungs-Knoten würfeln ihre Züge nur zusammen) oder null.
export function lastMasteredScene(progress, { path = PATH } = {}) {
  let found = null
  for (const n of path) {
    if (n.type !== 'dialog' || !isNodeDone(n, progress)) continue
    const d = DIALOGS.find(x => x.id === n.id)
    if (d && !d.review && d.turns?.length) found = d
  }
  return found
}

// Prüfstoff einer Welt aus ihren erledigten Kapiteln.
//   listen: Satz hören → Bedeutung  { say, de }
//   build:  Deutsch → Satz bauen    { step (Satzbau-Schritt), de }
//   scene:  Szenenantwort wählen    { step (Kapitel-Dialog-Schritt) }
function worldMaterial(world, progress) {
  const listen = [], build = [], scene = []
  for (const n of world.nodes) {
    if (n.type !== 'chapter' || !isNodeDone(n, progress)) continue
    const c = CHAPTER_BY_ID[n.id]
    if (!c) continue
    c.steps.forEach((s, i) => {
      const id = `${c.id}/${i}`
      if (s.kind === 'build') {
        const de = germanOfPrompt(s.prompt)
        build.push({ id, chapterId: c.id, step: s, de })
        if (de && s.tr) listen.push({ id: `${id}/l`, chapterId: c.id, say: plainJp(s.tr), de })
      } else if (s.kind === 'story' && s.jp && s.tr) {
        listen.push({ id, chapterId: c.id, say: plainJp(s.jp), de: s.tr })
      } else if (s.kind === 'dialog' && s.options?.length) {
        scene.push({ id, chapterId: c.id, step: s })
      }
    })
  }
  // Derselbe Satz steht oft als Story-Zeile UND als Satzbau-Lösung: nur einmal hören.
  const seen = new Set()
  return { listen: listen.filter(l => !seen.has(l.say) && seen.add(l.say)), build, scene }
}

// Einfacher, reproduzierbarer Zufall für Tests (mulberry32).
export function seededRandom(seed = 1) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const shuffle = (arr, rng) => {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

export const QUICK_TEST_WORLDS = 3
export const QUICK_TEST_PER_WORLD = 4
// Reihenfolge der Aufgabenarten je Welt; fehlt Stoff einer Art, springt die nächste ein.
const KIND_CYCLE = ['listen', 'build', 'scene', 'listen']

// Kurz-Test nach langer Pause: je QUICK_TEST_PER_WORLD Aufgaben aus den letzten
// QUICK_TEST_WORLDS (zuletzt erlebten) Welten mit erledigten Kapiteln (zusammen höchstens 12).
// → [{ id, kind, worldKey, world, chapterId, … }]; listen-Aufgaben bringen ihre drei
// Antwortmöglichkeiten (`options`, deutsch) gleich mit.
export function buildQuickTest(progress, { path = PATH, rng = Math.random } = {}) {
  const worlds = experiencedWorlds(progress, { path })
    .map(w => ({ ...w, mat: worldMaterial(w, progress) }))
    .filter(w => w.mat.listen.length + w.mat.build.length + w.mat.scene.length > 0)
    .slice(-QUICK_TEST_WORLDS)
  // Ablenker für Hör-Aufgaben: Bedeutungen aus ANDEREN Welten zuerst – Sätze derselben
  // Welt ähneln sich oft zu sehr („Morgen gehen wir in den Park.“ / „Lass uns morgen …“).
  const meanings = worldsOf(path).flatMap(w => worldMaterial(w, progress).listen.map(l => ({ de: l.de, worldKey: w.key })))
  const tasks = []
  for (const w of worlds) {
    const pools = { listen: shuffle(w.mat.listen, rng), build: shuffle(w.mat.build, rng), scene: shuffle(w.mat.scene, rng) }
    // Derselbe Satz nicht zweimal in einer Welt (etwa als Satzbau UND als Hör-Aufgabe –
    // die eine verriete die andere).
    const used = new Set()
    const sentenceOf = item => item.say || (item.step?.tr ? plainJp(item.step.tr) : item.id)
    const take = kind => {
      while (pools[kind].length) {
        const item = pools[kind].shift()
        const key = sentenceOf(item)
        if (used.has(key)) continue
        used.add(key)
        return item
      }
      return null
    }
    let n = 0
    for (let i = 0; n < QUICK_TEST_PER_WORLD && i < KIND_CYCLE.length * 3; i++) {
      const order = [KIND_CYCLE[i % KIND_CYCLE.length], 'listen', 'build', 'scene']
      let item = null, kind = null
      for (const k of order) { item = take(k); if (item) { kind = k; break } }
      if (!item) break
      const task = { id: item.id, kind, worldKey: w.key, world: w.world, chapterId: item.chapterId }
      if (kind === 'listen') {
        const other = [...new Set(meanings.filter(m => m.worldKey !== w.key).map(m => m.de))]
        const same = [...new Set(meanings.filter(m => m.worldKey === w.key).map(m => m.de))]
        const wrong = [...new Set([...shuffle(other, rng), ...shuffle(same, rng)])].filter(m => m !== item.de).slice(0, 2)
        Object.assign(task, { say: item.say, answer: item.de, options: shuffle([item.de, ...wrong], rng) })
      } else {
        task.step = item.step
      }
      tasks.push(task)
      n++
    }
  }
  return tasks
}

// Grenzen der Etappen-Wertung im Kurz-Test.
export const TEST_WEAK = 0.5   // darunter: auffrischen
export const TEST_STRONG = 0.8 // darüber: überfällige Karten der Etappe ohne Abfrage staffeln

// Auswertung je Welt: results = { [taskId]: true|false } (fehlende Antwort = falsch).
// → [{ key, world, correct, total, ratio, status: 'auffrischen' | 'ok' | 'sicher' }]
export function scoreQuickTest(tasks, results = {}) {
  const by = new Map()
  for (const t of tasks) {
    const e = by.get(t.worldKey) || { key: t.worldKey, world: t.world, correct: 0, total: 0 }
    e.total++
    if (results[t.id]) e.correct++
    by.set(t.worldKey, e)
  }
  return [...by.values()].map(e => {
    const ratio = e.total ? e.correct / e.total : 0
    const status = ratio < TEST_WEAK ? 'auffrischen' : ratio > TEST_STRONG ? 'sicher' : 'ok'
    return { ...e, ratio, status }
  })
}

// Kurz-Test dieser Rückkehr schon gemacht? saveQuickTest schreibt etappeStatusAt (Tag des
// Tests) – so gilt der Schritt auch nach einem App-Neustart als erledigt.
export function quickTestDone(progress, at) {
  const t = progress?.etappeStatusAt ? String(progress.etappeStatusAt).slice(0, 10) : null
  return !!(t && at && t >= at)
}

// Etappen-Status, der für die laufende (oder heute erkannte) Rückkehr gilt: nur aus einem
// Kurz-Test ab deren comebackAt. Ein „auffrischen“ von einer früheren Rückkehr soll nicht
// bei jeder späteren wieder auftauchen und Karten ins Deck ziehen. (Auf dem Stempel hebt ein
// seither bestandener Etappen-Check es auf: lib/stageCheck.js: stageStamps.)
// Auch innerhalb davon gelten nur die Welten, die dieser Test geprüft hat (etappeStatusKeys):
// etappeStatus wird per Deep-Merge geschrieben, Welten älterer Tests bleiben in der Map.
// Ohne etappeStatusKeys (Lernstand von vor diesem Feld) gilt die ganze Map.
export function freshEtappeStatus(progress, today = localDate()) {
  const at = comebackState(progress, today).at
  if (!quickTestDone(progress, at)) return {}
  const all = progress?.etappeStatus || {}
  const keys = progress?.etappeStatusKeys
  if (!Array.isArray(keys)) return all
  return Object.fromEntries(keys.filter(k => k in all).map(k => [k, all[k]]))
}

// Patch für progress.etappeStatus aus einer Auswertung: { [key]: status }.
export function etappeStatusPatch(scores) {
  return Object.fromEntries(scores.map(s => [s.key, s.status]))
}

// Welten, die nach dem Kurz-Test dieser Rückkehr aufgefrischt werden sollen, samt dem
// letzten erledigten Kapitel darin (zum direkten Üben). → [{ key, world, sub, chapterId }]
export function refreshWorlds(progress, { path = PATH, today = localDate() } = {}) {
  const status = freshEtappeStatus(progress, today)
  return worldsOf(path)
    .filter(w => status[w.key] === 'auffrischen')
    .map(w => {
      const ch = [...w.nodes].reverse().find(n => n.type === 'chapter' && isNodeDone(n, progress))
      return { key: w.key, world: w.world, sub: w.sub, chapterId: ch ? ch.id : null }
    })
}
