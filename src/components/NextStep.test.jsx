import { describe, it, expect, vi } from 'vitest'

vi.mock('../lib/speech.js', () => ({ speak: () => {}, speakItem: () => {} }))
import { renderToString } from 'react-dom/server'
import { NextStep } from './ui.jsx'
import { JourneyNext } from './JourneyNext.jsx'
import { UebenDone, UebenEmpty } from './ueben.jsx'
import { ProgressCtx } from '../state/ProgressContext.js'
import { NavCtx } from '../state/NavContext.js'
import { nextAction, pickNextStep, COMEBACK_STEP_LABEL } from '../lib/today.js'
import { getSettings } from '../useProgress.js'
import { PATH } from '../data/path.js'
import beginner from '../../test/fixtures/progress-beginner.json'
import c20 from '../../test/fixtures/progress-c20.json'

// Jeder Abschluss führt weiter (Stufe 5): <NextStep> je Aktionsart, die Auswahl
// pickNextStep (ohne Endlosschleife) und die Japanisch-Hülle <JourneyNext>.
const clean = html => html.replace(/<!-- -->/g, '')
const node = id => PATH.find(n => n.id === id)
const render = el => clean(renderToString(el))

const STEPS = {
  comeback: { action: 'comeback', label: 'Willkommen zurück' },
  review: { action: 'review', label: 'Wiederholen (15 Karten, ~6 Min.)' },
  next: { action: 'next', label: 'Weiter: さしすせそ', node: node('h3') },
  practice: { action: 'practice', label: 'Festigen: Kapitel 1', chapterId: 'c1', sub: 'Heute schon eine neue Station geschafft.' },
  talk: { action: 'talk', label: 'Frei sprechen: Kennenlernen', talk: { id: 't-d1' } },
}

describe('NextStep', () => {
  for (const [kind, step] of Object.entries(STEPS)) {
    it(`${kind}: Primärknopf mit Label, darunter Fertig als Zweitknopf`, () => {
      const html = render(<NextStep step={step} onGo={() => {}} onClose={() => {}} />)
      expect(html).toContain(`data-action="${kind}"`)
      expect(html).toContain('ALS NÄCHSTES')
      expect(html).toContain(`${step.label} →`)
      expect(html).toContain('>Fertig<')
      if (step.sub) expect(html).toContain(step.sub)
    })
  }
  it('rest: ruhiger Hinweis ohne Knopf, Fertig bleibt Hauptknopf', () => {
    const html = render(<NextStep step={{ action: 'rest', label: 'Für heute geschafft ✓' }} onClose={() => {}} />)
    expect(html).toContain('data-action="rest"')
    expect(html).toContain('Für heute geschafft ✓')
    expect(html).not.toContain('ALS NÄCHSTES')
    expect(html).not.toContain('geschafft ✓ →')
  })
  it('ohne Schritt: Fallback bzw. nur der Fertig-Knopf (eigene Beschriftung)', () => {
    expect(render(<NextStep step={null} onClose={() => {}} closeLabel="Zurück" />)).toContain('>Zurück<')
    const html = render(<NextStep step={null} onClose={() => {}} fallback={<b>Weiter auf der Reise</b>} />)
    expect(html).toContain('Weiter auf der Reise')
    expect(html).toContain('data-action="none"')
  })
})

describe('pickNextStep – keine Endlosschleife', () => {
  const act = (primary, secondary = null, current = null) => ({ primary, secondary, current })
  it('ohne skip: der Primärknopf von nextAction', () => {
    expect(pickNextStep(act(STEPS.review, STEPS.next))).toBe(STEPS.review)
  })
  it('Ende der Wiederholung: „Wiederholen“ fällt weg, der Zweitknopf rückt nach', () => {
    const skip = a => a.action === 'review' || a.action === 'rest'
    expect(pickNextStep(act(STEPS.review, STEPS.next), { skip })).toBe(STEPS.next)
    expect(pickNextStep(act({ action: 'rest', label: 'Für heute geschafft ✓' }, STEPS.next), { skip })).toBe(STEPS.next)
    expect(pickNextStep(act(STEPS.next, { action: 'review', label: '3 wiederholen' }), { skip })).toBe(STEPS.next)
    expect(pickNextStep(act(STEPS.review), { skip })).toBeNull()
  })
  it('dieselbe Kapitel-Übung bzw. dasselbe Gespräch wird nicht noch einmal empfohlen', () => {
    const sameChapter = a => a.action === 'practice' && a.chapterId === 'c1'
    expect(pickNextStep(act(STEPS.practice, STEPS.next), { skip: sameChapter })).toBe(STEPS.next)
    const sameTalk = a => a.action === 'talk' && a.talk?.id === 't-d1'
    expect(pickNextStep(act(STEPS.talk), { skip: sameTalk })).toBeNull()
  })
  it("prefer 'station': zuerst die nächste Station der Reise", () => {
    const s = pickNextStep(act(STEPS.review, null, node('h3')), { prefer: 'station' })
    expect(s).toMatchObject({ action: 'next', node: node('h3') })
    expect(s.label).toMatch(/^Weiter: /)
    // ohne nächste Station wie sonst
    expect(pickNextStep(act(STEPS.review), { prefer: 'station' })).toBe(STEPS.review)
  })
  it('Tagesregel (capped): „Trotzdem weiter“ rückt nie zum Hauptknopf auf', () => {
    const skip = a => a.action === 'review' || a.action === 'rest'
    const trotzdem = { action: 'next', label: 'Trotzdem weiter: さしすせそ', node: node('h3') }
    const rest = { action: 'rest', label: 'Für heute geschafft ✓' }
    const capped = (primary) => ({ kind: primary.action, capped: true, primary, secondary: trotzdem, current: node('h3') })
    // Ende der Wiederholung an einem gedeckelten Tag: kein Schritt (der Abschluss zeigt seinen Rückfall)
    expect(pickNextStep(capped(rest), { skip })).toBeNull()
    expect(pickNextStep(capped(STEPS.review), { skip })).toBeNull()
    // ohne skip bleibt der Primärknopf (ruhiger Hinweis bzw. Festigen)
    expect(pickNextStep(capped(rest))).toBe(rest)
    expect(pickNextStep(capped(STEPS.practice), { skip: a => a.action === 'practice' })).toBeNull()
    // prefer 'station' umgeht die Tagesregel nicht
    expect(pickNextStep(capped(rest), { prefer: 'station' })).toBe(rest)
  })
  it("Wiedereinstieg: prefer 'station' umgeht ihn nicht, und der Knopf trägt eine Handlung als Label", () => {
    const act = { kind: 'comeback', primary: STEPS.comeback, secondary: STEPS.next, current: node('h3') }
    const s = pickNextStep(act, { prefer: 'station' })
    expect(s.action).toBe('comeback')
    expect(s.label).toBe(COMEBACK_STEP_LABEL)
    expect(pickNextStep(act).label).toBe(COMEBACK_STEP_LABEL)
    expect(STEPS.comeback.label).toBe('Willkommen zurück') // der Heute-Kopf bleibt unberührt
    // Wird der Wiedereinstieg übersprungen, rückt „Weiter: …“ nach (nicht gedeckelt)
    expect(pickNextStep(act, { skip: a => a.action === 'comeback' })).toBe(STEPS.next)
  })
  it('echter Lernstand: nach der Wiederholung (c20, alles fällig) wird „Weiter“ empfohlen, nicht noch einmal Wiederholen', () => {
    const p = { ...c20, xpByDate: {} }
    const a = nextAction(p, getSettings(p))
    expect(a.primary.action).toBe('review')
    const s = pickNextStep(a, { skip: x => x.action === 'review' || x.action === 'rest' })
    expect(s.action).toBe('next')
  })
})

describe('JourneyNext', () => {
  const ctx = progress => ({ progress, settings: getSettings(progress) })
  const wrap = (el, progress, go) => render(
    <ProgressCtx.Provider value={ctx(progress)}>
      {go ? <NavCtx.Provider value={{ go }}>{el}</NavCtx.Provider> : el}
    </ProgressCtx.Provider>,
  )
  it('mit Navigation: zeigt den nächsten Schritt aus nextAction', () => {
    const html = wrap(<JourneyNext onClose={() => {}} />, { ...beginner, xpByDate: {} }, () => {})
    expect(html).toContain('ALS NÄCHSTES')
    expect(html).toContain('Weiter: ')
  })
  it('ohne Navigation (kein Provider): nur der gewohnte Fertig-Knopf', () => {
    const html = wrap(<JourneyNext onClose={() => {}} />, { ...beginner, xpByDate: {} }, null)
    expect(html).not.toContain('ALS NÄCHSTES')
    expect(html).toContain('>Fertig<')
  })
})

describe('UebenDone / UebenEmpty (auch vom Nepali-Kurs genutzt)', () => {
  it('ohne next: Ausgabe wie bisher (einfacher Fertig-/Zurück-Knopf)', () => {
    const done = render(<UebenDone correct={3} total={5} onClose={() => {}} />)
    expect(done).toContain('3 / 5 richtig')
    expect(done).toContain('>Fertig</button>')
    expect(done).not.toContain('next-step')
    const empty = render(<UebenEmpty onClose={() => {}} text="Lerne erst etwas." />)
    expect(empty).toContain('>Zurück</button>')
    expect(empty).not.toContain('next-step')
  })
  it('mit next: der Abschluss-Block steht statt des Knopfs', () => {
    const html = render(<UebenDone correct={3} total={5} onClose={() => {}}
      next={<NextStep step={STEPS.next} onGo={() => {}} onClose={() => {}} />} />)
    expect(html).toContain('data-testid="next-step"')
    expect(html).toContain('Weiter: さしすせそ →')
  })
})
