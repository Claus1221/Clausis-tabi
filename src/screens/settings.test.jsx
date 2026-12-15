import { describe, it, expect, vi } from 'vitest'

// Konto-Teil: Anmeldung, Sprache und Admin-Liste hängen an Firebase – im Test ersetzt.
vi.mock('../AuthGate.jsx', () => ({
  useAuth: () => ({ user: { uid: 'u1', email: 'test@example.org' }, logout: () => {}, isAdmin: false }),
}))
vi.mock('../LangGate.jsx', () => ({ useLang: () => ({ lang: 'ja', setLang: () => {}, langs: ['ja'] }) }))
vi.mock('./adminUsers.jsx', () => ({ default: () => <div>ADMIN-LISTE</div> }))
import { renderToString } from 'react-dom/server'
import SettingsScreen, { DailySizePicker } from './settings.jsx'
import { ProgressCtx } from '../state/ProgressContext.js'
import { getSettings } from '../useProgress.js'

// Versions-Konstanten setzt sonst vite.config.js (define).
globalThis.__APP_VERSION__ = 'test'
globalThis.__BUILD_HASH__ = 'abc'
globalThis.__BUILD_TIME__ = '2026-12-15T10:00:00.000Z'

const noop = async () => {}
const render = (settings = {}) => renderToString(
  <ProgressCtx.Provider value={{ progress: { settings }, settings: getSettings({ settings }), saveSettings: noop, reset: noop }}>
    <SettingsScreen onClose={() => {}} />
  </ProgressCtx.Provider>,
).replace(/<!-- -->/g, '')

// Alle Host-Elemente eines (hooklosen) Element-Baums.
function hostElements(node, out = []) {
  if (Array.isArray(node)) { node.forEach(n => hostElements(n, out)); return out }
  if (!node || typeof node !== 'object' || !node.props) return out
  if (typeof node.type === 'string') out.push(node)
  hostElements(node.props.children, out)
  return out
}

describe('SettingsScreen – drei Gruppen', () => {
  const html = render()
  it('Lernen · Gespräch & KI · Konto in dieser Reihenfolge', () => {
    const a = html.indexOf('>Lernen<'), b = html.indexOf('>Gespräch &amp; KI<'), c = html.indexOf('>Konto<')
    expect(a).toBeGreaterThan(0)
    expect(b).toBeGreaterThan(a)
    expect(c).toBeGreaterThan(b)
  })
  it('Lernen: Tagesumfang, Antwortmöglichkeiten, Szenen-Optionen – keine alten Zahlenfelder', () => {
    const lernen = html.slice(html.indexOf('>Lernen<'), html.indexOf('>Gespräch &amp; KI<'))
    expect(lernen).toContain('data-testid="daily-size"')
    expect(lernen).toContain('15 Karten')
    expect(lernen).toContain('45 Karten')
    expect(lernen).toContain('Antwortmöglichkeiten')
    expect(lernen).toContain('Nur Audio')
    expect(lernen).toContain('Sprechen')
    expect(lernen).toContain('▸ Tagesziel (XP) ändern') // eingeklappt, Knopf nennt den Inhalt
    // direkt unter dem Tagesumfang, vor den Szenen-Optionen
    expect(lernen.indexOf('Tagesziel (XP)')).toBeGreaterThan(lernen.indexOf('data-testid="daily-size"'))
    expect(lernen.indexOf('Tagesziel (XP)')).toBeLessThan(lernen.indexOf('GESPRÄCHS-SZENEN'))
    expect(lernen).toContain('Wie du in Szenen antwortest')
    expect(html).not.toContain('Rollenspiel')
    expect(html).not.toContain('NPC')
    expect(html).not.toContain('Aufgaben pro Runde')
    expect(html).not.toContain('Fleiß-Session')
    expect(html).not.toContain('Standard-Wiederholung')
  })
  it('Gespräch & KI: Gesprächsstufen und beide API-Keys', () => {
    const ki = html.slice(html.indexOf('>Gespräch &amp; KI<'), html.indexOf('>Konto<'))
    expect(ki).toContain('Gestützt')
    expect(ki).toContain('Am Anfang')
    expect(ki).toContain('sk-ant-')
    expect(ki).toContain('Google-Cloud-API-Key')
  })
  it('Konto: angemeldet als, Abmelden, Fortschritt zurücksetzen; Admin-Liste nur für Admins', () => {
    const konto = html.slice(html.indexOf('>Konto<'))
    expect(konto).toContain('Angemeldet als')
    expect(konto).toContain('test@example.org')
    expect(konto).toContain('Abmelden')
    expect(konto).toContain('Fortschritt zurücksetzen')
    expect(html).not.toContain('ADMIN-LISTE')
    expect(html).not.toContain('Zu Nepali wechseln') // nur eine Sprache wählbar
  })
  it('gewählter Tagesumfang ist markiert (auch abgeleitet aus dailyGoal)', () => {
    expect(render({ dailySize: 'gross' })).toMatch(/aria-pressed="true"[^>]*>Groß/)
    expect(render({ dailyGoal: 100 })).toMatch(/aria-pressed="true"[^>]*>Klein/)
  })
})

describe('DailySizePicker', () => {
  it('Auswahl ruft saveSettings mit { dailySize }', () => {
    const saveSettings = vi.fn()
    const buttons = hostElements(DailySizePicker({ settings: { dailySize: 'mittel' }, saveSettings }))
      .filter(e => e.type === 'button')
    expect(buttons.map(b => b.props['data-size'])).toEqual(['klein', 'mittel', 'gross'])
    buttons.find(b => b.props['data-size'] === 'gross').props.onClick()
    expect(saveSettings).toHaveBeenCalledWith({ dailySize: 'gross' })
    buttons.find(b => b.props['data-size'] === 'klein').props.onClick()
    expect(saveSettings).toHaveBeenLastCalledWith({ dailySize: 'klein' })
    expect(saveSettings).toHaveBeenCalledTimes(2)
  })
})
