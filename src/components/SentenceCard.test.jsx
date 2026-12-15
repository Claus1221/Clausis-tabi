import { describe, it, expect, vi } from 'vitest'

// speech.js greift beim Import auf navigator/window zu – im Node-Testlauf nicht vorhanden.
vi.mock('../lib/speech.js', () => ({
  speak: () => {}, speakItem: () => {}, speakTokens: () => {}, copyText: async () => {}, itemReading: t => t,
}))
import { renderToString } from 'react-dom/server'
import { SentenceCard } from './SentenceCard.jsx'
import { Flashcard } from './Flashcard.jsx'
import { BuildStep } from './BuildStep.jsx'
import { ProgressCtx } from '../state/ProgressContext.js'
import { sentenceById } from '../lib/sentences.js'

// Stufe 7: die Satzkarte in ihren drei Formaten – und als Flashcard für s:-Schlüssel.
const clean = html => html.replace(/<!-- -->/g, '')
const wrap = (el, srs = {}) => clean(renderToString(
  <ProgressCtx.Provider value={{ progress: { srs }, saveNote: async () => {}, awardXp: async () => {} }}>{el}</ProgressCtx.Provider>,
))

describe('SentenceCard', () => {
  const key = 's:restaurant-menue'
  const s = sentenceById('restaurant-menue')

  it('Hören (neue Karte): 🔊 und vier deutsche Bedeutungen, der Satz steht NICHT da', () => {
    const html = wrap(<SentenceCard sentenceKey={key} onRate={() => {}} />)
    expect(html).toContain('data-format="listen"')
    expect(html).toContain('HÖREN')
    expect(html).toContain('🔊')
    expect(html).toContain(s.de)
    expect(html).not.toContain('メニュー')
    expect(html).not.toContain('undefined')
  })
  it('Bauen (reps 1): deutscher Satz, Lösungskacheln plus Ablenker', () => {
    const html = wrap(<SentenceCard sentenceKey={key} onRate={() => {}} />, { [key]: { reps: 1, due: '2000-01-01' } })
    expect(html).toContain('data-format="build"')
    expect(html).toContain(`„${s.de}`)
    for (const t of ['メニュー', 'を', 'ください']) expect(html).toContain(`>${t}<`)
    expect(html).toContain('>に<')   // Ablenker: falsche Partikel
  })
  it('Sprechen (reps 2) ohne Spracherkennung → Bauen', () => {
    const html = wrap(<SentenceCard sentenceKey={key} onRate={() => {}} speechSupported={false} />, { [key]: { reps: 2 } })
    expect(html).toContain('data-format="build"')
  })
  it('Sprechen (reps 2) mit Spracherkennung: Mikro, „Stattdessen bauen“, „Weiß ich nicht“', () => {
    const html = wrap(<SentenceCard sentenceKey={key} onRate={() => {}} speechSupported />, { [key]: { reps: 2 } })
    expect(html).toContain('data-format="speak"')
    expect(html).toContain('🎙 Sprechen')
    expect(html).toContain('Stattdessen bauen')
    expect(html).toContain('Weiß ich nicht')
    expect(html).not.toContain('メニュー')
  })
  it('Kapitel-Satz: Bauen mit den Kacheln des Kapitels', () => {
    const html = wrap(<SentenceCard sentenceKey="s:katze-sieht-fisch" onRate={() => {}} format="build" />)
    for (const t of ['猫', 'が', '魚', 'を', '見ます']) expect(html).toContain(`>${t}<`)
  })
  it('unbekannte ID: kein Absturz, Weiter-Knopf', () => {
    const html = wrap(<SentenceCard sentenceKey="s:weg-damit" onRate={() => {}} />)
    expect(html).toContain('Weiter')
    expect(html).not.toContain('undefined')
  })
})

describe('Flashcard mit s:-Schlüssel', () => {
  it('zeigt die Satzkarte statt einer Karteikarte (kein roher Schlüssel)', () => {
    const html = wrap(<Flashcard itemKey="s:taxi-hotel" direction="jp-de" flipped={false} onFlip={() => {}} onRate={() => {}} badge="🔁 nochmal" />)
    expect(html).toContain('data-testid="sentence-card"')
    expect(html).not.toContain('data-testid="flashcard"')
    expect(html).not.toContain('s:taxi-hotel')
    expect(html).toContain('🔁 nochmal')
  })
})

describe('BuildStep: Ablenker zur Laufzeit', () => {
  const step = { prompt: 'Bilde: „Ich trinke Wasser."', tiles: ['水', 'を', '飲みます'], answer: ['水', 'を', '飲みます'], tr: '水を飲みます。' }
  const tiles = html => [...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map(m => m[1]).filter(t => !/Prüfen/.test(t))
  it('Standard (Kapitel, Üben): Lösung plus 1–2 falsche Kacheln, Daten unverändert', () => {
    const html = wrap(<BuildStep step={step} onSolved={() => {}} />)
    const t = tiles(html)
    expect(t).toEqual(expect.arrayContaining(step.answer))
    expect(t.length).toBeGreaterThanOrEqual(4)
    expect(t.length).toBeLessThanOrEqual(5)
    expect(step.tiles).toEqual(['水', 'を', '飲みます'])
  })
  it('distractors={false}: nur die Lösungskacheln', () => {
    expect(tiles(wrap(<BuildStep step={step} onSolved={() => {}} distractors={false} />)).sort()).toEqual([...step.answer].sort())
  })
})
