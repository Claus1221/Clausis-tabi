import { describe, it, expect } from 'vitest'
import { PATH } from './path.js'
import { KANA_LESSONS } from './kana.js'
import { WORD_BLOCKS } from './words.js'
import { GRAMMAR } from './grammar.js'
import { CHAPTERS } from './chapters.js'
import { DIALOGS } from './dialogs.js'
import { TALK_BY_ID, TALK_BY_SCENE } from './talks.js'
import { STAGES } from './stages.js'
import { GRAMMAR_ORDER, GRAMMAR_SEQ } from './grammar.js'
import { dialogRequirements } from '../lib/dialog.js'
import { pathNodeMeta, stationStates, mapStates } from '../lib/path.js'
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

// Seither ergänzt (nur anhängen, nie kürzen).
const ADDED_SINCE = [
  'hx1', // Stufe 8: Kleine Zeichen & Striche (nach h3, vor c1)
  // Stufe 12: Schilder und Szenen mit Yuki
  'wb11', 'wb12', 'd10', 't-d10', 'd11', 't-d11', 'd12', 't-d12',
  // Stufe 11: Etappen-Checks am Ende jeder Etappe
  'check-e1', 'check-e2', 'check-e3', 'check-e4', 'check-e5', 'check-e6', 'check-e7', 'check-e8', 'check-e9', 'check-e10',
]

const stations = PATH.filter(n => n.type)
const indexOf = id => PATH.findIndex(n => n.type && n.id === id)

// Inhalte, die eine Station starten kann, je Typ.
const SOURCES = {
  kana: KANA_LESSONS.map(l => l.id),   // mit hx1 (Sonder-Lektion ohne Grundzeichen)
  word: WORD_BLOCKS.map(b => b.id),
  grammar: GRAMMAR.map(g => g.id),
  chapter: CHAPTERS.map(c => c.id),
  dialog: DIALOGS.filter(d => d.id).map(d => d.id), // Abschnitts-Überschriften haben keine id
}
const GOALS = ['fuji']
const TALK_IDS = Object.keys(TALK_BY_ID)

describe('PATH: Integrität', () => {
  it('der ID-Schnappschuss ist vollständig enthalten', () => {
    const ids = new Set(stations.map(n => n.id))
    expect(SNAPSHOT_2026_12_14).toHaveLength(101)
    expect(SNAPSHOT_2026_12_14.filter(id => !ids.has(id))).toEqual([])
    expect(ADDED_SINCE.filter(id => !ids.has(id))).toEqual([])
  })

  it('hx1: Kana-Station nach h3 vor c1, mit eigenem Gesicht', () => {
    const i = indexOf('hx1')
    expect(PATH[i]).toEqual({ type: 'kana', id: 'hx1' })
    expect(PATH[i - 1].id).toBe('h3')
    expect(PATH[i + 1].id).toBe('c1')
    expect(pathNodeMeta(PATH[i])).toMatchObject({ face: 'が', label: 'Kleine Zeichen & Striche', kind: 'Kleine Zeichen', size: 'small' })
  })

  it('beginnt mit einer Welt-Überschrift', () => {
    expect(PATH[0].world).toBeTruthy()
  })

  it('jede Station hat einen bekannten Typ und ihre ID existiert in den Daten', () => {
    for (const n of stations) {
      if (n.type === 'goal') { expect(GOALS, n.id).toContain(n.id); continue }
      if (n.type === 'talk') { expect(TALK_IDS, n.id).toContain(n.id); continue }
      if (n.type === 'check') { expect(n.id, 'check').toMatch(/^check-e\d+$/); continue }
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

  it("Talk-Knoten: direkt nach jeder Szene mit freiem Gespräch, ID wie in data/talks.js", () => {
    // Stufe 6: Das freie Gespräch wird ein optionaler Knoten auf der Reise.
    PATH.forEach((n, i) => {
      if (n.type !== 'dialog') return
      const talk = TALK_BY_SCENE[n.id]
      const next = PATH[i + 1]
      if (talk) expect(next, n.id).toEqual({ type: 'talk', id: talk.id, optional: true })
      else expect(next?.type, n.id).not.toBe('talk')
    })
    // … und jeder Talk-Knoten gehört zu genau der Szene davor.
    PATH.forEach((n, i) => {
      if (n.type !== 'talk') return
      expect(PATH[i - 1].type, n.id).toBe('dialog')
      expect(TALK_BY_ID[n.id].sceneId, n.id).toBe(PATH[i - 1].id)
    })
    expect(stations.filter(n => n.type === 'talk')).toHaveLength(Object.keys(TALK_BY_SCENE).length)
  })

  it('Talk-Knoten haben ein eigenes Gesicht und den Gesprächstitel', () => {
    const meta = pathNodeMeta({ type: 'talk', id: 't-d2' })
    expect(meta).toMatchObject({ face: '談', label: TALK_BY_ID['t-d2'].title, kind: 'Gespräch frei', size: 'small', shortLabel: 'Frei sprechen' })
  })

  it('Talk-Knoten blockieren nie: ohne jedes freie Gespräch ist der ganze Pfad erledigbar', () => {
    // Alles außer den Talks erledigt → kein Knoten ist current oder locked.
    const prog = { completedLessons: [], completedWordBlocks: [], completedGrammar: [], completedChapters: [], completedDialogs: [] }
    const field = { kana: 'completedLessons', word: 'completedWordBlocks', grammar: 'completedGrammar', chapter: 'completedChapters', dialog: 'completedDialogs' }
    for (const n of stations) if (field[n.type]) prog[field[n.type]].push(n.id)
    const s = stationStates(PATH, prog)
    expect(s.filter(x => x === 'current' || x === 'locked')).toEqual([])
    PATH.forEach((n, i) => { if (n.type === 'talk') expect(s[i], n.id).toBe('open') })
  })

  it('Karte: Talk-Knoten wirken gesperrt, solange ihre Szene gesperrt ist (Logik bleibt open)', () => {
    const empty = { completedLessons: [], completedWordBlocks: [], completedGrammar: [], completedChapters: [], completedDialogs: [] }
    const s = stationStates(PATH, empty)
    const shown = mapStates(PATH, s)
    PATH.forEach((n, i) => {
      if (n.type !== 'talk') { expect(shown[i]).toBe(s[i]); return }
      expect(s[i], n.id).toBe('open')                      // Logik: blockiert nie
      expect(shown[i], n.id).toBe(s[i - 1] === 'locked' ? 'locked' : 'open')
    })
    // Neuling: alle Talks liegen hinter gesperrten Szenen → auf der Karte gesperrt.
    PATH.forEach((n, i) => { if (n.type === 'talk' && s[i - 1] === 'locked') expect(shown[i]).toBe('locked') })
    expect(PATH.some((n, i) => n.type === 'talk' && shown[i] === 'locked')).toBe(true)
    // Erledigte Talks bleiben erledigt.
    const i = PATH.findIndex(n => n.type === 'talk')
    const withDone = mapStates(PATH, s.map((x, k) => (k === i ? 'done' : x)))
    expect(withDone[i]).toBe('done')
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

  it('jede Grammatik, die ein Kapitel im Satzbau oder in Lücken verlangt, liegt im Pfad VOR dem Kapitel', () => {
    // Von Hand aus den gap-/build-Schritten abgeleitet (die Daten nennen keine Grammatik).
    const NEEDS = {
      c3: ['g1', 'g2', 'g4', 'g6'], c4: ['g3', 'g4', 'g5', 'g10', 'g24'], c5: ['g3', 'g5', 'g7'], c6: ['g1', 'g4', 'g7', 'g8', 'g9'],
      c7: ['g1', 'g2', 'g8'], c8: ['g4', 'g5', 'g6', 'g25'], c9: ['g3', 'g7', 'g8', 'g24'], c10: ['g3', 'g5', 'g6', 'g24'],
      c11: ['g1', 'g5', 'g9', 'g24'], c12: ['g4', 'g5', 'g7', 'g9'], c13: ['g1', 'g2'], c14: ['g5', 'g9', 'g24'],
      c15: ['g1', 'g5', 'g23'], c16: ['g11'], c17: ['g12'], c18: ['g9', 'g13', 'g24'], c19: ['g9', 'g14', 'g29'],
      c20: ['g15', 'g29'], c21: ['g4', 'g15'], c22: ['g5', 'g13'], c23: ['g7', 'g16'], c24: ['g7', 'g18', 'g19', 'g25'],
      c25: ['g4', 'g9'], c26: ['g20'], c27: ['g21'], c28: ['g7', 'g22'],
    }
    const late = []
    for (const [c, gs] of Object.entries(NEEDS)) for (const g of gs) if (indexOf(g) < 0 || indexOf(g) > indexOf(c)) late.push(`${c} braucht ${g}`)
    expect(late).toEqual([])
    // Umgekehrt: g29 sagt „ましょう kennst du schon“ – das führt c12 ein.
    expect(indexOf('c12')).toBeLessThan(indexOf('g29'))
  })

  it('höchstens zwei Grammatik-Stationen am Stück', () => {
    let run = 0
    for (const n of stations) {
      run = n.type === 'grammar' ? run + 1 : 0
      expect(run, n.id).toBeLessThanOrEqual(2)
    }
  })

  it('zehn Etappen in Reihenfolge; Fuji schließt e7 ab, der Abschied steht am Ende', () => {
    expect(PATH.filter(n => n.world).map(n => n.etappe)).toEqual(STAGES.map(s => s.id))
    const goal = indexOf('fuji')
    expect(PATH[goal - 1].id).toBe('c6')
    expect(PATH[goal + 1].id).toBe('check-e7')
    expect(PATH[goal + 2].etappe).toBe('e8')
    expect(stations.slice(-2).map(n => n.id)).toEqual(['c16', 'check-e10'])
  })

  it('jede Etappe endet mit ihrem optionalen Check', () => {
    expect(stations.filter(n => n.type === 'check')).toHaveLength(STAGES.length)
    PATH.forEach((n, i) => {
      if (!n.world) return
      const end = PATH.findIndex((x, j) => j > i && x.world)
      expect(PATH[(end < 0 ? PATH.length : end) - 1]).toEqual({ type: 'check', id: `check-${n.etappe}`, optional: true })
    })
    expect(pathNodeMeta({ type: 'check', id: 'check-e1' })).toMatchObject({ face: '印', label: 'Etappen-Check: Ankommen', size: 'mid' })
  })

  it('Kana-Lektionen und Kapitel der Haupterzählung behalten ihre Reihenfolge', () => {
    const ids = re => stations.map(n => n.id).filter(id => re.test(id))
    expect(ids(/^h\d+$/)).toEqual(Array.from({ length: 10 }, (_, i) => `h${i + 1}`))
    expect(ids(/^k\d+$/)).toEqual(Array.from({ length: 10 }, (_, i) => `k${i + 1}`))
    const main = list => list.filter(id => /^c\d+$/.test(id) && !['c3', 'c4', 'c5', 'c6'].includes(id))
    expect(main(stations.map(n => n.id))).toEqual(main(SNAPSHOT_2026_12_14))
  })

  it('GRAMMAR_ORDER folgt dem Pfad und enthält jedes Thema genau einmal', () => {
    expect(GRAMMAR_ORDER).toEqual(stations.filter(n => n.type === 'grammar').map(n => n.id))
    expect([...GRAMMAR_ORDER].sort()).toEqual(GRAMMAR.map(g => g.id).sort())
    expect(GRAMMAR_SEQ.every(Boolean)).toBe(true)
  })

  it('jede Welt hat mindestens eine Station', () => {
    PATH.forEach((n, i) => {
      if (n.world) expect(PATH[i + 1] && !PATH[i + 1].world, n.world).toBe(true)
    })
  })
})
