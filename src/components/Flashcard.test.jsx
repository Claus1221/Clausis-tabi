import { describe, it, expect, vi } from 'vitest'

// speech.js greift beim Import auf navigator/window zu – im Node-Testlauf nicht vorhanden.
vi.mock('../lib/speech.js', () => ({
  speak: () => {}, speakItem: () => {}, speakTokens: () => {}, copyText: async () => {},
}))
import { renderToString } from 'react-dom/server'
import { Flashcard, scriptSize } from './Flashcard.jsx'
import { ProgressCtx } from '../state/ProgressContext.js'

// Render-Tests der einen Karteikarte (Stufe 5): beide Richtungen, Vorder- und Rückseite.
const clean = html => html.replace(/<!-- -->/g, '')
const render = (props, srs = {}) => clean(renderToString(
  <ProgressCtx.Provider value={{ progress: { srs }, saveNote: async () => {} }}>
    <Flashcard onFlip={() => {}} onRate={() => {}} {...props} />
  </ProgressCtx.Provider>,
))
// Japanische Schrift (Hiragana, Katakana, Kanji) im HTML?
const hasJapanese = html => /[\u3040-\u30ff\u4e00-\u9fff]/.test(html)

describe('Flashcard – JP → DE', () => {
  it('vorn: Schrift groß, 🔊, „Tippen zum Aufdecken“, Aufdecken-Knopf – noch keine Bedeutung', () => {
    const html = render({ itemKey: '山', direction: 'jp-de', flipped: false })
    expect(html).toContain('data-direction="jp-de"')
    expect(html).toContain('>山<')
    expect(html).toContain('🔊')
    expect(html).toContain('Tippen zum Aufdecken')
    expect(html).toContain('Aufdecken')
    expect(html).not.toContain('Berg')
    expect(html).not.toContain('Merkhilfe')
    expect(html).not.toContain('Nochmal')
  })
  it('hinten: Lesung, Bedeutung, Kanji-Herkunft, Merkhilfe und die vier Bewertungen', () => {
    const html = render({ itemKey: '山', direction: 'jp-de', flipped: true })
    expect(html).toContain('やま')
    expect(html).toContain('yama · Berg')
    expect(html).toContain('KANJI-HERKUNFT')
    expect(html).toContain('+ Merkhilfe hinzufügen')
    for (const l of ['Nochmal', 'Schwer', 'Gut', 'Leicht']) expect(html).toContain(l)
  })
  it('gespeicherte Merkhilfe erscheint auf der Rückseite', () => {
    const html = render({ itemKey: '山', direction: 'jp-de', flipped: true }, { 山: { note: 'drei Gipfel' } })
    expect(html).toContain('💡 Merkhilfe')
    expect(html).toContain('drei Gipfel')
  })
  it('Kana-Karte bleibt jp-de, auch wenn de-jp verlangt wird (keine Bedeutung)', () => {
    const html = render({ itemKey: 'あ', direction: 'de-jp', flipped: false })
    expect(html).toContain('data-direction="jp-de"')
    expect(html).toContain('>あ<')
  })
  it('半 (Bedeutung enthält japanische Schrift) bleibt jp-de, auch wenn de-jp verlangt wird', () => {
    const html = render({ itemKey: '半', direction: 'de-jp', flipped: false })
    expect(html).toContain('data-direction="jp-de"')
    expect(html).not.toContain('Wie heißt das auf Japanisch?')
  })
  it('Badge oben links (z. B. „🔁 nochmal“)', () => {
    expect(render({ itemKey: '山', flipped: false, badge: '🔁 nochmal' })).toContain('🔁 nochmal')
  })
})

describe('Flashcard – DE → JP', () => {
  it('vorn: nur die deutsche Bedeutung – kein Japanisch und kein Ton', () => {
    const html = render({ itemKey: '山', direction: 'de-jp', flipped: false })
    expect(html).toContain('data-direction="de-jp"')
    expect(html).toContain('Wie heißt das auf Japanisch?')
    expect(html).toContain('Berg')
    expect(html).toContain('Tippen zum Aufdecken')
    expect(hasJapanese(html)).toBe(false)
    expect(html).not.toContain('🔊')
    expect(html).not.toContain('Merkhilfe')
  })
  it('hinten: Schrift, Lesung, 🔊, Kanji-Herkunft und Merkhilfe', () => {
    const html = render({ itemKey: '山', direction: 'de-jp', flipped: true }, { 山: { note: 'drei Gipfel' } })
    expect(html).toContain('>山<')
    expect(html).toContain('やま')
    expect(html).toContain('🔊')
    expect(html).toContain('KANJI-HERKUNFT')
    expect(html).toContain('drei Gipfel')
    for (const l of ['Nochmal', 'Schwer', 'Gut', 'Leicht']) expect(html).toContain(l)
  })
  it('Gesprächs-Wendung aus extraPhrases', () => {
    const extra = { 'また あとで。': { kana: 'また あとで。', de: 'Bis später.' } }
    const front = render({ itemKey: 'また あとで。', direction: 'de-jp', flipped: false, extraPhrases: extra })
    expect(front).toContain('Bis später.')
    expect(hasJapanese(front)).toBe(false)
    const back = render({ itemKey: 'また あとで。', direction: 'de-jp', flipped: true, extraPhrases: extra })
    expect(back).toContain('また あとで。')
  })
})

describe('scriptSize', () => {
  it('ein Zeichen groß, Wörter mittel, Wendungen kleiner (wie bisher in der Wiederholung)', () => {
    expect(scriptSize('あ')).toBe(80)
    expect(scriptSize('飛行機')).toBe(52)
    expect(scriptSize('また あとで。')).toBe(30)
  })
})
