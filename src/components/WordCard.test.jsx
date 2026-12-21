import { describe, it, expect, vi } from 'vitest'

vi.mock('../lib/speech.js', () => ({ speak: () => {} }))
import { renderToString } from 'react-dom/server'
import { WordLine } from './WordCard.jsx'
import { segmentWords, sentenceSegments } from '../lib/wordInfo.js'
import { sentenceInfo } from '../lib/sentences.js'

const html = el => renderToString(el).replace(/<!-- -->/g, '')

describe('WordLine', () => {
  it('jedes Wort mit Eintrag ist antippbar, Satzzeichen nicht; Kanji mit Furigana', () => {
    const out = html(<WordLine segments={sentenceSegments(sentenceInfo('s:weg-bahnhof'))} />)
    for (const w of ['すみません', 'えき', 'は', 'どこ', 'です', 'か']) expect(out).toContain(`data-word="${w}"`)
    expect(out).toContain('<ruby>駅<rt')
    expect(out).toContain('、')
    expect(out).not.toContain('data-word="、"')
    // Ohne Antippen keine Karte
    expect(out).not.toContain('word-card')
  })
  it('Wörter ohne Eintrag bleiben schlichter Text', () => {
    const out = html(<WordLine segments={segmentWords('これはペンです', ['これ', 'は', 'ペン', 'です'])} />)
    expect(out).toContain('data-word="これ"')
    expect(out).not.toContain('data-word="ペン"')
    expect(out).toContain('ペン')
  })
})
