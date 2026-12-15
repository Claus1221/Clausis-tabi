import { describe, it, expect, vi } from 'vitest'

// speech.js greift beim Import auf navigator/window zu – im Node-Testlauf nicht vorhanden.
vi.mock('../lib/speech.js', () => ({
  speak: () => {}, speakItem: () => {}, stopSpeaking: () => {}, onSpeechState: () => () => {},
  itemReading: () => '', speakTokens: () => {}, copyText: async () => {},
}))
import { renderToString } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import UebenScreen from './ueben.jsx'
import { ProgressCtx } from '../state/ProgressContext.js'
import { getSettings } from '../useProgress.js'
import { PATH } from '../data/path.js'
import { completedKanaList } from '../lib/kanaStats.js'
import c20 from '../../test/fixtures/progress-c20.json'
import beginner from '../../test/fixtures/progress-beginner.json'

// Render-Test des Üben-Menüs (drei Gruppen) über den ProgressCtx-Provider.
const noop = async () => {}
const render = progress => renderToString(
  <ProgressCtx.Provider value={{
    progress, settings: getSettings(progress), loading: false,
    awardXp: noop, completeDialog: noop, completeTalk: noop, reviewCard: noop, saveNote: noop,
  }}>
    <UebenScreen onJourney={() => {}} />
  </ProgressCtx.Provider>,
).replace(/<!-- -->/g, '')

// HTML-Ausschnitt einer Szene (bis zur nächsten Szene bzw. zum nächsten Block).
function sceneHtml(html, id) {
  const i = html.indexOf(`data-scene="${id}"`)
  if (i < 0) return null
  const rest = html.slice(i + 10)
  const j = rest.search(/data-scene="|data-mode="grammatiksprechen"/)
  return html.slice(i, i + 10 + (j < 0 ? rest.length : j))
}

// Lernstand, in dem alles VOR der Szene `id` erledigt ist (Szenen davor ebenfalls).
function doneBefore(id, extraDialogs = []) {
  const p = { completedLessons: [], completedWordBlocks: [], completedGrammar: [], completedChapters: [], completedDialogs: [...extraDialogs], xpByDate: {}, srs: {} }
  const field = { kana: 'completedLessons', word: 'completedWordBlocks', grammar: 'completedGrammar', chapter: 'completedChapters', dialog: 'completedDialogs' }
  for (const n of PATH) {
    if (n.type === 'dialog' && n.id === id) break
    if (field[n.type]) p[field[n.type]].push(n.id)
  }
  return p
}

// Kana-Karten, die sitzen (Stufe „Gefestigt“) – damit die Werkzeuge zu bleiben.
const strongKana = lessons => Object.fromEntries(completedKanaList(lessons).map(k => [k, { ease: 2.5, interval: 40, reps: 6, due: '2099-01-01' }]))

describe('UebenScreen – drei Gruppen', () => {
  it('Stand c20: Wiederholen-Knopf mit dem Tagesrest, keine Fällig-Gesamtzahl, Situationen, Werkzeuge', () => {
    const html = render({ ...c20, xpByDate: {} })
    expect(html).toContain('WIEDERHOLEN')
    expect(html).toContain('data-testid="review-start"')
    expect(html).toMatch(/Wiederholen · \d+ Karten/)
    expect(html).not.toContain('insgesamt fällig')
    expect(html).toContain('SITUATIONEN')
    expect(html).toContain('data-testid="group-situations"')
    expect(html).toContain('Grammatik sprechen')
    expect(html).toContain('data-testid="group-tools"')
    // alte flache Kacheln sind weg
    expect(html).not.toContain('Rollenspiel')
    expect(html).not.toContain('Lernen&quot;-Tab')
  })
  it('Tagesumfang geschafft: „Für heute geschafft“ plus „N weitere“', () => {
    // Alles schon heute bewertet (lr = heute) und trotzdem fällig: Pensum erledigt.
    const today = new Date()
    const d = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    const lessons = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8', 'h9', 'h10']
    const kana = completedKanaList(lessons)
    // 15 Karten heute schon bewertet und weitergerückt (Tagesumfang „klein“), der Rest fällig.
    const srs = Object.fromEntries(kana.map((k, i) => [k, i < 15
      ? { ease: 2.5, interval: 10, reps: 3, due: '2099-01-01', lr: d }
      : { ease: 2.5, interval: 10, reps: 3, due: '2020-01-01', lr: '2020-01-01' }]))
    const html = render({ ...beginner, completedLessons: lessons, srs, xpByDate: {}, settings: { dailySize: 'klein' } })
    expect(html).toContain('Für heute geschafft')
    expect(html).toContain('data-testid="review-more"')
    expect(html).toMatch(/\d+ weitere Karte/)
    expect(html).not.toContain('data-testid="review-start"')
  })
  it("Situationen: 'done'/'current' spielbar, 'locked' ohne Knopf, spätere Welten nur als Hinweis", () => {
    // Bis vor d3 erledigt, d2 gemeistert: d2 done, d3 current, dr1 locked (gleiche Welt), d4 … später.
    const html = render(doneBefore('d3', ['d2']))
    const d2 = sceneHtml(html, 'd2'), d3 = sceneHtml(html, 'd3'), dr1 = sceneHtml(html, 'dr1')
    expect(d2).toContain('data-action="play"')
    expect(d3).toContain('data-action="play"')
    expect(dr1).toContain('data-locked="true"')
    expect(dr1).toContain('kommt auf der Reise')
    expect(dr1).not.toContain('data-action="play"')
    expect(sceneHtml(html, 'd4')).toBeNull()
    expect(html).toMatch(/\d+ weitere Szenen kommen/)
  })
  it("Situationen: 'open' (vor dem Stand nachholbar) spielbar – auch außerhalb der DIALOGS-Reihenfolge", () => {
    // Stand c20 ohne d6: d6 liegt vor dem Stand → 'open' und spielbar.
    const html = render({ ...c20, completedDialogs: c20.completedDialogs.filter(id => id !== 'd6') })
    expect(sceneHtml(html, 'd6')).toContain('data-action="play"')
    expect(sceneHtml(html, 'd7')).toContain('data-action="play"')
  })
  it('Frei sprechen nur nach gemeisterter Szene; ohne Key mit 🔑-Hinweis', () => {
    const html = render(doneBefore('d3', ['d2']))
    expect(sceneHtml(html, 'd2')).toContain('Frei sprechen')
    expect(sceneHtml(html, 'd2')).toContain('🔑')
    expect(sceneHtml(html, 'd3')).not.toContain('Frei sprechen')
  })
  it('leerer Lernstand: keine Szene spielbar, Hinweis auf die Reise', () => {
    const html = render({ ...beginner, completedLessons: [], completedDialogs: [], srs: {}, xpByDate: {} })
    expect(html).toContain('Deine erste Szene wartet auf der Reise')
    expect(html).not.toContain('data-action="play"')
  })
  it('Werkzeuge: bei schwachen Kana aufgeklappt, sonst eingeklappt', () => {
    const weak = render({ ...beginner, completedLessons: ['h1', 'h2'], srs: {}, xpByDate: {} })
    expect(weak).toMatch(/aria-expanded="true"[^>]*>.*Werkzeuge/s)
    expect(weak).toContain('data-mode="erkennen"')
    expect(weak).toContain('data-mode="hoeren"')
    expect(weak).toContain('data-mode="tippen"')
    expect(weak).toContain('data-mode="satzbau"')
    expect(weak).toContain('data-mode="mix"')
    expect(weak).toContain('data-mode="fleiss"')
    expect(weak).toContain('Kana wackeln')
    const strong = render({ ...c20, srs: strongKana(c20.completedLessons), xpByDate: {} })
    expect(strong).toContain('Werkzeuge')
    expect(strong).not.toContain('data-mode="erkennen"')
    expect(strong).not.toContain('data-mode="mix"')
  })
  it('alle Hooks stehen vor dem ersten frühen return', () => {
    const src = readFileSync(new URL('./ueben.jsx', import.meta.url), 'utf-8')
    const body = src.slice(src.indexOf('export default function UebenScreen('))
    const firstReturn = body.search(/\n {2}if \(/)
    expect(firstReturn).toBeGreaterThan(0)
    expect(body.slice(0, firstReturn)).toMatch(/useState\(/)
    expect(body.slice(firstReturn)).not.toMatch(/\buse[A-Z]\w*\(/)
  })
})
