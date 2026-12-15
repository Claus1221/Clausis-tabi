import { useEffect, useRef, useState } from 'react'
import { doc, onSnapshot, setDoc, getDocFromServer, arrayUnion, increment } from 'firebase/firestore'
import { db } from './firebase'
import { progressPath } from './lib/lang'
import { checkPatch } from './lib/checkScore'
import { XP_PER_CHECK } from './lib/xp'

// Der Standard wird als Live-Zustand von allen geteilt – eingefroren, damit
// ihn kein Verbraucher versehentlich für alle verändert.
function deepFreeze(o) {
  Object.values(o).forEach(v => { if (v && typeof v === 'object') deepFreeze(v) })
  return Object.freeze(o)
}

// Standard-Fortschritt für einen neuen Nutzer: alles bei 0.
export const DEFAULT_PROGRESS = deepFreeze({
  completedLessons: [],    // IDs abgeschlossener Kana-Lektionen, z.B. ['h1','h2']
  completedWordBlocks: [], // IDs abgeschlossener Wort-Blöcke, z.B. ['wb1']
  completedGrammar: [],    // IDs gelesener Grammatik-Themen, z.B. ['g1']
  completedChapters: [],   // IDs abgeschlossener Geschichts-Kapitel, z.B. ['c1']
  completedDialogs: [],    // IDs abgeschlossener Gesprächs-Szenen, z.B. ['d1']
  completedTalks: [],      // IDs gemeisterter freier KI-Gespräche, z.B. ['t-d2']
  extraPhrases: {},        // { 'また あとで。': { kana, de, addedAt } } → aus Gesprächen übernommene Wendungen (SRS)
  chapterStars: {},        // { 'c1': 3 }  → höchster je erreichter Sterne-Stand je Kapitel (1–5)
  xpByDate: {},            // { 'YYYY-MM-DD': XP }  → XP heute, Streak, Wochenchart
  history: {},             // { 'YYYY-MM-DD': { kana, words, grammar, chapters, scenes } } → Wochen-Rückblick
  srs: {},                 // { '山': { ease, interval, reps, due } }  → Wiederholungsplan
  settings: {},            // Nutzer-Einstellungen (s. SETTINGS_DEFAULTS)
  // Wiedereinstieg (lib/comeback.js) – alles optional, alte Clients ignorieren es:
  lastActive: null,        // 'YYYY-MM-DD' des letzten Lerntags (XP, Bewertung, Abschluss)
  comebackAt: null,        // 'YYYY-MM-DD': Tag, an dem eine Rückkehr nach ≥ 4 Tagen erkannt wurde
  comebackDone: null,      // 'YYYY-MM-DD': Willkommens-Ablauf dieser Rückkehr abgeschlossen
  etappeStatus: {},        // { [Welt/Etappe]: 'auffrischen' | 'ok' | 'sicher' } aus dem Kurz-Test
  etappeStatusAt: null,    // 'YYYY-MM-DD': Tag des letzten Kurz-Tests (Schritt erledigt, Status gilt)
  etappeStatusKeys: null,  // ['Welt', …]: im letzten Kurz-Test geprüfte Welten (nur deren Status gilt)
  comebackMemo: null,      // { at: 'YYYY-MM-DD', steps: ['recap', 'scene', …] }: erledigte Ablauf-Schritte
  // Etappen-Checks (lib/stageCheck.js) – optional: { e1: { best: Prozent, at: 'YYYY-MM-DD', passed } }
  checks: {},
})

// Das Objekt, das reset() schreibt: jedes Lernstand-Feld leer, nur die
// Einstellungen bleiben. Aus DEFAULT_PROGRESS abgeleitet, damit ein neues Feld
// beim Zurücksetzen nie vergessen wird. Ausnahme unter den Einstellungen: stampedAtLaunch
// (Etappen-Stempel aus der Zeit vor den Checks) ist Lernstand und wird mitgeleert.
export function emptyProgress(settings = {}) {
  return { ...DEFAULT_PROGRESS, settings: settings && 'stampedAtLaunch' in settings ? { ...settings, stampedAtLaunch: [] } : settings }
}

// Was der Hook nach außen zeigt: nur Daten, die zum AKTUELLEN Nutzer+Sprache
// gehören. Beim Sprachwechsel ist so nie – auch nicht für einen Render – der
// Stand der anderen Sprache sichtbar oder beschreibbar.
export function progressView(loaded, key) {
  if (loaded && loaded.key === key) {
    // known: Daten stammen aus einem echten Snapshot. Sonst (Fehler vor dem
    // ersten Snapshot) zeigt die UI Standardwerte, der echte Stand ist aber
    // unbekannt – darauf aufbauend darf nichts geschrieben werden.
    return { progress: loaded.data, loading: false, canCompute: !!loaded.known }
  }
  return { progress: DEFAULT_PROGRESS, loading: true, canCompute: false }
}

// Zustand nach einem Listener-Fehler: schon geladene Daten desselben Schlüssels
// bleiben stehen (wie vor der Sprachwahl), sonst Standardwerte mit unbekanntem Stand.
export function afterListenerError(prev, key) {
  return prev && prev.key === key ? prev : { key, data: DEFAULT_PROGRESS, known: false }
}

const DAILY_GOAL = 200      // XP-Ziel pro Tag (Standard, per Einstellungen änderbar)
const XP_PER_LEVEL = 1000   // XP für ein Level

// Einstellbare Parameter mit ihren Standardwerten. Was der Nutzer ändert, landet
// unter progress.settings; fehlende Werte fallen auf diese Defaults zurück.
export const SETTINGS_DEFAULTS = {
  options: 6,             // Antwortmöglichkeiten bei Erkennen/Hören (4–8)
  dailyGoal: DAILY_GOAL,  // XP-Tagesziel
  roundSize: 12,          // Aufgaben pro Übungsrunde
  freeSize: 20,           // Karten je Fleiß-Session
  standardReview: 'mix',  // veraltet: wird nicht mehr gelesen (alle Einstiege starten lib/reviewPlan.js), bleibt nur gespeichert
  // Tagesumfang der Wiederholung ('klein' | 'mittel' | 'gross' = 15/30/45 Karten) steht
  // als settings.dailySize; fehlt er, leitet lib/reviewPlan.js: dailySizeOf ihn aus dailyGoal ab.
  audioOnlyDialogs: false, // Gesprächs-Szenen: NPC-Zeile erst als Text nach der Antwort (echtes Hörverstehen)
  speakDialogs: false,     // Gesprächs-Szenen: Antwort sprechen statt antippen (Spracherkennung, Chrome/Android)
  // Freies KI-Gespräch: wie viel Text mitläuft. 'gestuetzt' = japanische Zeile
  // sofort sichtbar · 'hoerend' = erst auf Wunsch (Standard, echtes Hören) ·
  // 'immersiv' = zusätzlich ohne deutsche Übersetzung.
  talkScaffold: 'hoerend',
  // Freies Gespräch: Antwort-Vorschläge einblenden. 'auto' = beim ersten
  // Durchgang einer Situation ja, danach nicht mehr (Sicherheitsnetz, das sich
  // von selbst löst). 'immer' / 'aus' überstimmen das.
  talkGuide: 'auto',
}

// Einstellungen mit Defaults zusammenführen (eine Quelle für alle Screens).
export function getSettings(progress) {
  return { ...SETTINGS_DEFAULTS, ...(progress.settings || {}) }
}

// ─── Datums-Helfer (lokale Zeitzone) ─────────────────────────────────────────
export function localDate(d = new Date()) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
function dateWithOffset(offset) {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return d
}
export function addDays(n) {
  return localDate(dateWithOffset(n))
}
// Tages-String `n` Tage nach dem Tag `day` ('YYYY-MM-DD'), unabhängig von der Uhrzeit.
export function dayPlus(day, n) {
  const [y, m, d] = String(day).slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

// Lokaler Zeitstempel 'YYYY-MM-DDTHH:mm' – für untertägige Fälligkeiten.
// Sortiert per String-Vergleich korrekt MIT reinen Tages-Strings gemischt:
// '2026-07-07' <= '2026-07-07T09:00' (Tages-Fälligkeit gilt ab Tagesbeginn).
export function localDateTime(d = new Date()) {
  const h = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${localDate(d)}T${h}:${min}`
}
export function addHours(n) {
  const d = new Date()
  d.setHours(d.getHours() + n)
  return localDateTime(d)
}

// Ist eine SRS-Karte jetzt fällig? `due` ist entweder ein Tages-String
// (fällig ab Tagesbeginn) oder ein Zeitstempel (fällig ab dieser Uhrzeit).
export function isDue(entry) {
  return !entry || !entry.due || entry.due <= localDateTime()
}

// ─── Kenntnisstufen ───────────────────────────────────────────────────────────
// Intervall-Grenzen (in Tagen) zwischen den 5 Stufen:
//   Neu <1 · Lernphase <7 · Vertraut <30 · Gefestigt <120 · Gemeistert ≥120
// Einzige Quelle der Wahrheit – die Statistik in Mein Japanisch (SRS_STAGES) baut darauf auf.
export const SRS_STAGE_BOUNDS = [1, 7, 30, 120]

// Beim Vergessen nur EINE Kenntnisstufe zurück: neues Intervall = Untergrenze der
// nächst-niedrigeren Stufe (mind. 1 Tag, damit der SM-2-Multiplikator weiter greift).
function relaxedLapseInterval(interval) {
  const floors = [0, ...SRS_STAGE_BOUNDS] // Untergrenze je Stufe
  let idx = 0
  for (let i = floors.length - 1; i >= 0; i--) {
    if ((interval || 0) >= floors[i]) { idx = i; break }
  }
  return Math.max(1, floors[Math.max(0, idx - 1)])
}

// Nach „Nochmal" kommt die Karte nach so vielen Stunden erneut – lernwirksamer
// Abruf noch am selben Tag statt erst morgen (untertägiger Wiederholungsschritt).
export const LAPSE_RETRY_HOURS = 4

// Nach einem Rückfall bringt das nächste Bestehen die Karte höchstens so viele Tage weit.
// Ohne Grenze käme sie nach relaxedLapseInterval × ease erst in rund zwei Monaten wieder –
// vier Stunden nach dem Vergessen.
export const LAPSE_PASS_MAX = 7
// Anteil der tatsächlich überstandenen Zeit, der beim Bestehen als Intervall angerechnet wird.
export const ELAPSED_CREDIT = 0.8

// Ganze Tage seit der letzten Bewertung. `lr` (Tag der letzten Bewertung, schreibt reviewCard)
// fehlt bei alten Karten – dann gilt due − interval. Nie negativ, ohne Fälligkeit 0.
export function elapsedDays(entry, today = localDate()) {
  const num = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000 }
  const last = entry?.lr ? num(entry.lr) : entry?.due ? num(entry.due) - (entry.interval || 0) : NaN
  const n = num(today) - last
  return n > 0 ? n : 0
}

// ─── SRS (SM-2-Algorithmus) ───────────────────────────────────────────────────
// quality: 1 = Nochmal (vergessen), 3 = Schwer, 4 = Gut, 5 = Leicht.
// Zwei Zusätze für Rückkehrer:
//   • Wer eine Karte nach langer Pause noch sicher weiß (Gut/Leicht), hat mehr gezeigt, als ihr
//     Intervall verlangte: Es zählen mindestens 80 % der überstandenen Tage. Bei „Schwer“ nicht –
//     die Erinnerung war knapp. Auch nicht für Karten, die noch nie bestanden wurden (reps 0).
//   • Nach „Nochmal“ trägt die Karte `lapsed: true`; das nächste Bestehen bringt sie höchstens
//     LAPSE_PASS_MAX Tage weit und setzt es auf false (nicht weglassen: gespeichert wird per
//     Merge, ein fehlendes Feld bliebe stehen). Eine untertägige Fälligkeit („T“) schreibt nur
//     ein Rückfall; sie zählt immer, auch neben lapsed: false – ältere App-Versionen auf einem
//     zweiten Gerät kennen das Feld nicht.
export function sm2(prev, quality, today = localDate()) {
  const lapsed = prev?.lapsed === true || (typeof prev?.due === 'string' && prev.due.includes('T'))
  const survived = prev?.reps > 0 && quality >= 4 ? Math.round(elapsedDays(prev, today) * ELAPSED_CREDIT) : 0
  let ease = prev?.ease ?? 2.5
  let interval = prev?.interval ?? 0
  let reps = prev?.reps ?? 0
  let due

  if (quality < 3) {
    // Entspannter Rückfall: Kenntnisstand nur eine Stufe zurück, der Lernfortschritt
    // bleibt großteils erhalten – die Karte wird aber schon nach ein paar Stunden
    // wieder fällig (Auffrischung noch am selben Tag, z. B. in der Abend-Session).
    interval = relaxedLapseInterval(interval)
    reps = Math.max(2, reps - 1) // Multiplikator-Pfad halten, nicht wieder von vorn lernen
    due = addHours(LAPSE_RETRY_HOURS)
  } else {
    reps += 1
    if (reps === 1) interval = 1
    else if (reps === 2) interval = 6
    else interval = Math.round(interval * ease)
    interval = lapsed ? Math.min(interval, LAPSE_PASS_MAX) : Math.max(interval, survived)
    due = addDays(interval)
  }
  ease = ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
  if (ease < 1.3) ease = 1.3

  const next = { ease: Math.round(ease * 100) / 100, interval, reps, due }
  if (quality < 3) next.lapsed = true
  else if (lapsed) next.lapsed = false
  return next
}

// Welche der gelernten Karten (`learned`, z. B. aus lib/learned.js) sind jetzt
// fällig (oder neu/noch nie wiederholt)?
export function dueItems(progress, learned) {
  const srs = progress.srs || {}
  return learned.filter(k => isDue(srs[k]))
}
// Alter Name aus der Zeit, als nur Kana wiederholt wurden – bleibt als Alias.
export const dueKana = dueItems

// ─── Abgeleitete Statistiken aus dem gespeicherten Fortschritt ────────────────
export function computeStats(progress) {
  const xpByDate = progress.xpByDate || {}
  const today = localDate()
  const xpToday = xpByDate[today] || 0
  const totalXp = Object.values(xpByDate).reduce((a, b) => a + (b || 0), 0)
  const level = Math.floor(totalXp / XP_PER_LEVEL) + 1

  // Streak = aufeinanderfolgende Tage mit XP > 0.
  // Startet heute (falls heute schon XP) oder gestern (heute noch offen).
  let streak = 0
  const startOffset = xpToday > 0 ? 0 : -1
  for (let o = startOffset; o > -400; o--) {
    const key = localDate(dateWithOffset(o))
    if ((xpByDate[key] || 0) > 0) streak++
    else break
  }

  const goal = progress.settings?.dailyGoal ?? DAILY_GOAL
  return { xpToday, totalXp, level, streak, goal }
}

// ─── Rückstand glätten / staffeln (Wiedereinstieg) ───────────────────────────
// Nach einer Pause werden die fälligen Karten, die nicht in der Auffrischung dran
// waren, in Prioritäts-Reihenfolge (`keys`, z. B. lib/reviewPlan.js: backlogKeys) auf
// die nächsten Tage verteilt: due = heute + 1 + floor(i / 15), höchstens + 14 (bei mehr
// als 210 Karten entsprechend mehr pro Tag, siehe backlogPerDay). Karten
// werden nur nach HINTEN verschoben, nie nach vorn; ease/interval/reps/Notiz bleiben
// (Deep-Merge).
export const BACKLOG_PER_DAY = 15
export const BACKLOG_MAX_DAYS = 14
// Karte ohne Eintrag bekommt einen vollständigen Start-Eintrag, sonst nur `due` – plus das, was
// bisher allein in der alten Fälligkeit steckte und sonst mit ihr verloren ginge: den Tag der
// letzten Bewertung (`lr` = due − interval, siehe elapsedDays) und den Rückfall (`lapsed`).
function duePatch(entry, due) {
  if (entry?.due && String(entry.due).slice(0, 10) >= due) return null
  if (entry?.due == null) return { ease: entry?.ease ?? 2.5, interval: entry?.interval ?? 0, reps: entry?.reps ?? 0, due }
  const p = { due }
  if (!entry.lr && entry.reps > 0 && entry.interval > 0) p.lr = dayPlus(entry.due, -entry.interval)
  if (entry.lapsed !== true && String(entry.due).includes('T')) p.lapsed = true
  return p
}
// Mehr als 14 × 15 Karten: gleichmäßig auf die 14 Tage statt alles Übrige auf den letzten.
export const backlogPerDay = n => Math.max(BACKLOG_PER_DAY, Math.ceil((n || 0) / BACKLOG_MAX_DAYS))
// Über wie viele Tage verteilt spreadBacklogPatch n Karten (= größte Verschiebung)?
export const backlogSpreadDays = n => (n > 0 ? Math.min(BACKLOG_MAX_DAYS, Math.ceil(n / backlogPerDay(n))) : 0)
export function spreadBacklogPatch(srs, keys, today = localDate()) {
  const patch = {}
  const perDay = backlogPerDay((keys || []).length)
  ;(keys || []).forEach((k, i) => {
    const p = duePatch((srs || {})[k], dayPlus(today, Math.min(BACKLOG_MAX_DAYS, 1 + Math.floor(i / perDay))))
    if (p) patch[k] = p
  })
  return patch
}
// Nach dem Kurz-Test: überfällige Karten einer sicher sitzenden Etappe ohne
// Einzelabfrage auf heute + 3 … 10 Tage staffeln. Die Intervalle bleiben, Erfolg
// wird also nicht bestraft; auch hier nur nach hinten.
export function staggerPatch(srs, keys, today = localDate()) {
  const patch = {}
  ;(keys || []).forEach((k, i) => {
    const p = duePatch((srs || {})[k], dayPlus(today, 3 + (i % 8)))
    if (p) patch[k] = p
  })
  return patch
}

// Neue Karten einplanen (Kern von useProgress: scheduleNew, rein und testbar): nur noch
// ungeplante Keys – kein Eintrag ODER nur eine Notiz ohne Fälligkeit (z. B. wenn vor dem
// ersten Review schon eine Merkhilfe gespeichert wurde) –, gestaffelt NEW_PER_DAY pro Tag
// ab morgen, in der Reihenfolge von `keys`. → Patch für srs (leer = nichts zu tun).
export const NEW_PER_DAY = 8
export function scheduleNewPatch(srs, keys) {
  const cur = srs || {}
  const fresh = (keys || []).filter(k => !cur[k] || cur[k].due == null)
  const updates = {}
  fresh.forEach((k, i) => {
    updates[k] = { ease: 2.5, interval: 0, reps: 0, due: addDays(1 + Math.floor(i / NEW_PER_DAY)) }
  })
  return updates
}

// Hat Firestore den Zugriff verweigert? Das passiert, wenn der Admin jemanden
// sperrt, während die App offen ist (Regeln prüfen die Freigabeliste).
export function isDeniedError(err) {
  return err?.code === 'permission-denied'
}

// ─── Hook: lädt live aus Firestore und liefert Schreib-Funktionen ─────────────
// Der Lernstand liegt je Sprache in einem eigenen Dokument (progressPath):
// Japanisch unter users/{uid}, jede weitere Sprache darunter.
// opts.onDenied: wird (höchstens einmal je Nutzer) gerufen, wenn Lesen/Schreiben
// mit permission-denied scheitert – die App prüft dann den Zugang neu.
export function useProgress(uid, lang = 'ja', opts = {}) {
  // Geladene Daten samt dem Schlüssel (Nutzer|Sprache), zu dem sie gehören.
  const key = `${uid}|${lang}`
  const [loaded, setLoaded] = useState(null)
  const { progress, loading, canCompute } = progressView(loaded, key)
  // Schreib-Funktionen lesen Nutzer/Sprache/Stand zum AUFRUFZEITPUNKT aus dieser
  // Ref: eine vor einem Sprachwechsel gemerkte Funktion schreibt sonst ins alte
  // Dokument oder rechnet aus den Daten der alten Sprache.
  const latest = useRef({})
  latest.current = { uid, lang, progress, canCompute }
  // Echter Schreibfehler (z. B. von Firestore-Regeln verweigert) – NICHT bloßes
  // Offline-Sein: das fängt der lokale Cache (firebase.js) unsichtbar ab und
  // synchronisiert automatisch, sobald wieder Netz da ist.
  const [saveError, setSaveError] = useState(null)

  // Neuester Callback in einer Ref: so hängt der Firestore-Listener nicht an
  // dessen Identität (AuthGate erzeugt sie bei jedem Render neu).
  const onDeniedRef = useRef(opts.onDenied)
  onDeniedRef.current = opts.onDenied
  // Mehrere gleichzeitig scheiternde Zugriffe sollen nur EINE Neuprüfung auslösen.
  const deniedRef = useRef(false)
  useEffect(() => { deniedRef.current = false }, [uid, lang])
  const handleDenied = (err) => {
    if (!isDeniedError(err) || deniedRef.current) return
    deniedRef.current = true
    onDeniedRef.current?.()
  }

  useEffect(() => {
    // Ohne Nutzer (lokaler Dev-Bypass) gibt es nichts zu laden: Standardwerte.
    if (!uid || !db) { setLoaded({ key, data: DEFAULT_PROGRESS, known: false }); return }
    const unsub = onSnapshot(
      doc(db, ...progressPath(uid, lang)),
      snap => {
        setLoaded({ key, data: snap.exists() ? { ...DEFAULT_PROGRESS, ...snap.data() } : DEFAULT_PROGRESS, known: true })
      },
      // Nach einem Fehler nicht ewig „lädt"; geladene Daten bleiben erhalten.
      err => { setLoaded(prev => afterListenerError(prev, key)); handleDenied(err) },
    )
    return unsub
  }, [uid, lang])

  // Das Dokument wird bei jedem Schreiben für den AKTUELLEN Nutzer/Sprache
  // gebildet – nie aus einem Rest der vorherigen Sprache.
  const ref = () => doc(db, ...progressPath(latest.current.uid, latest.current.lang))

  // Schreibt sicher: fängt echte Fehler ab (Firestore-Regel verweigert, Quota,
  // korrupte Daten) und macht sie über `saveError` sichtbar, statt den
  // Fortschritt kommentarlos verschwinden zu lassen.
  const safeWrite = async (data, setOpts) => {
    try {
      await setDoc(ref(), data, setOpts)
      setSaveError(null)
    } catch (err) {
      setSaveError(err?.message || 'Speichern fehlgeschlagen')
      handleDenied(err)
    }
  }

  // XP für heute gutschreiben (atomar per increment, auch geräteübergreifend korrekt).
  const awardXp = async (amount) => {
    const L = latest.current
    if (!L.uid || !db || !amount) return
    await safeWrite({ xpByDate: { [localDate()]: increment(amount) }, lastActive: localDate() }, { merge: true })
  }

  // Tages-Journal für den Wochen-Rückblick: kleine Zähler je Datum (z. B.
  // { kana: 5 } oder { chapters: 1, words: 5 }). Läuft atomar im selben
  // Schreibvorgang wie der Abschluss mit.
  const histPatch = (stats) => {
    const inc = {}
    for (const [k, v] of Object.entries(stats || {})) if (v) inc[k] = increment(v)
    return Object.keys(inc).length ? { history: { [localDate()]: inc } } : {}
  }

  // Lektion abschließen: als erledigt markieren UND XP gutschreiben.
  const completeLesson = async (id, xp = 0, stats) => {
    const L = latest.current
    if (!L.uid || !db) return
    await safeWrite(
      { completedLessons: arrayUnion(id), xpByDate: { [localDate()]: increment(xp) }, lastActive: localDate(), ...histPatch(stats) },
      { merge: true },
    )
  }

  // Einen Wort-Block als abgeschlossen markieren + XP gutschreiben.
  const completeWordBlock = async (blockId, xp = 0, stats) => {
    const L = latest.current
    if (!L.uid || !db) return
    await safeWrite(
      { completedWordBlocks: arrayUnion(blockId), xpByDate: { [localDate()]: increment(xp) }, lastActive: localDate(), ...histPatch(stats) },
      { merge: true },
    )
  }

  // Ein Grammatik-Thema als gelernt markieren + XP gutschreiben.
  const completeGrammar = async (grammarId, xp = 0, stats = { grammar: 1 }) => {
    const L = latest.current
    if (!L.uid || !db) return
    await safeWrite(
      { completedGrammar: arrayUnion(grammarId), xpByDate: { [localDate()]: increment(xp) }, lastActive: localDate(), ...histPatch(stats) },
      { merge: true },
    )
  }

  // Ein Geschichts-Kapitel als abgeschlossen markieren + XP gutschreiben.
  const completeChapter = async (chapterId, xp = 0, stats = { chapters: 1 }) => {
    const L = latest.current
    if (!L.uid || !db) return
    await safeWrite(
      { completedChapters: arrayUnion(chapterId), xpByDate: { [localDate()]: increment(xp) }, lastActive: localDate(), ...histPatch(stats) },
      { merge: true },
    )
  }

  // Eine Gesprächs-Szene als abgeschlossen markieren + XP gutschreiben.
  const completeDialog = async (dialogId, xp = 0, stats = { scenes: 1 }) => {
    const L = latest.current
    if (!L.uid || !db) return
    await safeWrite(
      { completedDialogs: arrayUnion(dialogId), xpByDate: { [localDate()]: increment(xp) }, lastActive: localDate(), ...histPatch(stats) },
      { merge: true },
    )
  }

  // Ein freies KI-Gespräch als gemeistert markieren + XP gutschreiben. Zählt im
  // Tages-Journal als Szene mit (es IST eine Gesprächs-Übung).
  const completeTalk = async (talkId, xp = 0, stats = { scenes: 1 }) => {
    const L = latest.current
    if (!L.uid || !db) return
    await safeWrite(
      { completedTalks: arrayUnion(talkId), xpByDate: { [localDate()]: increment(xp) }, lastActive: localDate(), ...histPatch(stats) },
      { merge: true },
    )
  }

  // Eine im Gespräch aufgeschnappte Wendung als eigene SRS-Karte übernehmen.
  // Karten-Schlüssel = der japanische Text (wie bei Wörtern/Kana). Die Karte
  // wird sofort eingeplant, damit sie im normalen Wiederholungs-Rhythmus
  // auftaucht statt in einem Sonderweg. Idempotent: bereits vorhandene
  // Wendungen werden nicht erneut eingeplant (der Lernstand bliebe sonst stehen).
  // Die folgenden Funktionen rechnen aus `progress` und schreiben daher nicht,
  // solange kein echter Snapshot für die aktuelle Sprache vorliegt (`canCompute`):
  // Davor ist progress nur der Standard,
  // und darauf aufbauend würde echter Lernstand überschrieben.
  const addPhrase = async (jp, kana, de) => {
    const L = latest.current
    if (!L.canCompute || !L.uid || !db || !jp) return
    const known = (L.progress.extraPhrases || {})[jp]
    const patch = { extraPhrases: { [jp]: { kana: kana || jp, de: de || '', addedAt: localDate() } } }
    if (!known && !(L.progress.srs || {})[jp]) {
      patch.srs = { [jp]: { ease: 2.5, interval: 0, reps: 0, due: addDays(1) } }
    }
    await safeWrite(patch, { merge: true })
  }

  // Eine SRS-Karte bewerten → nächste Fälligkeit per SM-2 berechnen & speichern.
  const reviewCard = async (key, quality) => {
    const L = latest.current
    if (!L.canCompute || !L.uid || !db) return
    // lr = Tag der letzten Bewertung (optional; zählt gegen den Tagesumfang der
    // Wiederholung, lib/reviewPlan.js). Alte Clients ignorieren das Feld.
    const next = { ...sm2((L.progress.srs || {})[key], quality), lr: localDate() }
    await safeWrite({ srs: { [key]: next }, lastActive: localDate() }, { merge: true })
  }

  // Neu gelernte Items in den Wiederholungsplan aufnehmen: Fälligkeit in der
  // ZUKUNFT (gestaffelt ~8/Tag ab morgen), statt sie sofort als „fällig" zu
  // zählen. So zeigt „fällig" echte anstehende Reviews und wächst nicht einfach
  // mit jedem gelernten Zeichen. Idempotent: plant nur noch nicht geplante Keys.
  const scheduleNew = async (keys) => {
    const L = latest.current
    if (!L.canCompute || !L.uid || !db || !keys || !keys.length) return
    const updates = scheduleNewPatch(L.progress.srs || {}, keys)
    if (!Object.keys(updates).length) return
    await safeWrite({ srs: updates }, { merge: true })
  }

  // Sterne-Höchststand je Kapitel anheben (monoton: nur Anstiege werden gespeichert,
  // damit einmal erreichte Sterne nie wieder verloren gehen). `updates` = { c1: 3, … }.
  const bumpChapterStars = async (updates) => {
    const L = latest.current
    if (!L.canCompute || !L.uid || !db || !updates) return
    const cur = L.progress.chapterStars || {}
    const patch = {}
    for (const [id, n] of Object.entries(updates)) {
      if ((n || 0) > (cur[id] || 0)) patch[id] = n
    }
    if (!Object.keys(patch).length) return
    await safeWrite({ chapterStars: patch }, { merge: true })
  }

  // Merkhilfe/Notiz zu einer SRS-Karte speichern (leerer Text löscht sie). Wird
  // beim nächsten Aufdecken wieder angezeigt. Deep-Merge lässt ease/interval/due
  // unberührt; reviewCard wiederum lässt die Notiz unberührt.
  const saveNote = async (key, note) => {
    const L = latest.current
    if (!L.uid || !db || !key) return
    await safeWrite({ srs: { [key]: { note: (note || '').trim() } } }, { merge: true })
  }

  // ─ Wiedereinstieg (lib/comeback.js) ─
  // Rückkehr erkannt: Tag merken, damit Stufe, Ablauf und Wiedereinstiegswoche über
  // mehrere Tage stabil bleiben. Idempotent (schreibt nur, wenn sich etwas ändert).
  const startComeback = async () => {
    const L = latest.current
    if (!L.canCompute || !L.uid || !db) return
    const today = localDate()
    if (L.progress.comebackAt === today) return
    await safeWrite({ comebackAt: today }, { merge: true })
  }

  // Willkommens-Ablauf abgeschlossen: comebackDone und der geglättete Rückstand
  // (`backlog` = fällige Schlüssel in Prioritäts-Reihenfolge) in EINEM Schreibvorgang.
  const finishComeback = async (backlog = []) => {
    const L = latest.current
    if (!L.canCompute || !L.uid || !db) return
    const today = localDate()
    const srs = spreadBacklogPatch(L.progress.srs || {}, backlog, today)
    await safeWrite({ comebackDone: today, lastActive: today, ...(Object.keys(srs).length ? { srs } : {}) }, { merge: true })
  }

  // Ergebnis des Kurz-Tests: Etappen-Status setzen und die überfälligen Karten sicher
  // sitzender Etappen (`strongKeys`) staffeln – ein Schreibvorgang.
  const saveQuickTest = async (statusPatch = {}, strongKeys = []) => {
    const L = latest.current
    if (!L.canCompute || !L.uid || !db) return
    const srs = staggerPatch(L.progress.srs || {}, strongKeys)
    const patch = {}
    // etappeStatus wird per Deep-Merge geschrieben, Welten früherer Tests bleiben also in
    // der Map. etappeStatusKeys (Array → wird beim Merge ersetzt) sagt, welche diesmal galten.
    if (Object.keys(statusPatch).length) {
      patch.etappeStatus = statusPatch
      patch.etappeStatusAt = localDate()
      patch.etappeStatusKeys = Object.keys(statusPatch)
    }
    if (Object.keys(srs).length) patch.srs = srs
    if (!Object.keys(patch).length) return
    await safeWrite(patch, { merge: true })
  }

  // Erledigten (oder übersprungenen) Schritt des Willkommens-Ablaufs merken, damit er
  // auch nach einem App-Neustart erledigt bleibt. `at` = comebackAt der laufenden
  // Rückkehr; ein Memo einer früheren Rückkehr wird ersetzt (steps ist ein Array und
  // wird beim Merge komplett überschrieben).
  const markComebackStep = async (at, step) => {
    const L = latest.current
    if (!L.canCompute || !L.uid || !db || !at || !step) return
    const memo = L.progress.comebackMemo
    const prev = memo && memo.at === at && Array.isArray(memo.steps) ? memo.steps : []
    if (prev.includes(step)) return
    await safeWrite({ comebackMemo: { at, steps: [...prev, step] } }, { merge: true })
  }

  // Ergebnis eines Etappen-Checks (Japanisch, lib/stageCheck.js): best und passed steigen nur
  // (lib/checkScore.js: checkPatch), XP gibt es einmalig beim ersten Bestehen. Der
  // Wiederholungsplan (srs) bleibt unberührt.
  const saveCheck = async (stageId, { correct = 0, total = 0 } = {}) => {
    const L = latest.current
    if (!L.canCompute || !L.uid || !db || !stageId || !total) return
    const today = localDate()
    const { entry, firstPass } = checkPatch((L.progress.checks || {})[stageId], { correct, total }, today)
    await safeWrite(
      { ...(entry ? { checks: { [stageId]: entry } } : {}), lastActive: today, ...(firstPass ? { xpByDate: { [today]: increment(XP_PER_CHECK) } } : {}) },
      { merge: true },
    )
  }

  // Eine Einstellung EINMALIG aus dem Lernstand ableiten (compute(progress) → Wert), wenn sie
  // noch fehlt. Gerechnet wird mit dem Stand vom SERVER, nicht mit dem lokalen Cache: Ein
  // Gerät mit altem Cache schriebe sonst einen veralteten Wert fest. Offline passiert nichts
  // (nächster Versuch beim nächsten Aufruf); geschrieben wird höchstens einmal je Sitzung,
  // damit auch ein verweigerter Schreibvorgang keine Schleife auslöst.
  const initRef = useRef(new Set())
  const initSetting = async (name, compute) => {
    const L = latest.current
    if (!L.canCompute || !L.uid || !db || (L.progress.settings || {})[name] !== undefined) return
    const id = `${L.uid}|${L.lang}|${name}`
    if (initRef.current.has(id)) return
    initRef.current.add(id)
    try {
      const snap = await getDocFromServer(ref())
      const data = { ...DEFAULT_PROGRESS, ...(snap.exists() ? snap.data() : {}) }
      if ((data.settings || {})[name] !== undefined) return
      if (latest.current.uid !== L.uid || latest.current.lang !== L.lang) { initRef.current.delete(id); return }
      await safeWrite({ settings: { [name]: compute(data) } }, { merge: true })
    } catch (err) {
      initRef.current.delete(id) // offline: später noch einmal
    }
  }

  // Einstellungen (teil-)speichern. Merge lässt unveränderte Werte unberührt.
  const saveSettings = async (patch) => {
    const L = latest.current
    if (!L.uid || !db || !patch) return
    await safeWrite({ settings: patch }, { merge: true })
  }

  // Kompletter Reset auf 0 (überschreibt das Dokument). Einstellungen bleiben erhalten:
  // volles Überschreiben (löscht srs/xpByDate sicher), aber settings werden mitgenommen.
  const reset = async () => {
    const L = latest.current
    if (!L.canCompute || !L.uid || !db) return
    await safeWrite(emptyProgress(L.progress.settings || {}))
  }

  return { progress, loading, saveError, awardXp, completeLesson, completeWordBlock, completeGrammar, completeChapter, completeDialog, completeTalk, addPhrase, reviewCard, scheduleNew, saveNote, saveSettings, bumpChapterStars, startComeback, finishComeback, saveQuickTest, markComebackStep, saveCheck, initSetting, reset }
}
