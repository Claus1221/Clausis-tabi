import { describe, it, expect } from 'vitest'
import { parseFuri, furiText, furiReading } from './furi.js'
import { CHAPTERS } from '../data/chapters.js'

describe('parseFuri', () => {
  it('Kanji, Ziffern und Lateinisches mit Lesung; Text dazwischen bleibt', () => {
    expect(furiReading('山(やま)へ 行(い)きます。')).toBe('やまへ いきます。')
    expect(furiText('山(やま)へ 行(い)きます。')).toBe('山へ 行きます。')
    expect(furiReading('1,280円(せんにひゃくはちじゅうえん)です。')).toBe('せんにひゃくはちじゅうえんです。')
    expect(furiReading('IC(アイシー)カード')).toBe('アイシーカード')
    expect(furiReading('ただの かな')).toBe('ただの かな')
  })
  it('Kapitel-Texte: genau die Lesungen, die vorher schon gezeichnet wurden', () => {
    for (const c of CHAPTERS) for (const s of c.steps) {
      if (typeof s.jp !== 'string' || !s.jp.includes('(')) continue
      const old = [...s.jp.matchAll(/([一-龯々]+)\(([^)]+)\)/g)].map(m => m[1] + '|' + m[2])
      expect(parseFuri(s.jp).filter(p => p.r).map(p => p.t + '|' + p.r), s.jp).toEqual(old)
    }
  })
})
