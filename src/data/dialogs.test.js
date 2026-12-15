import { describe, it, expect } from 'vitest'
import { DIALOGS, DIALOG_LEX, DIALOG_FURI } from './dialogs.js'
import { TALKS, TALK_BY_SCENE } from './talks.js'
import { SENTENCES } from './sentences.js'
import { PATH } from './path.js'
import { WORD_BLOCKS } from './words.js'
import { KANJI_ORIGIN } from './kanjiOrigin.js'
import { lexTokens, lineFuri, tokenGrammarId, dialogRequirements } from '../lib/dialog.js'
import { furiReading, furiText, parseFuri } from '../lib/furi.js'
import { sentenceFuri } from '../lib/sentences.js'
import { normalizeJa, similarity } from '../lib/listen.js'

// Stufe 12: Szenen mit Yuki (d10–d12) und Kanji mit Furigana in allen Szenen.
const SCENES = DIALOGS.filter(d => d.turns)
const linesOf = d => d.turns.flatMap(t => [t.npc, ...t.options])
const KANJI = /[一-龯々]/

describe('Szenen', () => {
  it('jede Szene: Antwort steht unter den Optionen, keine Option doppelt', () => {
    for (const d of SCENES) for (const t of d.turns) {
      expect(t.options, `${d.id}: ${t.npc}`).toContain(t.answer)
      expect(new Set(t.options).size, `${d.id}: ${t.npc}`).toBe(t.options.length)
      expect(t.answerDe, d.id).toBeTruthy()
    }
  })
  it('gespeicherte Texte bleiben in Kana – Kanji kommen erst bei der Anzeige dazu', () => {
    for (const d of SCENES) for (const l of linesOf(d)) expect(KANJI.test(l), `${d.id}: ${l}`).toBe(false)
  })
  it('jede Szene hat ihr freies Gespräch direkt danach im Pfad', () => {
    for (const d of SCENES) {
      expect(TALK_BY_SCENE[d.id], d.id).toBeTruthy()
      const i = PATH.findIndex(n => n.type === 'dialog' && n.id === d.id)
      expect(PATH[i + 1], d.id).toMatchObject({ type: 'talk', id: TALK_BY_SCENE[d.id].id, optional: true })
    }
    expect(TALKS.every(t => SCENES.some(d => d.id === t.sceneId))).toBe(true)
  })
  it('d10–d12: jedes Wort ist antippbar (nur Ausrufe ausgenommen)', () => {
    for (const d of SCENES.filter(x => ['d10', 'd11', 'd12'].includes(x.id))) for (const l of linesOf(d)) {
      const rest = lexTokens(l).filter(t => !t.de && !/[ 　。、！？]/.test(t.t)).map(t => t.t)
      expect(rest.filter(t => t !== 'あ'), l).toEqual([])
    }
  })
  it('d10–d12: die Grammatik der Antworten kommt vor der Szene', () => {
    const at = id => PATH.findIndex(n => n.id === id)
    for (const d of SCENES.filter(x => ['d10', 'd11', 'd12'].includes(x.id))) {
      const answers = d.turns.flatMap(t => lexTokens(t.answer)).map(tokenGrammarId).filter(Boolean)
      for (const g of answers) expect(at(g), `${d.id}: ${g}`).toBeLessThan(at(d.id))
      expect(dialogRequirements(d).grammar.length).toBeGreaterThan(0)
    }
  })
})

describe('Kanji mit Furigana', () => {
  it('jede Lesung in DIALOG_FURI ist genau das Lexikon-Wort', () => {
    for (const [word, furi] of Object.entries(DIALOG_FURI)) {
      expect(DIALOG_LEX[word], word).toBeTruthy()
      expect(furiReading(furi), word).toBe(word)
      expect(KANJI.test(furiText(furi)), word).toBe(true)
    }
  })
  it('die Lesung jeder Zeile ist unverändert der gesprochene Text', () => {
    for (const d of SCENES) for (const l of linesOf(d)) expect(furiReading(lineFuri(l)), l).toBe(l)
  })
  it('die Schrift verrät die Antwort nicht: dasselbe Wort steht in jeder Option gleich da', () => {
    expect(lineFuri('えきは どこですか？')).toBe('駅(えき)は どこですか？')
    for (const d of SCENES) for (const t of d.turns) {
      const seen = {}
      for (const o of t.options) for (const tok of lexTokens(o)) {
        const f = lineFuri(tok.t)
        expect(seen[tok.t] ?? f, `${d.id}: ${tok.t}`).toBe(f)
        seen[tok.t] = f
      }
    }
  })
  it('Sätze: die Furigana-Fassung liest sich wie kana (bzw. jp)', () => {
    const flat = s => s.replace(/[\s　。、！？!?,]/g, '')
    for (const s of SENTENCES) {
      const f = sentenceFuri(s)
      if (!f) continue
      expect([flat(s.jp), flat(s.kana)], s.id).toContain(flat(furiReading(f)))
      expect(parseFuri(f).some(p => p.r), s.id).toBe(true)
    }
  })
  it('Spracherkennung: die Kanji-Schreibung gilt als dasselbe wie die Kana-Zeile', () => {
    for (const d of SCENES) for (const t of d.turns) {
      const heard = furiText(lineFuri(t.answer))
      expect(similarity(normalizeJa(heard), normalizeJa(t.answer)), t.answer).toBeGreaterThan(0.8)
    }
  })
})

describe('tokenGrammarId – Formen aus d10–d12', () => {
  const id = w => tokenGrammarId({ t: w, ...DIALOG_LEX[w] })
  it('Wunsch, Verlauf, Vergleich und Vergangenheit zeigen auf ihr Grammatikthema', () => {
    const found = new Set(SCENES.flatMap(d => linesOf(d)).flatMap(l => lexTokens(l)).map(tokenGrammarId).filter(Boolean))
    for (const g of ['g9', 'g12', 'g16', 'g17', 'g22', 'g23', 'g24']) expect(found.has(g), g).toBe(true)
    expect(id('を')).toBe('g4')
  })
})

describe('Wortblöcke', () => {
  it('jedes Kanji eines Wortes hat seine Herkunft (Anzeige beim Einführen)', () => {
    for (const b of WORD_BLOCKS) for (const w of b.words) for (const k of w.kanji) {
      if (/[一-龯]/.test(k)) expect(KANJI_ORIGIN[k], `${b.id} ${w.kanji}: ${k}`).toBeTruthy()
    }
  })
})
