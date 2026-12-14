import { describe, it, expect, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { ErrorBoundary } from './ErrorBoundary.jsx'

describe('ErrorBoundary', () => {
  it('zeigt die Kinder, solange nichts schiefgeht', () => {
    expect(renderToString(<ErrorBoundary><p>Hallo</p></ErrorBoundary>)).toContain('Hallo')
  })
  it('zeigt nach einem Fehler die Meldung mit „Neu laden" statt einer weißen Seite', () => {
    const b = new ErrorBoundary({ children: null })
    b.state = ErrorBoundary.getDerivedStateFromError(new Error('kaputt'))
    const html = renderToString(b.render())
    expect(html).toContain('Neu laden')
    expect(html).toContain('kaputt')
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    b.componentDidCatch(new Error('kaputt'), { componentStack: '' })
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })
})
