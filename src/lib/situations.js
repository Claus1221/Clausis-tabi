import { PATH } from '../data/path.js'
import { DIALOGS } from '../data/dialogs.js'
import { stationStates, PLAYABLE_STATES } from './path.js'
import { talkForScene, talkGate } from './talk.js'

// ─── Situationen im Üben-Tab: welche Szene ist spielbar? ─────────────────────
// Reine Funktion (kein React). Freigeschaltet wird nach DENSELBEN Pfadzuständen wie
// auf der Reise (lib/path.js: stationStates): eine Szene ist spielbar, wenn ihr
// Pfad-Knoten in PLAYABLE_STATES liegt ('done', 'current', 'open', 'waived').
// Früher galt im Üben-Tab eine eigene Regel (DIALOGS-Reihenfolge + dialogGate) –
// dadurch konnte eine Szene dort offen und auf der Reise gesperrt sein (d6/d7).
//
// → [{ world, sub, scenes: [{ id, node, state, playable, done, talk, talkOpen, talkDone }] }]
// Nur Welten mit mindestens einer Szene, in Pfad-Reihenfolge. Wiederholungs-Szenen
// (review: true, dr1/dr2) laufen wie jede andere Szene mit.
//   talk      freies Gespräch zur Szene (lib/talk.js) oder null
//   talkOpen  talkGate offen (Szene gemeistert) – Key-Prüfung macht die UI
export function situationWorlds(progress, path = PATH) {
  const p = progress || {}
  const states = stationStates(path, p)
  const talksDone = p.completedTalks || []
  const out = []
  let cur = null
  path.forEach((n, i) => {
    if (n.world) { cur = { world: n.world, sub: n.sub, scenes: [] }; out.push(cur); return }
    if (!cur || n.type !== 'dialog') return
    const node = DIALOGS.find(d => d.id === n.id)
    if (!node) return
    const state = states[i]
    const talk = talkForScene(n.id) || null
    cur.scenes.push({
      id: n.id, node, state,
      playable: PLAYABLE_STATES.has(state),
      done: state === 'done',
      talk,
      talkOpen: !!talk && talkGate(talk, p).open,
      talkDone: !!talk && talksDone.includes(talk.id),
    })
  })
  return out.filter(w => w.scenes.length)
}
