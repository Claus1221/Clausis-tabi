import { describe, it, expect } from 'vitest'
import { CHAPTERS } from './chapters.js'
import { DIALOGS } from './dialogs.js'
import { GRAMMAR } from './grammar.js'
import { PATH } from './path.js'
import { hasEmoji } from '../components/ui.jsx'
import { pathNodeMeta } from '../lib/path.js'

// Stufe 9: Daten für die Reise-Karte (Meilenstein-Emojis, deutsche Kurzlabels).
describe('Karten-Daten', () => {
  it('jedes Kapitel hat ein eigenes, gültiges emoji', () => {
    for (const c of CHAPTERS) expect(hasEmoji(c.emoji), c.id).toBe(true)
  })
  it('jede Szene hat ein gültiges emoji', () => {
    for (const d of DIALOGS.filter(d => d.id)) expect(hasEmoji(d.emoji), d.id).toBe(true)
  })
  it('jede Grammatik hat ein shortDe (≤ 22 Zeichen), face nur kurz', () => {
    for (const g of GRAMMAR) {
      expect(typeof g.shortDe, g.id).toBe('string')
      expect(g.shortDe.length, g.id).toBeGreaterThan(0)
      expect([...g.shortDe].length, g.id).toBeLessThanOrEqual(22)
      if (g.face) expect([...g.face].length, g.id).toBeLessThanOrEqual(4)
    }
  })
  it('jeder Meilenstein im Pfad bekommt ein gültiges emoji', () => {
    for (const n of PATH.filter(n => n.type && pathNodeMeta(n).size === 'milestone')) {
      expect(hasEmoji(pathNodeMeta(n).emoji), n.id).toBe(true)
    }
  })
})
