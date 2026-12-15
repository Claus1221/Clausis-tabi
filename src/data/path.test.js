import { describe, it, expect } from 'vitest'
import { PATH } from './path.js'
import { LESSONS } from './kana.js'
import { WORD_BLOCKS } from './words.js'
import { GRAMMAR } from './grammar.js'
import { CHAPTERS } from './chapters.js'
import { DIALOGS } from './dialogs.js'
import { dialogRequirements } from '../lib/dialog.js'
import { SCENE_THEME_NAMES } from '../lib/scene.jsx'

// Integritätstests des Reise-Pfads. Der Lernstand hängt an Stations-IDs
// (completed*-Listen in Firestore) – der Pfad darf umsortiert und erweitert werden,
// aber keine ID darf je verschwinden oder umbenannt werden.

// Schnappschuss aller Stations-IDs vom 2026-12-14 (101 Stück, vor dem Umbau). NIE
// kürzen: Wer hier eine ID entfernen muss, würde Lernstand verwaisen lassen.
const SNAPSHOT_2026_12_14 = [
  'h1', 'h2', 'h3', 'c1', 'h4', 'h5', 'h6', 'h7', 'c2', 'h8', 'h9', 'h10',
  'g2', 'g1', 'g6', 'g3', 'g4', 'wb1', 'c3', 'd1', 'k1', 'k2', 'k3', 'k4', 'k5',
  'g5', 'wb2', 'c4', 'k6', 'k7', 'k8', 'k9', 'k10', 'g7', 'wb3', 'c5', 'wb4',
  'g8', 'g9', 'g10', 'c6', 'fuji', 'c7', 'd2', 'd3', 'dr1', 'c8', 'g25', 'd4',
  'c9', 'g24', 'd5', 'dr2', 'c10', 'd7', 'c11', 'd6', 'c12', 'g29', 'c13', 'c14',
  'wb5', 'wb6', 'wb7', 'wb10', 'g23', 'c15', 'd8', 'g12', 'c17', 'g13', 'c18',
  'wb8', 'wb9', 'g14', 'c19', 'g15', 'c20', 'c21', 'c22', 'g16', 'g17', 'c23',
  'g18', 'c24', 'g19', 'c25', 'g20', 'c26', 'g11', 'g21', 'c27', 'g22', 'c28',
  'g26', 'g27', 'g28', 'g30', 'g31', 'd9', 'c16',
]

const stations = PATH.filter(n => n.type)
const indexOf = id => PATH.findIndex(n => n.type && n.id === id)

// Inhalte, die eine Station starten kann, je Typ.
const SOURCES = {
  kana: LESSONS.map(l => l.id),
  word: WORD_BLOCKS.map(b => b.id),
  grammar: GRAMMAR.map(g => g.id),
  chapter: CHAPTERS.map(c => c.id),
  dialog: DIALOGS.filter(d => d.id).map(d => d.id), // Abschnitts-Überschriften haben keine id
}
const GOALS = ['fuji']
const TALK_IDS = DIALOGS.filter(d => d.id).map(d => `t-${d.id}`)

describe('PATH: Integrität', () => {
  it('der ID-Schnappschuss ist vollständig enthalten', () => {
    const ids = new Set(stations.map(n => n.id))
    expect(SNAPSHOT_2026_12_14).toHaveLength(101)
    expect(SNAPSHOT_2026_12_14.filter(id => !ids.has(id))).toEqual([])
  })

  it('beginnt mit einer Welt-Überschrift', () => {
    expect(PATH[0].world).toBeTruthy()
  })

  it('jede Station hat einen bekannten Typ und ihre ID existiert in den Daten', () => {
    for (const n of stations) {
      if (n.type === 'goal') { expect(GOALS, n.id).toContain(n.id); continue }
      if (n.type === 'talk') { expect(TALK_IDS, n.id).toContain(n.id); continue }
      if (n.type === 'check') { expect(n.id, 'check').toMatch(/^e\d+$/); continue }
      expect(Object.keys(SOURCES), `${n.type}:${n.id}`).toContain(n.type)
      expect(SOURCES[n.type], `${n.type}:${n.id}`).toContain(n.id)
    }
  })

  it('jeder Inhalt kommt genau einmal im Pfad vor (Kana, Wörter, Grammatik, Kapitel, Szenen)', () => {
    for (const [type, ids] of Object.entries(SOURCES)) {
      for (const id of ids) expect(stations.filter(n => n.type === type && n.id === id), `${type}:${id}`).toHaveLength(1)
    }
  })

  it("freie Gespräche ('talk') stehen nur als optionale Station im Pfad", () => {
    // Talks werden im Üben-Tab abgeschlossen; als Pflicht-Station würden sie den Pfad
    // aus der Reihenfolge bringen (lib/path.js zählt sie ohnehin nicht zum Stand).
    for (const n of stations.filter(n => n.type === 'talk')) expect(n.optional, n.id).toBe(true)
  })

  it('keine Stations-ID doppelt (auch nicht typübergreifend)', () => {
    const ids = stations.map(n => n.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  })

  it('jede Welt hat ein gültiges theme (Kulisse)', () => {
    const worlds = PATH.filter(n => n.world)
    expect(worlds.length).toBeGreaterThan(0)
    for (const w of worlds) {
      expect(SCENE_THEME_NAMES, w.world).toContain(w.theme)
      expect(w.sub, w.world).toBeTruthy()
    }
  })

  it('die Grammatik, die eine Szene verlangt (dialogRequirements), liegt im Pfad VOR der Szene', () => {
    const late = []
    for (const d of DIALOGS.filter(x => x.id)) {
      const at = indexOf(d.id)
      for (const g of dialogRequirements(d).grammar) {
        const gi = indexOf(g)
        if (gi < 0 || gi > at) late.push(`${d.id} braucht ${g}`)
      }
    }
    expect(late).toEqual([])
  })

  it('jede Welt hat mindestens eine Station', () => {
    PATH.forEach((n, i) => {
      if (n.world) expect(PATH[i + 1] && !PATH[i + 1].world, n.world).toBe(true)
    })
  })
})
