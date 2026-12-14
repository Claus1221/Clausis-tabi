// Regeln einer Wiederholungssitzung als reine Funktionen (kein React) – die
// japanische Fassung von src/ne/lib/reviewQueue.js (bewusst eine Kopie statt
// eines geteilten Kerns, damit der Nepali-Zweig unberührt bleibt). Zustand ist
// unveränderlich:
//   queue   – Arbeits-Warteschlange, vorn die aktuelle Karte
//   pending – beim Start fällige Karten, die noch NICHT bewertet wurden
//   rated   – Karten, deren Bewertung in den Plan ging (Reihenfolge der Bewertung)
//   total   – Karten im Stapel (wächst mit addCards, nicht mit „Nochmal“)
//   passed / lapses / repeats – Zähler für Anzeige und Abschluss
//
// Regeln:
//   • „Nochmal“ (Qualität < 3) legt die Karte ans Ende – sie kommt in dieser Sitzung wieder.
//   • In den Plan (reviewCard) geht jede Karte höchstens EINMAL je Sitzung, mit ihrer
//     ERSTEN Bewertung: Vergessenes ist dann in ein paar Stunden wieder dran; das
//     spätere Bestehen in derselben Sitzung schiebt es nicht weit weg.
//   • Nur Karten, die beim Start (bzw. beim Nachlegen) fällig waren, werden bewertet –
//     freies Üben bringt den Plan nicht durcheinander.
//   • Die Sitzung endet, wenn die Warteschlange leer ist; addCards legt nach („10 weitere“).

export function startSession(deck, dueKeys) {
  const queue = [...new Set(deck)]
  const due = new Set(dueKeys)
  return { queue, pending: queue.filter(k => due.has(k)), rated: [], total: queue.length, passed: 0, lapses: 0, repeats: [] }
}

export const currentCard = s => s.queue[0]
export const isFinished = s => s.queue.length === 0

// → { state, review }; review = { key, quality } für reviewCard oder null.
export function rateCard(s, quality) {
  if (isFinished(s)) return { state: s, review: null }
  const key = s.queue[0]
  const first = s.pending.includes(key)
  const review = first ? { key, quality } : null
  const pending = first ? s.pending.filter(k => k !== key) : s.pending
  const rated = first ? [...s.rated, key] : s.rated
  if (quality < 3) {
    return {
      review,
      state: {
        ...s, pending, rated,
        queue: [...s.queue.slice(1), key],
        lapses: s.lapses + 1,
        repeats: s.repeats.includes(key) ? s.repeats : [...s.repeats, key],
      },
    }
  }
  return { review, state: { ...s, pending, rated, queue: s.queue.slice(1), passed: s.passed + 1 } }
}

// Weitere Karten anhängen (z. B. „10 weitere“ nach dem Tagespensum). Karten, die
// schon in der Warteschlange stehen oder in dieser Sitzung bewertet wurden,
// kommen nicht doppelt.
export function addCards(s, keys, dueKeys) {
  const taken = new Set([...s.queue, ...s.rated])
  const fresh = [...new Set(keys)].filter(k => !taken.has(k))
  const due = new Set(dueKeys)
  return {
    ...s,
    queue: [...s.queue, ...fresh],
    pending: [...s.pending, ...fresh.filter(k => due.has(k))],
    total: s.total + fresh.length,
  }
}
