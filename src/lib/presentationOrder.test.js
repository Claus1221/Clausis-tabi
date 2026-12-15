import { describe, it, expect } from 'vitest'
import { presentationOrder, cardBlock } from './reviewPlan.js'
import { WORD_BLOCKS } from '../data/words.js'

// Fester Zufall für reproduzierbare Tests.
function seeded(seed) {
  let s = seed
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 }
}

const block = id => WORD_BLOCKS.find(b => b.id === id).words.map(w => w.kanji)
const numbers = block('wb5')   // 一 二 三 四 五
const nature = block('wb1')
const animals = block('wb2')

describe('cardBlock', () => {
  it('ordnet Wörter ihrem Wortblock zu, Grammatik einer gemeinsamen Gruppe', () => {
    expect(cardBlock('一')).toBe('word:wb5')
    expect(cardBlock('五')).toBe('word:wb5')
    expect(cardBlock('山')).toBe('word:wb1')
    expect(cardBlock('g:g1')).toBe('grammar')
    expect(cardBlock('ganz-unbekannt')).toBe('key:ganz-unbekannt')
  })
})

describe('presentationOrder', () => {
  it('ändert nie die Menge der Karten', () => {
    const deck = [...numbers, ...nature, ...animals]
    const out = presentationOrder(deck, { rng: seeded(7) })
    expect([...out].sort()).toEqual([...deck].sort())
  })

  it('fragt die Zahlen nicht in Lern-Reihenfolge ab', () => {
    // Über viele Läufe darf die Folge 一 二 三 四 五 als Teilfolge nicht systematisch auftauchen.
    let inOrder = 0
    for (let seed = 1; seed <= 50; seed++) {
      const out = presentationOrder([...numbers, ...nature, ...animals], { rng: seeded(seed) })
      const pos = numbers.map(k => out.indexOf(k))
      if (pos.every((p, i) => i === 0 || p > pos[i - 1])) inOrder++
    }
    // Zufällig wäre eine bestimmte Reihenfolge von 5 Karten 1/120 – erlaubt ist höchstens 1 Treffer.
    expect(inOrder).toBeLessThanOrEqual(1)
  })

  it('legt keine zwei Karten desselben Blocks direkt hintereinander, wenn es anders geht', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const out = presentationOrder([...numbers, ...nature, ...animals], { rng: seeded(seed) })
      for (let i = 1; i < out.length; i++) expect(cardBlock(out[i])).not.toBe(cardBlock(out[i - 1]))
    }
  })

  it('kommt mit nur einem Block zurecht (dann geht es nicht anders)', () => {
    const out = presentationOrder(numbers, { rng: seeded(3) })
    expect([...out].sort()).toEqual([...numbers].sort())
  })

  it('leeres Deck bleibt leer', () => {
    expect(presentationOrder([])).toEqual([])
  })
})
