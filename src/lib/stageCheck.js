import { PATH } from '../data/path.js'
import { STAGE_BY_ID } from '../data/stages.js'
import { KANA_LESSON_BY_ID } from '../data/kana.js'
import { WORD_BLOCKS } from '../data/words.js'
import { localDate } from '../useProgress.js'
import { etappeProgress, furthestDoneIndex, nextOpenIndex, marksFrontier, isNodeDone, isRequiredStation, checkNodeId } from './path.js'
import { worldsOf, etappeKey, freshEtappeStatus } from './comeback.js'
import { sentencesForStation, sentenceKey, sentenceFormat, sentenceTiles, trivialBuild, normJp } from './sentences.js'
import { shuffle, wordDistractors } from './kanaQuiz.js'

// ─── Etappen-Check und Etappen-Stempel (Stufe 11) ────────────────────────────
// Reine Funktionen (kein React). Der Check steht als letzter, optionaler Knoten in jeder
// Etappe (data/path.js: { type: 'check', id: 'check-eX', optional: true }), seine Zustände
// liefert lib/path.js: stationStates. Wertung und Speicher-Eintrag: lib/checkScore.js,
// gespeichert wird über useProgress: saveCheck (progress.checks). Anzeige:
// components/reise/StageCheck.jsx.
export { stageCheckPassed, checkNeeded, CHECK_PASS_PERCENT } from './checkScore.js'

// ── Stempel ──────────────────────────────────────────────────────────────────
// Etappen, deren Pflicht-Stationen alle erledigt sind (erlassene zählen nicht, wie überall:
// lib/path.js: etappeProgress) → ['e1', …]. TabiApp speichert das beim ersten Start mit
// Etappen-Checks einmalig als settings.stampedAtLaunch: Diese Etappen behalten ihren Stempel.
const isComplete = e => e.total > 0 && e.done >= e.total
export function completeStages(progress, path = PATH) {
  return etappeProgress(path, progress || {}).filter(isComplete).map(etappeKey)
}

// Stempel-Zustand je Etappe, { [Schlüssel]: … } (Schlüssel = Etappen-ID, comeback: etappeKey):
//   'none'     noch Pflicht-Stationen offen
//   'ready'    alle Pflicht-Stationen da, der Check wartet („Stempel abholen“)
//   'stamped'  Check bestanden – oder die Etappe war schon vor Einführung der Checks fertig
//              (settings.stampedAtLaunch); dann ist der Check freiwillig
//   'faded'    gestempelt, aber der Kurz-Test der laufenden Rückkehr sagt „auffrischen“
//              (comeback: freshEtappeStatus) – bis der Check ab diesem Tag wieder bestanden ist
// Fehlt stampedAtLaunch noch (allererster Start, offline), gelten fertige Etappen als
// gestempelt: Sie sind ja genau die von vor der Einführung. So flackert kein Stempel weg.
// Ein Stempel bleibt, auch wenn eine Etappe später eine neue Station bekommt.
export function stageStamps(progress, settings = progress?.settings, { path = PATH, today = localDate() } = {}) {
  const p = progress || {}
  const launch = settings?.stampedAtLaunch ?? p.settings?.stampedAtLaunch
  const fresh = freshEtappeStatus(p, today)
  const out = {}
  for (const e of etappeProgress(path, p)) {
    const key = etappeKey(e)
    const check = p.checks?.[key]
    const complete = isComplete(e)
    if (!(check?.passed || (Array.isArray(launch) ? launch.includes(key) : complete))) {
      out[key] = complete ? 'ready' : 'none'
      continue
    }
    const refreshed = check?.passed && check.at && p.etappeStatusAt && check.at >= String(p.etappeStatusAt).slice(0, 10)
    out[key] = fresh[key] === 'auffrischen' && !refreshed ? 'faded' : 'stamped'
  }
  return out
}
export function stageStamp(stageId, progress, settings, opts) {
  return stageStamps(progress, settings, opts)[stageId] || 'none'
}
export const isStamped = stamp => stamp === 'stamped' || stamp === 'faded'
// Stempel von vor den Etappen-Checks: gestempelt, ohne dass der Check je bestanden wurde. Die
// Oberfläche erklärt ihn (EARLY_STAMP_NOTE) – sonst wirkt er wie ein Fehler oder vorläufig.
export const isEarlyStamp = (stageId, stamp, progress) => isStamped(stamp) && !progress?.checks?.[stageId]?.passed
export const EARLY_STAMP_NOTE = 'Diese Etappe hattest du schon vor den Etappen-Checks geschafft – der Stempel gehört dir.'

// Die EINE Etappe, deren Stempel der Heute-Kopf anbietet (lib/today.js): die direkt vor der
// nächsten Station (nextOpenIndex; ohne nächste Station die letzte), wenn ihr Check
// bereitsteht. Etappen, die schon vor den Checks fertig waren, werden dabei übersprungen (der
// Fuji aus der alten Ordnung liegt zwischen e6 und e8). Sobald in der neuen Etappe etwas
// erledigt ist, hört der Kopf auf zu erinnern – ältere offene Checks zeigt nur die Karte.
// Szenen zählen dabei nicht (laufen auch im Üben-Tab). Ebenso wenig anchor: false bei
// jemandem mit einem Vorlauf aus der alten Ordnung – erkennbar an solchen Stationen, die HINTER
// der nächsten schon erledigt sind: Was in der neuen Etappe schon da ist, stammt von damals.
// (Endete der Vorlauf genau davor, ist er nicht erkennbar – dann bleibt nur die Karte.)
// → { stageId, title, node } oder null
export function stampOffer(progress, settings, { path = PATH, today = localDate() } = {}) {
  const p = progress || {}
  const launch = settings?.stampedAtLaunch ?? p.settings?.stampedAtLaunch ?? []
  const worlds = worldsOf(path)
  const next = nextOpenIndex(path, p)
  let k = worlds.length - 1
  if (next < path.length && next > furthestDoneIndex(path, p)) {
    const at = worlds.findIndex(w => w.nodes.includes(path[next]))
    const early = path.some((n, i) => i > next && n.anchor === false && isNodeDone(n, p))
    const begun = n => isNodeDone(n, p) && (marksFrontier(n) || (!early && isRequiredStation(n) && n.type !== 'dialog'))
    if (worlds[at]?.nodes.some(begun)) return null
    k = at - 1
    while (k >= 0 && launch.includes(worlds[k].key)) k--
  }
  const world = worlds[k]
  const node = world?.nodes.find(n => n.type === 'check')
  if (!node || stageStamp(world.key, progress, settings, { path, today }) !== 'ready') return null
  return { stageId: world.key, title: STAGE_BY_ID[world.key]?.title || world.sub || world.world, node }
}

// Check-Knoten einer Etappe im Pfad (oder null).
export const checkNodeOf = (stageId, path = PATH) => path.find(n => n.type === 'check' && n.id === checkNodeId(stageId)) || null

// ── Aufgaben ─────────────────────────────────────────────────────────────────
export const CHECK_MAX = 10
export const CHECK_MIN = 8
export const CHECK_HEAR = 3

// Wörter einer Station mit eigener Aufnahme (Feld kana wird gesprochen): Wörter der
// Kana-Lektion bzw. des Wortblocks.
function stationWords(node) {
  if (node.type === 'kana') return KANA_LESSON_BY_ID[node.id]?.words || []
  if (node.type === 'word') return (WORD_BLOCKS.find(b => b.id === node.id)?.words || []).map(w => ({ kana: w.kana, de: w.de }))
  return []
}
const uniqueBy = (list, keyOf) => {
  const seen = new Set()
  return list.filter(x => { const k = keyOf(x); return !seen.has(k) && seen.add(k) })
}

// Ablenker für Sätze, deren Bauen sonst nichts abfragt (lib/sentences.js: trivialBuild): die
// Anfangswörter anderer Sätze DERSELBEN Etappe („たすけて|ください“ + けいさつ, 飲んで). Ohne
// Füll- und Zeigewörter – die könnten den Satz ergänzen, statt ihn falsch zu machen.
const FILLERS = new Set(['はい', 'いいえ', 'すみません', 'じゃあ', 'ちょっと', 'これ', 'ここ', 'そう'])
export function stageDistractors(s, pool, { rng = Math.random, max = 2 } = {}) {
  const own = new Set(sentenceTiles(s))
  const words = pool.map(o => sentenceTiles(o)[0]).filter(t => t && !own.has(t) && !FILLERS.has(t) && !/(です|ます)$/.test(t))
  return shuffle([...new Set(words)], rng).slice(0, max)
}

// 8–10 Aufgaben aus der Etappe: ihre Satzkarten (data/sentences.js, Station in der Etappe),
// Formate reihum Hören/Bauen/Sprechen (lib/sentences.js: sentenceFormat – ohne
// Spracherkennung wird Sprechen zu Bauen). Anders als in der Wiederholung bleibt auch
// triviales Bauen beim Bauen, mit Ablenkern aus der Etappe (`extra`): Sonst bestünde der
// Check ohne Spracherkennung in e2 und e10 fast nur aus Hören. Der Satz zum
// Kann-Satz der Etappe ist immer dabei. Hat die Etappe weniger als CHECK_MIN Sätze (e1),
// füllen Wort-Hörfragen auf (Wort hören → Bedeutung wählen, Ablenker wie im Lektionsquiz).
// progress (optional): Sätze und Wörter ERLEDIGTER Stationen zuerst – wer eine Etappe mit
// erlassenen Lücken abgeschlossen hat, wird nicht nach nie Gesehenem gefragt, solange
// genug anderes da ist.
// → [{ kind: 'sentence', id: 's:…', key, format, extra } | { kind: 'word', id: 'w:…', word, options }]
export function stageCheckDeck(stageId, { rng = Math.random, speechSupported = false, progress = null, path = PATH } = {}) {
  const nodes = worldsOf(path).find(w => w.key === stageId)?.nodes || []
  const seenNode = n => !progress || isNodeDone(n, progress)
  const groups = [nodes.filter(seenNode), nodes.filter(n => !seenNode(n))]
  const core = STAGE_BY_ID[stageId]?.canDoSentence
  // Alltagssätze ohne Szene oder Kapitel (source 'everyday') lernt man erst auf ihrer Karte, und
  // die kommt gestaffelt ab morgen. Solange sie nicht geübt sind, kommen sie nur dran, wenn sonst
  // nichts da ist – der Check fragt, was in der Etappe vorkam.
  const unseen = s => !!progress && s.source.type === 'everyday' && !(progress.srs?.[sentenceKey(s.id)]?.reps > 0)
  const sentences = groups.map(g => shuffle(g.flatMap(n => sentencesForStation(n.id)), rng)
    .sort((a, b) => (b.id === core) - (a.id === core) || unseen(a) - unseen(b)))
  const words = groups.map(g => uniqueBy(shuffle(g.flatMap(stationWords), rng), w => w.kana))
  const allWords = uniqueBy(words.flat(), w => w.kana)

  // Höchstens CHECK_HEAR Sätze des Gegenübers (hearOnly) – sonst würde in e6 (Preise, Kasse)
  // aus dem Check eine reine Hörübung.
  let hear = 0
  const picked = uniqueBy(sentences[0], s => normJp(s.jp)).filter(s => !s.hearOnly || hear++ < CHECK_HEAR).slice(0, CHECK_MAX).map(s => ({ s }))
  const addWords = list => {
    for (const w of list) {
      if (picked.length >= CHECK_MIN) return
      if (picked.some(x => x.w?.kana === w.kana)) continue
      const wrong = wordDistractors(w, shuffle(allWords, rng), 'de')
      if (wrong.length >= 2) picked.push({ w, options: shuffle([w, ...wrong], rng) })
    }
  }
  addWords(words[0])
  for (const s of sentences[1]) {
    if (picked.length >= CHECK_MIN) break
    if (s.hearOnly && hear >= CHECK_HEAR) continue
    if (picked.some(x => x.s && normJp(x.s.jp) === normJp(s.jp))) continue
    picked.push({ s })
    if (s.hearOnly) hear++
  }
  addWords(words[1])

  const pool = sentences.flat()
  // hearOnly ist immer Hören und verbraucht je eine Hör-Runde der übrigen Sätze: So bleibt
  // Hören auch ohne Spracherkennung höchstens die Hälfte.
  let turn = 0, spent = picked.filter(x => x.s?.hearOnly).length
  const formatOf = s => {
    if (s.hearOnly) return 'listen'
    let f = sentenceFormat({ reps: turn++ }, { speechSupported })
    if (f === 'listen' && spent > 0) { spent--; f = sentenceFormat({ reps: turn++ }, { speechSupported }) }
    return f
  }
  return shuffle(picked, rng).map(({ s, w, options }) => (s
    ? { kind: 'sentence', id: sentenceKey(s.id), key: sentenceKey(s.id), format: formatOf(s), extra: trivialBuild(s) ? stageDistractors(s, pool, { rng }) : [] }
    : { kind: 'word', id: `w:${w.kana}`, word: w, options }))
}
