import { describe, it, expect } from 'vitest'
import { DIALOGS } from '../data/dialogs.js'
import { phrasesFromTurns, dialogPhrases, dialogShakyWords, sceneMastered, listenQuestion } from './dialog.js'

const d2 = DIALOGS.find(d => d.id === 'd2')

describe('Antwortsätze der Szenen', () => {
  it('hat zu jedem Zug eine deutsche Übersetzung', () => {
    // Ohne sie kann das Aufwärmen nicht abfragen („Wie sagst du das?").
    for (const scene of DIALOGS.filter(d => d.turns)) {
      for (const t of scene.turns) {
        expect(typeof t.answerDe, `${scene.id}: ${t.answer}`).toBe('string')
        expect(t.answerDe.length, `${scene.id}: ${t.answer}`).toBeGreaterThan(0)
      }
    }
  })
})

describe('phrasesFromTurns', () => {
  it('liefert die Sätze einer Szene mit Übersetzung', () => {
    const p = dialogPhrases(d2)
    expect(p[0]).toEqual({ jp: 'ホテルまで おねがいします。', de: 'Zum Hotel, bitte.' })
    expect(p.length).toBe(3)
  })

  it('wirft Doppelte raus (dieselbe Antwort in zwei Zügen)', () => {
    const p = phrasesFromTurns([
      { answer: 'はい。', answerDe: 'Ja.' },
      { answer: 'はい。', answerDe: 'Ja.' },
      { answer: 'いいえ。', answerDe: 'Nein.' },
    ])
    expect(p.map(x => x.jp)).toEqual(['はい。', 'いいえ。'])
  })

  it('folgt den WIRKLICH gespielten Zügen (Wiederholungs-Szenen mischen)', () => {
    // Ein Wiederholungs-Knoten würfelt seine Züge aus mehreren Szenen zusammen –
    // aufgewärmt werden muss genau diese Auswahl.
    const gespielt = [DIALOGS.find(d => d.id === 'd1').turns[1], d2.turns[0]]
    expect(phrasesFromTurns(gespielt).map(x => x.jp))
      .toEqual(['クラウスです。', 'ホテルまで おねがいします。'])
  })

  it('verträgt fehlende Züge', () => {
    expect(phrasesFromTurns(undefined)).toEqual([])
    expect(phrasesFromTurns([{ npc: 'あ' }])).toEqual([])
  })
})

describe('dialogShakyWords', () => {
  it('meldet nur Wörter, die wirklich als Karte geführt werden', () => {
    // Ohne SRS-Eintrag gibt es keinen belastbaren Kenntnisstand – dann lieber
    // gar keine Warnung als eine falsche.
    expect(dialogShakyWords(d2, { srs: {} })).toEqual([])
    expect(dialogShakyWords(d2, {})).toEqual([])
  })

  it('meldet frische Karten, aber keine gefestigten', () => {
    const wort = 'ホテル'
    expect(dialogShakyWords(d2, { srs: { [wort]: { interval: 0 } } })).toContain(wort)
    expect(dialogShakyWords(d2, { srs: { [wort]: { interval: 30 } } })).not.toContain(wort)
  })
})

// Deterministischer Zufall: liefert die Werte der Reihe nach (dann wieder von vorn).
const seq = (...vals) => { let i = 0; return () => vals[i++ % vals.length] }

describe('sceneMastered (Szene gilt ab 2/3 als gemeistert)', () => {
  it('ab zwei Dritteln richtig', () => {
    expect(sceneMastered(2, 3)).toBe(true)
    expect(sceneMastered(3, 3)).toBe(true)
    expect(sceneMastered(1, 3)).toBe(false)
    expect(sceneMastered(0, 3)).toBe(false)
  })
  it('auch bei Zugzahlen, die nicht durch 3 teilbar sind', () => {
    expect(sceneMastered(3, 4)).toBe(true)   // 75 %
    expect(sceneMastered(2, 4)).toBe(false)  // 50 %
    expect(sceneMastered(4, 5)).toBe(true)   // 80 %
    expect(sceneMastered(3, 5)).toBe(false)  // 60 %
    expect(sceneMastered(4, 6)).toBe(true)   // genau 2/3
  })
  it('ohne Züge gilt die Szene als gemeistert (nichts bleibt hängen)', () => {
    expect(sceneMastered(0, 0)).toBe(true)
  })
})

describe('listenQuestion (Hörstufe: eine Verständnisfrage)', () => {
  const d1 = DIALOGS.find(d => d.id === 'd1')
  const d4 = DIALOGS.find(d => d.id === 'd4')
  it('fragt nach der Bedeutung einer Antwort und hat 4 verschiedene Optionen', () => {
    const q = listenQuestion(d4, seq(0.5, 0.1, 0.9, 0.3))
    const t = d4.turns[q.turnIndex]
    expect(q.answer).toBe(t.answerDe)
    expect(q.jp).toBe(t.answer)
    expect(q.npcDe).toBe(t.de)
    // Die deutsche NPC-Zeile verrät die Antwort ohne Zuhören → nicht im Prompt.
    expect(q.prompt).not.toContain(t.de)
    expect(q.options).toHaveLength(4)
    expect(new Set(q.options).size).toBe(4)
    expect(q.options).toContain(q.answer)
  })
  it('Ablenker zuerst aus derselben Szene', () => {
    // d4 hat 4 Züge mit 4 verschiedenen Bedeutungen → alle Optionen aus d4.
    const q = listenQuestion(d4, seq(0))
    expect([...q.options].sort()).toEqual(d4.turns.map(t => t.answerDe).sort())
    expect(q.turnIndex).toBe(0)
  })
  it('zu wenige Züge: aus anderen Szenen aufgefüllt, ohne Duplikate', () => {
    // d1 hat nur 3 Züge → ein Ablenker kommt aus einer anderen Szene.
    const q = listenQuestion(d1, seq(0.99, 0.2, 0.7))
    expect(q.turnIndex).toBe(2)
    expect(q.options).toHaveLength(4)
    expect(new Set(q.options).size).toBe(4)
    const own = d1.turns.map(t => t.answerDe)
    for (const de of own) expect(q.options).toContain(de)
    expect(q.options.filter(o => !own.includes(o))).toHaveLength(1)
  })
  it('ist mit festem Zufall deterministisch', () => {
    const a = listenQuestion(d4, seq(0.42, 0.13, 0.77))
    const b = listenQuestion(d4, seq(0.42, 0.13, 0.77))
    expect(a).toEqual(b)
  })
  it('jede Szene (auch Wiederholungs-Szenen) ergibt eine gültige Frage', () => {
    for (const d of DIALOGS.filter(x => x.id)) {
      for (const r of [0, 0.5, 0.99]) {
        const q = listenQuestion(d, seq(r, 0.3, 0.6))
        expect(q, d.id).not.toBeNull()
        expect(new Set(q.options).size, d.id).toBe(4)
        expect(q.options, d.id).toContain(q.answer)
      }
    }
  })
  it('gespielte Züge (z. B. gewürfelte Wiederholung) werden direkt genommen', () => {
    const turns = [d1.turns[1], d4.turns[2]]
    const q = listenQuestion({ id: 'dr1', review: true, turns }, seq(0.99, 0.5))
    expect(q.answer).toBe(d4.turns[2].answerDe)
    expect(q.turnIndex).toBe(1)
  })
  it('keine Fast-Synonyme als Ablenker (sonst zwei richtige Antworten)', () => {
    const syn = [
      ['Was kostet das?', 'Was kostet das hier?'],
      ['Vielen Dank.', 'Danke.'],
      ['Vielen Dank.', 'Vielen Dank, das hilft mir sehr.'],
      ['Ja, bitte sehr.', 'Ja, bitte.'],
    ]
    const steps = Array.from({ length: 20 }, (_, i) => i / 20)
    for (const d of DIALOGS.filter(x => x.turns)) {
      for (const a of steps) for (const b of steps) {
        const q = listenQuestion(d, seq(a, b, (a + b) % 1, 0.5))
        for (const [x, y] of syn) {
          expect(q.options.includes(x) && q.options.includes(y), `${d.id}: ${x} / ${y}`).toBe(false)
        }
      }
    }
  })
  it('d2 „Was kostet das?“: „Was kostet das hier?“ (d8) wird nie gezogen', () => {
    const d2s = DIALOGS.find(d => d.id === 'd2')
    for (const r of Array.from({ length: 50 }, (_, i) => i / 50)) {
      const q = listenQuestion(d2s, seq(0.99, r, 1 - r))
      expect(q.answer).toBe('Was kostet das?')
      expect(q.options).not.toContain('Was kostet das hier?')
      expect(q.options).toHaveLength(4)
    }
  })
  it('ohne Antwortzüge: null', () => {
    expect(listenQuestion({ id: 'x', turns: [] })).toBeNull()
    expect(listenQuestion(null)).toBeNull()
  })
})
