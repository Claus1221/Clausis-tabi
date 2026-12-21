import { describe, it, expect, vi } from 'vitest'

vi.mock('../lib/speech.js', () => ({ speak: () => {}, speakTokens: () => {}, copyText: async () => {} }))
import { renderToString } from 'react-dom/server'
import { WordLine } from './WordCard.jsx'
import { StoryLine, TappableSentence } from './japanese.jsx'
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

describe('Lernseiten mit Tokens', () => {
  const toks = [{ t: '山', r: 'やま', de: 'Berg', b: 'Nomen' }, { t: 'が', de: '(Subjekt)' }, { t: '見えます', r: 'みえます', de: 'zu sehen sein' }, { t: '。' }]
  it('Story-Zeile: Wörter antippbar, Furigana nur über dem Kanji', () => {
    const out = html(<StoryLine tokens={toks} tr="Ein Berg ist zu sehen." />)
    expect(out).toContain('aria-label="山 – Wortkarte"')
    expect(out).toContain('aria-label="見えます – Wortkarte"')
    expect(out).toContain('<ruby>見<rt')
    expect(out).toContain('えます')
    expect(out).not.toContain('aria-label="。 – Wortkarte"')
    expect(out).not.toContain('word-card')
  })
  it('Beispielsatz: Wörter antippbar, Hinweis auf die Wortkarte', () => {
    const out = html(<TappableSentence ex={{ jp: '山が見えます。', kana: 'やまがみえます。', de: 'Ein Berg ist zu sehen.', tokens: toks }} />)
    expect(out).toContain('aria-label="が – Wortkarte"')
    expect(out).toContain('Wortkarte')
  })
})
