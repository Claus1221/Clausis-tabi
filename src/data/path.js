// ─── Reise: der durchgehende Lernpfad (roter Faden) ──────────────────────────
// EIN geordneter Pfad bündelt Kana, Wörter, Grammatik, Kapitel und Szenen in zehn
// Etappen – jede eine Alltagssituation der Reise (Stammdaten: data/stages.js). Jede
// Station startet die passende, bereits vorhandene Lektion. Neue Schrift kommt als
// Trittstein zwischen den Inhalten, Grammatik höchstens zweimal am Stück und immer vor
// dem Kapitel bzw. der Szene, die sie braucht (geprüft in data/path.test.js).
//
// Überschrift: { world, sub, theme, etappe } – world/sub = Ort und Titel der Etappe,
// etappe = ID in data/stages.js, theme = Kulisse (lib/scene.jsx: SCENE_THEME_NAMES:
// country | mountain | city | garden). Station: { type, id } mit type 'kana' | 'word' |
// 'grammar' | 'chapter' | 'dialog' | 'talk' | 'goal' | 'check' (optional: true = blockiert nie).
// 'talk' = freies KI-Gespräch direkt nach seiner Szene (ID wie in data/talks.js,
// 't-<Szenen-ID>'), immer optional: Es braucht einen eigenen API-Key und zählt weder zum
// Stand noch als Hauptstation (lib/path.js, lib/today.js).
// 'check' = Etappen-Check (ID 'check-<Etappe>'), letzter Knoten jeder Etappe, ebenfalls
// immer optional: Er bringt den Stempel, blockiert die Reise aber nie (lib/stageCheck.js).
//
// IDs NIE umbenennen oder löschen – der Lernstand hängt an ihnen (Schnappschuss in
// path.test.js). Umsortieren ist erlaubt: was vor den bisherigen Stand rückt, wird
// 'open' (nachholbar, „NEU“) und zählt nicht gegen Ziel, Stempel und Zähler
// (lib/path.js: isWaivedNode).

// Stationen, die vor der Neuordnung (Stufe 10) VOR der Ankunft in Tokyo (c7) lagen und
// jetzt anders verteilt sind. Wer sie damals schon erledigt hat, ist deshalb
// noch nicht an den Etappen davor vorbei: Solche Stationen bestimmen den Stand nicht
// (anchor: false, lib/path.js: furthestDoneIndex) – sonst übersprünge jemand, der auf dem
// Gipfel war und c7 vor sich hatte, das ganze Tokyo (und wer nach c2 aufgehört hat, die
// Basis-Grammatik g2, g1, g8, die jetzt davor steht). Für Neue ändert das nichts: Wer der
// Reihe nach spielt, hat vor jeder dieser Stationen ohnehin alles erledigt.
const NO_ANCHOR = new Set([
  'h4', 'h5', 'h6', 'h7', 'h8', 'h9', 'h10',
  'k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9', 'k10',
  'wb1', 'wb2', 'wb3', 'wb4',
  'g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10',
  'c2', 'c3', 'c4', 'c5', 'c6',
])

export const PATH = [
  { world: '成田', sub: 'Ankommen', theme: 'country', etappe: 'e1' },
  { type: 'kana', id: 'h1' },
  { type: 'kana', id: 'h2' },
  { type: 'kana', id: 'h3' },
  // Kleine Zeichen & Striche (゛ ゜ ゃ っ ー) – vor c1, das schon でんしゃ und きっぷ bringt.
  { type: 'kana', id: 'hx1' },
  { type: 'chapter', id: 'c1' },
  { type: 'grammar', id: 'g2' },
  { type: 'grammar', id: 'g1' },
  { type: 'kana', id: 'h4' },
  { type: 'grammar', id: 'g8' },
  { type: 'dialog', id: 'd1' },
  { type: 'talk', id: 't-d1', optional: true },
  { type: 'check', id: 'check-e1', optional: true },
  { world: '新宿', sub: 'Hotel & Tokyo', theme: 'city', etappe: 'e2' },
  { type: 'kana', id: 'h5' },
  { type: 'kana', id: 'h6' },
  { type: 'kana', id: 'h7' },
  { type: 'chapter', id: 'c2' },
  { type: 'grammar', id: 'g6' },
  { type: 'grammar', id: 'g3' },
  { type: 'kana', id: 'h8' },
  { type: 'kana', id: 'h9' },
  { type: 'kana', id: 'h10' },
  // Tiere schon hier: 魚 (c8, Restaurant) und 猫 (g9, g24, c14) kommen weit vor dem Ausflug
  { type: 'word', id: 'wb2' },
  { type: 'chapter', id: 'c7' },
  { type: 'grammar', id: 'g4' },
  { type: 'dialog', id: 'd2' },
  { type: 'talk', id: 't-d2', optional: true },
  { type: 'dialog', id: 'd3' },
  { type: 'talk', id: 't-d3', optional: true },
  { type: 'dialog', id: 'dr1' },
  { type: 'check', id: 'check-e2', optional: true },
  { world: '食堂', sub: 'Essen gehen', theme: 'city', etappe: 'e3' },
  { type: 'kana', id: 'k1' },
  { type: 'kana', id: 'k2' },
  { type: 'word', id: 'wb4' },
  // c8 braucht で und 〜たい, d5 braucht で (ホットで)
  { type: 'grammar', id: 'g5' },
  { type: 'grammar', id: 'g25' },
  { type: 'chapter', id: 'c8' },
  { type: 'dialog', id: 'd4' },
  { type: 'talk', id: 't-d4', optional: true },
  { type: 'kana', id: 'k3' },
  // c9 braucht Adjektive (大きい店) und あります
  { type: 'grammar', id: 'g7' },
  { type: 'grammar', id: 'g24' },
  { type: 'chapter', id: 'c9' },
  { type: 'dialog', id: 'd5' },
  { type: 'talk', id: 't-d5', optional: true },
  { type: 'dialog', id: 'dr2' },
  { type: 'check', id: 'check-e3', optional: true },
  { world: '駅', sub: 'Unterwegs', theme: 'city', etappe: 'e4' },
  { type: 'kana', id: 'k4' },
  { type: 'kana', id: 'k5' },
  { type: 'chapter', id: 'c10' },
  // Schilder am Bahnhof (改札, 乗り換え …) – direkt vor dem Fahrkartenkauf
  { type: 'word', id: 'wb11' },
  { type: 'dialog', id: 'd7' },
  { type: 'talk', id: 't-d7', optional: true },
  // c11 braucht の (店の中)
  { type: 'grammar', id: 'g9' },
  { type: 'chapter', id: 'c11' },
  { type: 'dialog', id: 'd6' },
  { type: 'talk', id: 't-d6', optional: true },
  { type: 'grammar', id: 'g11' },
  { type: 'check', id: 'check-e4', optional: true },
  { world: '浅草', sub: 'Sehenswürdiges', theme: 'garden', etappe: 'e5' },
  { type: 'kana', id: 'k6' },
  { type: 'kana', id: 'k7' },
  // c12 führt 〜ましょう ein, g29 (〜ましょうか) baut darauf auf
  { type: 'chapter', id: 'c12' },
  { type: 'grammar', id: 'g29' },
  { type: 'grammar', id: 'g26' },
  { type: 'chapter', id: 'c13' },
  // Schilder an der Tür (営業中, 禁煙 …) – vor den Verboten (g27)
  { type: 'word', id: 'wb12' },
  { type: 'grammar', id: 'g27' },
  { type: 'chapter', id: 'c14' },
  { type: 'check', id: 'check-e5', optional: true },
  { world: 'コンビニ', sub: 'Zahlen & Einkaufen', theme: 'city', etappe: 'e6' },
  { type: 'kana', id: 'k8' },
  { type: 'word', id: 'wb5' },
  { type: 'word', id: 'wb6' },
  { type: 'word', id: 'wb7' },
  { type: 'word', id: 'wb10' },
  { type: 'grammar', id: 'g23' },
  { type: 'chapter', id: 'c15' },
  { type: 'dialog', id: 'd8' },
  { type: 'talk', id: 't-d8', optional: true },
  { type: 'check', id: 'check-e6', optional: true },
  { world: '富士', sub: 'Ausflug zum Fuji', theme: 'mountain', etappe: 'e7' },
  { type: 'kana', id: 'k9' },
  { type: 'kana', id: 'k10' },
  { type: 'word', id: 'wb1' },
  { type: 'chapter', id: 'c3' },
  // c4 baut den ersten Satz mit Subjekt, Objekt und Verb (猫が魚を見ます)
  { type: 'grammar', id: 'g10' },
  { type: 'chapter', id: 'c4' },
  { type: 'word', id: 'wb3' },
  { type: 'chapter', id: 'c5' },
  { type: 'chapter', id: 'c6' },
  { type: 'goal', id: 'fuji' },
  { type: 'check', id: 'check-e7', optional: true },
  { world: '友達', sub: 'Mit Yuki unterwegs', theme: 'garden', etappe: 'e8' },
  { type: 'grammar', id: 'g12' },
  { type: 'chapter', id: 'c17' },
  { type: 'grammar', id: 'g13' },
  { type: 'chapter', id: 'c18' },
  { type: 'word', id: 'wb8' },
  // d10 spricht übers Wetter (今日は暑いです aus wb8)
  { type: 'dialog', id: 'd10' },
  { type: 'talk', id: 't-d10', optional: true },
  { type: 'word', id: 'wb9' },
  { type: 'grammar', id: 'g14' },
  { type: 'chapter', id: 'c19' },
  { type: 'grammar', id: 'g15' },
  { type: 'chapter', id: 'c20' },
  { type: 'chapter', id: 'c21' },
  { type: 'chapter', id: 'c22' },
  // d11 braucht Uhrzeit (g15) und 〜ましょう; Yukis 〜ませんか ist hier nur Vorschau auf g20
  { type: 'dialog', id: 'd11' },
  { type: 'talk', id: 't-d11', optional: true },
  { type: 'check', id: 'check-e8', optional: true },
  { world: '祭り', sub: 'Das Sommerfest', theme: 'garden', etappe: 'e9' },
  { type: 'grammar', id: 'g16' },
  { type: 'grammar', id: 'g17' },
  { type: 'chapter', id: 'c23' },
  // c24 fragt 何色 – Fragewörter davor
  { type: 'grammar', id: 'g18' },
  { type: 'grammar', id: 'g19' },
  { type: 'chapter', id: 'c24' },
  { type: 'chapter', id: 'c25' },
  { type: 'grammar', id: 'g28' },
  { type: 'grammar', id: 'g20' },
  { type: 'chapter', id: 'c26' },
  { type: 'grammar', id: 'g21' },
  { type: 'chapter', id: 'c27' },
  { type: 'grammar', id: 'g30' },
  { type: 'grammar', id: 'g22' },
  // d12 vor c28: c28 ist schon der letzte volle Tag, das Fest lag davor (braucht より aus g22)
  { type: 'dialog', id: 'd12' },
  { type: 'talk', id: 't-d12', optional: true },
  { type: 'chapter', id: 'c28' },
  { type: 'check', id: 'check-e9', optional: true },
  { world: '空港', sub: 'Abschied', theme: 'country', etappe: 'e10' },
  { type: 'grammar', id: 'g31' },
  { type: 'dialog', id: 'd9' },
  { type: 'talk', id: 't-d9', optional: true },
  { type: 'chapter', id: 'c16' },
  { type: 'check', id: 'check-e10', optional: true },
].map(n => (n.type && NO_ANCHOR.has(n.id) ? { ...n, anchor: false } : n))
