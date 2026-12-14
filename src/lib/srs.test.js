import { describe, it, expect } from 'vitest'
import { shuffled, feedbackColor, pickDistractors, buildRounds } from './srs.js'
import { KANA_DATA } from '../data/kana.js'
import { C } from '../theme.js'

describe('shuffled', () => {
  it('enthält genau dieselben Elemente, nur neu sortiert', () => {
    const input = [1, 2, 3, 4, 5]
    const out = shuffled(input)
    expect(out).toHaveLength(input.length)
    expect([...out].sort()).toEqual([...input].sort())
  })

  it('verändert das Original-Array nicht (neue Kopie)', () => {
    const input = [1, 2, 3]
    const copy = [...input]
    shuffled(input)
    expect(input).toEqual(copy)
  })
})

describe('feedbackColor', () => {
  it('richtig → matcha-Rand, getöntes Grün im Hintergrund', () => {
    const fb = feedbackColor('correct')
    expect(fb.border).toBe(C.matcha)
    expect(fb.bg).toBe(`${C.matcha}20`)
  })

  it('falsch → shu-Rand, getöntes Rot im Hintergrund', () => {
    const fb = feedbackColor('wrong')
    expect(fb.border).toBe(C.shu)
    expect(fb.bg).toBe(`${C.shu}20`)
  })

  it('neutral → gedeckter Standard-Rand, weißer Hintergrund', () => {
    const fb = feedbackColor('neutral')
    expect(fb.border).toBe(C.washiDark)
    expect(fb.bg).toBe('#fff')
  })
})

describe('pickDistractors', () => {
  it('bietet nie ein gleich klingendes Zeichen an (は/ハ)', () => {
    const pool = ['は', 'ハ', 'か', 'カ', 'さ', 'た', 'な']
    for (let i = 0; i < 200; i++) {
      const d = pickDistractors('は', pool, 5)
      expect(d).not.toContain('は')
      expect(d).not.toContain('ハ')
      const sounds = d.map(k => KANA_DATA[k].romaji)
      expect(new Set(sounds).size).toBe(sounds.length)
    }
  })
  it('buildRounds: keine zwei Optionen mit gleicher Lesung', () => {
    const pool = ['は', 'ハ', 'か', 'カ', 'さ', 'サ', 'た', 'タ']
    for (const r of buildRounds(pool, 6)) {
      const sounds = r.options.map(k => KANA_DATA[k].romaji)
      expect(new Set(sounds).size).toBe(sounds.length)
      expect(r.options).toContain(r.char)
    }
  })
})
