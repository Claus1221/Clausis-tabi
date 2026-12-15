import { describe, it, expect } from 'vitest'
import { overviewStages, detourStages, stagePoint } from './overview.js'
import { STAGES } from '../data/stages.js'
import c20 from '../../test/fixtures/progress-c20.json'
import beginner from '../../test/fixtures/progress-beginner.json'

describe('Etappen-Übersicht', () => {
  it('Stempel liegen so, dass sich Kreis (Ø 56) und Titel darunter nicht überlappen', () => {
    const pts = STAGES.map(stagePoint)
    pts.forEach(([x, y], i) => {
      expect(x).toBeGreaterThanOrEqual(28); expect(x).toBeLessThanOrEqual(360 - 28)
      expect(y).toBeGreaterThanOrEqual(60); expect(y).toBeLessThanOrEqual(520 - 50)
      pts.slice(i + 1).forEach(([u, v], j) => expect(Math.hypot(x - u, y - v), `${STAGES[i].id}/${STAGES[i + 1 + j].id}`).toBeGreaterThan(80))
    })
  })
  it('Anfänger: e1 aktuell, der Rest gesperrt', () => {
    const v = overviewStages(beginner, {})
    expect(v.current).toBe(0)
    expect(v.stages.map(s => s.state)).toEqual(['current', ...Array(9).fill('locked')])
    expect(v.stages[0].say).toBe('ドイツからです。')
    expect(detourStages(v)).toEqual([])
  })
  it('c20: e8 aktuell, e1–e7 gestempelt; Rückweg über e7 und e6', () => {
    const v = overviewStages(c20, {})
    expect(v.current).toBe(7)
    expect(v.stages.map(s => s.stamp)).toEqual([...Array(7).fill('stamped'), 'none', 'none', 'none'])
    expect(v.stages[7]).toMatchObject({ id: 'e8', state: 'current', done: 10, total: 13 })
    expect(detourStages(v)).toEqual([6, 5])
  })
})
