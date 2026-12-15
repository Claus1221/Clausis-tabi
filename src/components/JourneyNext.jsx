import { useContext } from 'react'
import { ProgressCtx } from '../state/ProgressContext.js'
import { NavCtx } from '../state/NavContext.js'
import { nextAction, pickNextStep } from '../lib/today.js'
import { hasApiKey } from '../lib/claude.js'
import { NextStep } from './ui.jsx'

// <NextStep> für Japanisch: der nächste Schritt aus nextAction (lib/today.js) – derselbe,
// den der Heute-Kopf der Reise empfiehlt –, ausgeführt über NavCtx.go (TabiApp).
// skip/prefer: siehe pickNextStep. Ohne NavCtx-Provider (Tests) kein Primärknopf, nur
// fallback bzw. der Fertig-Knopf – also das Verhalten von vor Stufe 5.
export function JourneyNext({ skip, prefer, onClose, closeLabel, variant, fallback }) {
  const { progress, settings } = useContext(ProgressCtx)
  const { go } = useContext(NavCtx)
  const step = go ? pickNextStep(nextAction(progress, settings, { aiReady: hasApiKey() }), { skip, prefer }) : null
  return <NextStep step={step} onGo={go} onClose={onClose} closeLabel={closeLabel} variant={variant} fallback={fallback} />
}
