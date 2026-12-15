import { describe, it, expect } from 'vitest'
import { STAGES, STAGE_BY_ID } from './stages.js'
import { PATH } from './path.js'
import { SENTENCES } from './sentences.js'
import { hasEmoji } from '../components/ui.jsx'
import { SCENE_THEME_NAMES } from '../lib/scene.jsx'

describe('STAGES: die zehn Etappen', () => {
  it('e1–e10 in Reihenfolge', () => {
    expect(STAGES.map(s => s.id)).toEqual(Array.from({ length: 10 }, (_, i) => `e${i + 1}`))
    expect(Object.keys(STAGE_BY_ID)).toHaveLength(10)
  })
  it('Felder vollständig und gültig', () => {
    for (const s of STAGES) {
      for (const f of ['place', 'title', 'canDo', 'canDoJp', 'canDoSentence']) expect(s[f], `${s.id}.${f}`).toBeTruthy()
      expect(s.canDo, s.id).toMatch(/^Ich kann .+\.$/)
      expect(hasEmoji(s.emoji), s.id).toBe(true)
      expect(SCENE_THEME_NAMES, s.id).toContain(s.theme)
      for (const v of [s.x, s.y]) { expect(v, s.id).toBeGreaterThanOrEqual(0); expect(v, s.id).toBeLessThanOrEqual(100) }
    }
  })
  it('canDoJp ist ein vorhandener Kernsatz, dessen Station in der Etappe liegt', () => {
    for (const s of STAGES) {
      const sentence = SENTENCES.find(x => x.id === s.canDoSentence)
      expect(sentence?.jp, s.id).toBe(s.canDoJp)
      const at = PATH.findIndex(n => n.id === sentence.station)
      const header = PATH.slice(0, at).reverse().find(n => n.world)
      expect(header.etappe, s.id).toBe(s.id)
    }
  })
  it('die Überschriften in PATH passen zu den Etappen', () => {
    expect(PATH.filter(n => n.world)).toEqual(STAGES.map(s => ({ world: s.place, sub: s.title, theme: s.theme, etappe: s.id })))
  })
})
