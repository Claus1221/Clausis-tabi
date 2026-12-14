import React from 'react'
import { C } from './theme.js'

// Letztes Sicherheitsnetz: Ein Fehler beim Zeichnen irgendeines Bildschirms
// würde sonst den ganzen React-Baum aushängen (weiße Seite, auch nach jedem
// Neuladen am selben Tag). Stattdessen erscheint eine Meldung mit „Neu laden".
// Der Lernstand liegt in Firestore und ist davon nicht berührt.
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Tabi: Darstellungsfehler', error, info?.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: C.washi, color: C.sumi, fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ maxWidth: 360, textAlign: 'center' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🧭</div>
          <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>Da ist etwas schiefgelaufen</h1>
          <p style={{ fontSize: 15, lineHeight: 1.5, margin: '0 0 20px', color: C.textMuted }}>
            Dein Lernstand ist sicher gespeichert. Lade die App neu, um weiterzumachen.
          </p>
          <button onClick={() => window.location.reload()}
            style={{ padding: '12px 24px', fontSize: 16, borderRadius: 12, border: 'none', background: C.shu, color: '#fff', cursor: 'pointer' }}>
            Neu laden
          </button>
          <p style={{ fontSize: 12, marginTop: 20, color: C.textMuted, wordBreak: 'break-word' }}>
            {String(this.state.error?.message || this.state.error)}
          </p>
        </div>
      </div>
    )
  }
}
