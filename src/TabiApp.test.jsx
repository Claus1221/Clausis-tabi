import { describe, it, expect, vi } from 'vitest'

// Hülle der japanischen App ohne Firebase: Anmeldung und Lernstand sind ersetzt, die
// Screens bleiben lazy (renderToString zeigt dort den Suspense-Platzhalter).
vi.mock('./lib/speech.js', () => ({
  speak: () => {}, speakItem: () => {}, stopSpeaking: () => {}, onSpeechState: () => () => {},
  itemReading: () => '', speakTokens: () => {}, copyText: async () => {},
}))
vi.mock('./AuthGate.jsx', () => ({
  useAuth: () => ({ user: { uid: 'u1', email: 'test@example.org' }, logout: () => {}, recheckAccess: () => {}, isAdmin: false }),
}))
vi.mock('./useProgress.js', async (importOriginal) => {
  const orig = await importOriginal()
  const noop = async () => {}
  return {
    ...orig,
    useProgress: () => ({
      progress: { ...orig.DEFAULT_PROGRESS, xpByDate: { '2026-01-05': 3000 } }, loading: false, saveError: null,
      awardXp: noop, completeLesson: noop, completeWordBlock: noop, completeGrammar: noop, completeChapter: noop,
      completeDialog: noop, completeTalk: noop, addPhrase: noop, reviewCard: noop, scheduleNew: noop, saveNote: noop,
      saveSettings: noop, bumpChapterStars: noop, startComeback: noop, finishComeback: noop, saveQuickTest: noop,
      markComebackStep: noop, saveCheck: noop, initSetting: noop, reset: noop,
    }),
  }
})
import { renderToString } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import TabiApp from './TabiApp.jsx'
import { JA_TABS } from './components/ui.jsx'
import { navTarget } from './state/NavContext.js'

describe('TabiApp – drei Tabs, Header nur ⚙', () => {
  it('JA_TABS: Reise · Üben · Mein Japanisch', () => {
    expect(JA_TABS.map(t => [t.id, t.label, t.sub])).toEqual([
      ['reise', '旅', 'Reise'], ['ueben', '練習', 'Üben'], ['meinjapanisch', '帳', 'Mein Japanisch'],
    ])
  })
  it('Header: ⚙ statt Level-Pille und Abmelden; TabBar mit drei Tabs', () => {
    const html = renderToString(<TabiApp />)
    expect(html).toContain('aria-label="Einstellungen"')
    expect(html).not.toContain('Level ')
    expect(html).not.toContain('Abmelden')
    expect(html).toContain('Mein Japanisch')
    expect(html).not.toContain('Bibliothek')
    expect(html).not.toContain('Fortschritt')
    expect((html.match(/<nav[\s\S]*<\/nav>/)?.[0].match(/<button/g) || []).length).toBe(3)
  })
  it('jeder Tab hat einen Screen, alte Tab-IDs und Screens sind weg', () => {
    const src = readFileSync(new URL('./TabiApp.jsx', import.meta.url), 'utf-8')
    for (const t of JA_TABS) expect(src).toMatch(new RegExp(`\\n {4}${t.id}: <`))
    expect(src).toMatch(/\n {4}einstellungen: </)
    expect(src).not.toMatch(/lernen|fortschritt|LernenScreen|FortschrittScreen/)
  })
})

describe('Navigation aus Abschlüssen (NavCtx, Stufe 5)', () => {
  it('navTarget: Wiederholen → Üben, Stationen/Festigen/Gespräch/Rückkehr → Reise, Pause → nichts', () => {
    expect(navTarget({ action: 'review' })).toBe('ueben')
    for (const action of ['comeback', 'next', 'practice', 'talk']) expect(navTarget({ action })).toBe('reise')
    expect(navTarget({ action: 'rest' })).toBeNull()
    expect(navTarget(null)).toBeNull()
  })
  it('TabiApp stellt go bereit und reicht die einmalige Aktion an die Reise', () => {
    const src = readFileSync(new URL('./TabiApp.jsx', import.meta.url), 'utf-8')
    expect(src).toContain('<NavCtx.Provider value={{ go }}>')
    expect(src).toMatch(/initialAction=\{reiseAction\} onConsumeInitial=\{\(\) => setReiseAction\(null\)\}/)
    expect(renderToString(<TabiApp />)).toContain('aria-label="Einstellungen"')
  })
})

