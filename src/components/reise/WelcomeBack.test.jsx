import { describe, it, expect, vi } from 'vitest'

// speech.js greift beim Import auf window zu – im Node-Testlauf nicht vorhanden.
vi.mock('../../lib/speech.js', () => ({ speak: () => {} }))
import { renderToString } from 'react-dom/server'
import { WelcomeBack } from './WelcomeBack.jsx'
import { backlogPerDay, backlogSpreadDays } from '../../useProgress.js'

// Render-Test für den Schluss-Schritt des Willkommens-Ablaufs. Früher fehlte der
// Import von backlogPerDay → ReferenceError beim Rendern, sobald Rückstand übrig war.
const state = { stage: 'kurz', gap: 5, at: '2026-12-14', pending: true, week: false, cards: 15 }
const render = props => renderToString(
  <WelcomeBack state={state} steps={['cards']} step="finish" doneSteps={{ cards: true }} cardsOpen={0} {...props} />,
)

describe('WelcomeBack – Schritt finish', () => {
  it('rendert mit übrigem Rückstand ohne Absturz und nennt die Tagesobergrenze', () => {
    const html = render({ backlogCount: 40 })
    expect(html).toContain(`höchstens ${backlogPerDay(40)} Karten am Tag`)
    expect(html).toContain(`die nächsten ${backlogSpreadDays(40)} Tage`)
    expect(html).toContain('Fertig – weiter auf der Reise')
  })

  it('rendert großen Rückstand (Obergrenze über 15/Tag)', () => {
    const html = render({ backlogCount: 400 })
    expect(html).toContain(`höchstens ${backlogPerDay(400)} Karten am Tag`)
  })

  it('rendert ohne Rückstand den Direkt-weiter-Text', () => {
    const html = render({ backlogCount: 0 })
    expect(html).toContain('Es wartet kein Rückstand auf dich')
    expect(html).toContain('Fertig – weiter auf der Reise')
  })
})
