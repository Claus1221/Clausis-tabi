import { describe, it, expect, vi } from 'vitest'

// speech.js greift beim Import auf navigator/window zu – im Node-Testlauf nicht vorhanden.
vi.mock('../lib/speech.js', () => ({
  speak: () => {}, speakItem: () => {}, stopSpeaking: () => {}, onSpeechState: () => () => {},
  itemReading: () => '', speakTokens: () => {}, copyText: async () => {},
}))
import { renderToString } from 'react-dom/server'
import MeinJapanischScreen from './meinjapanisch.jsx'
import { ProgressCtx } from '../state/ProgressContext.js'
import { getSettings, DEFAULT_PROGRESS } from '../useProgress.js'
import { PATH } from '../data/path.js'
import c20 from '../../test/fixtures/progress-c20.json'

// Render-Tests für „Mein Japanisch“ (alle drei Ansichten) mit Stand c20 und leerem
// Lernstand – fängt nicht eingebundene Bezeichner und Fehler beim Aufbau ab.
const noop = async () => {}
const render = (progress, initialView) => renderToString(
  <ProgressCtx.Provider value={{ progress, settings: getSettings(progress), loading: false, saveNote: noop }}>
    <MeinJapanischScreen initialView={initialView} />
  </ProgressCtx.Provider>,
).replace(/<!-- -->/g, '')
const empty = { ...DEFAULT_PROGRESS }

describe('MeinJapanischScreen – Kopf und Umschalter', () => {
  it('Kann-Liste mit Welten, Stand x/y und gestempelt/unterwegs; Satzbuch ist Standard', () => {
    const html = render(c20)
    expect(html).toContain('Mein Japanisch')
    expect(html).toContain('WAS DU SCHON KANNST')
    // Gestempelte Welten sind eingeklappt: nur die zuletzt gestempelte steht da, die
    // erste Welt verbirgt sich hinter „N weitere Welten gestempelt“.
    expect(html).not.toContain(PATH[0].world)
    expect(html).toMatch(/\d+ weitere Welten gestempelt – alle zeigen/)
    expect(html).toContain('印 gestempelt')
    expect(html).not.toContain('auffrischen')
    // Eine Lücke in der ersten Welt → dort „unterwegs“ mit x/y.
    const gap = render({ ...c20, completedLessons: c20.completedLessons.filter(id => id !== 'h2') })
    expect(gap).toContain('Erste Schritte · 3/4')
    expect(gap).toContain('>unterwegs<')
    expect(html).toMatch(/aria-pressed="true"[^>]*>会 Satzbuch/)
    expect(html).toContain('data-testid="satzbuch"')
    expect(html).not.toContain('data-testid="statistik"')
  })
  it('leerer Lernstand: Hinweis statt Kann-Liste', () => {
    const html = render(empty)
    expect(html).toContain('Noch nichts – deine erste Station wartet')
    expect(html).not.toContain('gestempelt')
  })
})

describe('Satzbuch', () => {
  it('Reise-Sätze immer, eigene Wendungen und Merkhilfen nur, wenn es sie gibt', () => {
    const plain = render(c20)
    expect(plain).toContain('SÄTZE FÜR DIE REISE')
    expect(plain).toContain('こんにちは')
    expect(plain).not.toContain('AUS DEINEN GESPRÄCHEN')
    expect(plain).not.toContain('DEINE MERKHILFEN')
    const html = render({
      ...c20,
      extraPhrases: { 'また あとで。': { kana: 'また あとで。', de: 'Bis später.', addedAt: '2026-12-01' } },
      srs: { 山: { ease: 2.5, interval: 3, reps: 1, due: '2099-01-01', note: 'Drei Gipfel' }, 'g:g1': { note: 'は = Thema' } },
    })
    expect(html).toContain('AUS DEINEN GESPRÄCHEN')
    expect(html).toContain('Bis später.')
    expect(html).toContain('DEINE MERKHILFEN')
    expect(html).toContain('Drei Gipfel')
    expect(html).toContain('は = Thema')
  })
  it('leerer Lernstand rendert', () => {
    const html = render(empty, 'satzbuch')
    expect(html).toContain('SÄTZE FÜR DIE REISE')
    expect(html).not.toContain('AUS DEINEN GESPRÄCHEN')
  })
})

describe('Nachschlagen', () => {
  it('Wörter mit „gelernt“-Marke und „kommt auf der Reise · Welt“', () => {
    // Stand c20 ohne wb10: dessen Wörter (sofern kein Kapitel sie schon brachte) kommen noch.
    const html = render({ ...c20, completedWordBlocks: c20.completedWordBlocks.filter(id => id !== 'wb10') }, 'nachschlagen')
    expect(html).toContain('data-testid="nachschlagen"')
    expect(html).toContain('✓ gelernt')
    expect(html).toContain('kommt auf der Reise · <span')
    expect(render(c20, 'nachschlagen')).not.toContain('kommt auf der Reise') // alle Wortblöcke erledigt
  })
  it('leerer Lernstand: nichts gelernt, jede Station mit Welt', () => {
    const html = render(empty, 'nachschlagen')
    expect(html).not.toContain('✓ gelernt')
    expect(html).toContain('kommt auf der Reise · <span')
  })
})

describe('Statistik', () => {
  it('EINE Karte: Level, XP, Tagesziel, aktive Tage, Lerntage; Abzeichen darunter; kein Wiederholen', () => {
    const html = render({ ...c20, xpByDate: { '2026-01-05': 1200 } }, 'statistik')
    expect(html).toContain('data-testid="statistik"')
    expect(html).toContain('>Level<')
    expect(html).toContain('LEVEL 2 → 3')
    expect(html).toContain('XP gesamt')
    expect(html).toContain('TAGESZIEL HEUTE')
    expect(html).toContain('aktive Tage diese Woche')
    expect(html).toContain('Lerntage gesamt')
    expect(html).toContain('XP-VERLAUF')
    expect(html).toContain('ABZEICHEN')
    expect(html).not.toContain('jetzt wiederholen')
    expect(html).not.toContain('Wiederholung öffnen')
    expect(html).not.toContain('Fortschritt zurücksetzen')
  })
  it('leerer Lernstand rendert', () => {
    const html = render(empty, 'statistik')
    expect(html).toContain('LEVEL 1 → 2')
    expect(html).toContain('Noch keine Karten im Wiederholungsplan')
  })
})
