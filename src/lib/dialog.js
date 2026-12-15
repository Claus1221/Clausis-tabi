import { DIALOGS, DIALOG_LEX, DIALOG_FURI, LEX_MAXLEN } from '../data/dialogs.js'
import { WORD_BLOCKS } from '../data/words.js'
import { CHAPTERS } from '../data/chapters.js'
import { SRS_STAGE_BOUNDS } from '../useProgress.js'


// Zerlegt eine Dialog-Zeile in Tokens. Leerzeichen & Satzzeichen werden als
// untippbare Tokens (ohne .de) durchgereicht; alles andere per Längsten-Treffer
// am Lexikon. Unbekanntes fällt zeichenweise als untippbarer Text zurück.
export function lexTokens(line) {
  const out = []
  let i = 0
  while (i < line.length) {
    const ch = line[i]
    if (ch === ' ' || ch === '　' || '。、，！？!?,.「」『』・…'.includes(ch)) { out.push({ t: ch }); i++; continue }
    let hit = null
    for (let len = Math.min(LEX_MAXLEN, line.length - i); len >= 1; len--) {
      const sub = line.slice(i, i + len)
      if (DIALOG_LEX[sub]) { hit = { t: sub, ...DIALOG_LEX[sub] }; break }
    }
    if (hit) { out.push(hit); i += hit.t.length }
    else { out.push({ t: ch }); i++ }
  }
  return out
}

// Dieselbe Zeile mit Kanji und Lesung: „えきは どこですか？“ → „駅(えき)は どこですか？“
// (data/dialogs.js: DIALOG_FURI; gezeichnet von lib/furigana.jsx: renderFuri). Nur für die
// geschriebenen Szenen-Texte – in frei erzeugten Zeilen (KI-Gespräch) könnte die Zerlegung
// ein Wort falsch abtrennen und ein falsches Kanji zeigen.
export function lineFuri(line) {
  return lexTokens(line || '').map(t => DIALOG_FURI[t.t] || t.t).join('')
}

// ─── Was eine Szene verlangt, was die Reise lehrt ────────────────────────────
// Freigeschaltet wird eine Szene überall nach ihrem Pfadzustand (lib/path.js,
// lib/situations.js). Die Hilfen hier leiten ab, welche Wörter und welche Grammatik
// ihre Antworten verlangen (data/path.test.js: Grammatik liegt im Pfad VOR der Szene)
// und welche Vokabeln die Reise lehrt (Wortschatz-Grenze im freien Gespräch, lib/talk.js).

// Partikeln/Kopula werden über die Grammatik geprüft, nicht als „Vokabel".
export const ROLE_GRAMMATICAL = new Set(['は', 'が', 'を', 'に', 'で', 'の', 'か', 'へ', 'と', 'も', 'よ', 'ね', 'より', 'です', 'でした'])

// Welches Grammatik-Thema (g-ID) verlangt ein Antwort-Token? null = keins.
export function tokenGrammarId(tok) {
  const b = tok.b || ''
  if (tok.t === 'です') return 'g2'
  if (tok.t === 'は' && tok.r === 'wa') return 'g1'
  if (tok.t === 'が' && /Subjekt/.test(b)) return 'g3'
  if (tok.t === 'を') return 'g4'
  if ((tok.t === 'に' || tok.t === 'で') && /Partikel|Richtung|Ziel|Mittel/.test(b)) return 'g5'
  if (tok.t === 'か') return 'g8'
  if (tok.t === 'の' && /Partikel|Besitz|Verbindung/.test(b)) return 'g9'
  // Ab g12: Partikeln am Wort selbst, Verb- und Zahlformen an der Aufbau-Beschreibung des
  // Lexikons. Vor den allgemeinen Regeln g6/g7, die sonst alles Höfliche abfingen.
  if (tok.t === 'も' && /Partikel/.test(b)) return 'g12'
  if (tok.t === 'と' && /Partikel/.test(b)) return 'g13'
  if (tok.t === 'へ') return 'g14'
  if (/Uhrzeit/.test(b)) return 'g15'
  if (tok.t === 'でした' || (/Adjektiv/.test(b) && /Vergangenheit/.test(b))) return 'g16'
  if (tok.t === 'ね') return 'g17'
  if (/～ませんか/.test(b)) return 'g20'
  if (/Verlaufsform/.test(b)) return 'g21'
  if (tok.t === 'より') return 'g22'
  if (/Zählwort/.test(b)) return 'g23'
  if (/Verb (いる|ある)/.test(b)) return 'g24'
  if (/Wunschform/.test(b)) return 'g25'
  if (/～ましょうか/.test(b)) return 'g29'
  if (/Verb/.test(b) && /höflich/.test(b)) return 'g6' // ます-Form
  if (/Adjektiv/.test(b)) return 'g7'
  return null
}

// Alle bekannten Lexikon-Wörter in einer japanischen Zeile.
export function lexKeysIn(line) {
  if (typeof line !== 'string') return []
  return lexTokens(line).filter(t => DIALOG_LEX[t.t]).map(t => t.t)
}

// Vokabeln (Lexikon-Schlüssel), die die angegebenen Reise-Einheiten lehren.
export function reiseVocab(blockIds, chapterIds) {
  const set = new Set()
  const add = s => lexKeysIn(s).forEach(k => set.add(k))
  WORD_BLOCKS.filter(b => blockIds.includes(b.id)).forEach(b => b.words.forEach(w => {
    add(w.kana); if (w.ex) add(w.ex.kana)
  }))
  const FIELDS = ['jp', 'reading', 'say', 'sign', 'line', 'text']
  CHAPTERS.filter(c => chapterIds.includes(c.id)).forEach(c => c.steps.forEach(s => {
    FIELDS.forEach(f => add(s[f]))
    if (typeof s.answer === 'string') add(s.answer)
    if (Array.isArray(s.answer)) add(s.answer.join(''))
    if (Array.isArray(s.tiles)) add(s.tiles.join(''))
  }))
  return set
}


// Antwort-Sätze einer Szene (bei Wiederholungs-Knoten aus den Quellszenen).
export function dialogAnswers(node) {
  const turns = node.turns || (node.from || []).flatMap(id => DIALOGS.find(d => d.id === id)?.turns || [])
  return turns.map(t => t.answer).filter(Boolean)
}

// Vokabel- & Grammatik-Anforderungen einer Szene aus ihren Antworten ableiten.
// Keine Freischalt-Regel mehr (seit Stufe 4 gilt überall der Pfadzustand,
// lib/situations.js) – data/path.test.js sichert damit ab, dass die verlangte
// Grammatik im Pfad VOR der Szene liegt.
export function dialogRequirements(node) {
  const vocab = new Set(), grammar = new Set()
  dialogAnswers(node).forEach(ans => lexTokens(ans).forEach(tok => {
    const g = tokenGrammarId(tok); if (g) grammar.add(g)
    if (DIALOG_LEX[tok.t] && !ROLE_GRAMMATICAL.has(tok.t)) vocab.add(tok.t)
  }))
  return { vocab: [...vocab], grammar: [...grammar] }
}

// ─── Aufwärmen vor einer Szene ───────────────────────────────────────────────
// Die Sätze, die eine Szene von dir verlangt – ohne Doppelte, in Spielreihenfolge.
// Bis hierher gab es sie nirgends als Ganzes zu üben: Die Vokabeln kamen einzeln
// in einem Wortblock vor, der Satz selbst tauchte erst im Ernstfall auf.
export function phrasesFromTurns(turns) {
  const seen = new Set()
  const out = []
  for (const t of turns || []) {
    if (!t.answer || seen.has(t.answer)) continue
    seen.add(t.answer)
    out.push({ jp: t.answer, de: t.answerDe || '' })
  }
  return out
}

// Dasselbe für eine ganze Szene. Wiederholungs-Knoten würfeln ihre Züge beim
// Start aus mehreren Szenen zusammen – dort muss der Aufrufer die WIRKLICH
// gespielten Züge an phrasesFromTurns geben, sonst wärmt man Sätze auf, die
// gar nicht drankommen.
export function dialogPhrases(node) {
  return phrasesFromTurns(node.turns || (node.from || []).flatMap(id => DIALOGS.find(d => d.id === id)?.turns || []))
}

// Welche Kernwörter der Szene stehen im Wiederholungsplan noch ganz am Anfang?
// Bewusst NUR Wörter, die überhaupt als Karte geführt werden – für alles andere
// (feste Wendungen, Partikeln) gibt es keinen belastbaren Kenntnisstand, und ein
// falscher Alarm wäre schlimmer als gar keiner.
export function dialogShakyWords(node, progress) {
  const srs = progress?.srs || {}
  return dialogRequirements(node).vocab
    .filter(w => srs[w] && (srs[w].interval || 0) < SRS_STAGE_BOUNDS[0])
}

// ─── Szenen-Stufen: gemeistert ab 2/3, Hörstufe ──────────────────────────────
// Eine Szene gilt erst als gemeistert (completeDialog, damit auch talkGate), wenn
// mindestens zwei Drittel der Antwortzüge beim ERSTEN Versuch passten. Wer durch-
// klickt, bekommt „Fast!“ und eine zweite Runde mit voller Hilfe statt eines Hakens.
// total 0 (Szene ohne Antwortzüge) → gemeistert, damit nichts hängen bleibt.
export function sceneMastered(correct, total) {
  if (!total) return true
  return correct * 3 >= total * 2
}

// Fisher-Yates mit austauschbarem Zufall (deterministische Tests).
function shuffleWith(list, rng) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Züge einer Szene (Wiederholungs-Knoten: aus den Quellszenen).
const sceneTurns = scene => scene?.turns || (scene?.from || []).flatMap(id => DIALOGS.find(d => d.id === id)?.turns || [])

// Bedeutungen fast gleich? („Vielen Dank.“ ~ „Danke.“, „Was kostet das?“ ~ „Was
// kostet das hier?“, „Ja, bitte.“ ~ „Ja, bitte sehr.“) – sonst stünden zwei richtige
// Antworten zur Wahl und die zweite würde als falsch gewertet. Verglichen wird ohne
// Groß-/Kleinschreibung, Satzzeichen und Füllwörter (Ziffern zählen: 680 ≠ 3.600 Yen); enthält die eine die andere,
// gelten sie als gleich (lieber ein Ablenker zu wenig verworfen als zwei richtige).
const FILLER = new Set(['vielen', 'sehr', 'hier'])
const normDe = de => (de || '').toLowerCase().replace(/[^a-z0-9äöüß ]+/g, ' ')
  .split(/\s+/).filter(w => w && !FILLER.has(w)).join(' ')
export function sameMeaning(a, b) {
  const x = normDe(a), y = normDe(b)
  return x === y || (!!x && !!y && (x.includes(y) || y.includes(x)))
}

// Hörstufe: EINE Verständnisfrage zu einer abgespielten Szene, automatisch aus den
// vorhandenen Daten – ohne neue Inhalte. Ein Antwortzug wird gewählt und nur auf
// Japanisch vorgespielt; gefragt ist, was er auf Deutsch bedeutet (answerDe). Die
// deutsche NPC-Zeile steht bewusst NICHT im Prompt – sonst ergäbe sich die richtige
// Antwort aus der deutschen Logik, ganz ohne Zuhören. Ablenker sind die Bedeutungen
// der ANDEREN Züge derselben Szene (die hat man gerade gehört – man muss den Satz
// wiedererkennen), ohne Doppelte und ohne Fast-Synonyme; reicht das nicht, kommen
// Bedeutungen aus anderen Szenen dazu.
// → { prompt, jp, npc, npcDe, options (4, gemischt), answer, turnIndex } oder null
export function listenQuestion(scene, rng = Math.random) {
  const turns = sceneTurns(scene)
  const usable = turns.map((t, i) => ({ t, i })).filter(x => x.t.answer && x.t.answerDe)
  if (!usable.length) return null
  const pick = usable[Math.min(usable.length - 1, Math.floor(rng() * usable.length))]
  const answer = pick.t.answerDe
  const chosen = [answer]
  const take = list => {
    for (const t of list) {
      if (chosen.length >= 4) return
      if (!t?.answerDe || t.answer === pick.t.answer) continue
      if (chosen.some(de => sameMeaning(de, t.answerDe))) continue
      chosen.push(t.answerDe)
    }
  }
  take(shuffleWith(turns.filter((_, i) => i !== pick.i), rng))
  if (chosen.length < 4) {
    const own = new Set(turns)
    take(shuffleWith(DIALOGS.filter(d => d.turns).flatMap(d => d.turns).filter(t => !own.has(t)), rng))
  }
  return {
    prompt: 'Was bedeutet diese Antwort? Hör genau hin.',
    jp: pick.t.answer,
    npc: pick.t.npc,
    npcDe: pick.t.de,
    options: shuffleWith(chosen, rng),
    answer,
    turnIndex: pick.i,
  }
}
