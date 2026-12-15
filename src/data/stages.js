// ─── Die zehn Etappen der Reise ──────────────────────────────────────────────
// Jede Etappe ist eine Alltagssituation. Welche Stationen dazugehören, steht in
// data/path.js (Überschrift mit etappe: 'eX'); hier stehen nur die Stammdaten.
//   place          Ortskanji (= world der Überschrift)
//   title          deutscher Titel (= sub der Überschrift)
//   emoji          Name aus components/ui.jsx: Emoji
//   theme          Kulisse (lib/scene.jsx: SCENE_THEME_NAMES, = theme der Überschrift)
//   canDo          Kann-Satz für Mein Japanisch („Ich kann …“)
//   canDoJp        Beispielsatz dazu. KEIN neuer Text: immer das jp eines Kernsatzes aus
//   canDoSentence  data/sentences.js – gesprochen wird über dessen ID (lib/sentences.js:
//                  sentenceSay), damit die vorhandene Studio-Aufnahme trifft.
//   x, y           Position 0–100 auf der Übersichtskarte (components/reise/JourneyOverview.jsx).
//                  Stilisiert, nicht geografisch genau: so verteilt, dass sich Stempel, Titel und
//                  Route auf 360 px nicht überlappen (geprüft in lib/overview.test.js)
// IDs nicht umbenennen: etappeStatus im Lernstand nutzt sie als Schlüssel.
// Konsistenz mit PATH und sentences.js prüft data/stages.test.js.
export const STAGES = [
  { id: 'e1', place: '成田', title: 'Ankommen', emoji: 'airplane', theme: 'country', canDo: 'Ich kann mich vorstellen und sagen, woher ich komme.', canDoJp: 'ドイツからです。', canDoSentence: 'gruss-herkunft', x: 87, y: 54 },
  { id: 'e2', place: '新宿', title: 'Hotel & Tokyo', emoji: 'hotel', theme: 'city', canDo: 'Ich kann mit dem Taxi zum Hotel fahren und einchecken.', canDoJp: 'ホテルまで おねがいします。', canDoSentence: 'taxi-hotel', x: 66, y: 46 },
  { id: 'e3', place: '食堂', title: 'Essen gehen', emoji: 'restaurant', theme: 'city', canDo: 'Ich kann im Restaurant bestellen und um die Rechnung bitten.', canDoJp: 'おかいけい おねがいします。', canDoSentence: 'restaurant-rechnung', x: 85, y: 32 },
  { id: 'e4', place: '駅', title: 'Unterwegs', emoji: 'metro', theme: 'city', canDo: 'Ich kann eine Fahrkarte kaufen und nach dem Weg fragen.', canDoJp: 'すみません、えきは どこですか？', canDoSentence: 'weg-bahnhof', x: 66, y: 19 },
  { id: 'e5', place: '浅草', title: 'Sehenswürdiges', emoji: 'torii', theme: 'garden', canDo: 'Ich kann etwas vorschlagen und sagen, wo etwas liegt.', canDoJp: '寺を見ましょう。', canDoSentence: 'tempel-anschauen', x: 42, y: 13 },
  { id: 'e6', place: 'コンビニ', title: 'Zahlen & Einkaufen', emoji: 'onigiri', theme: 'city', canDo: 'Ich kann nach dem Preis fragen und einkaufen.', canDoJp: 'これは いくらですか？', canDoSentence: 'laden-was-kostet-das', x: 41, y: 33 },
  { id: 'e7', place: '富士', title: 'Ausflug zum Fuji', emoji: 'fuji', theme: 'mountain', canDo: 'Ich kann beschreiben, was ich in der Natur sehe.', canDoJp: '山が高いです。', canDoSentence: 'berg-ist-hoch', x: 30, y: 54 },
  { id: 'e8', place: '友達', title: 'Mit Yuki unterwegs', emoji: 'friends', theme: 'garden', canDo: 'Ich kann von mir erzählen und mich verabreden.', canDoJp: '明日公園へ行きましょう。', canDoSentence: 'morgen-park', x: 17, y: 74 },
  { id: 'e9', place: '祭り', title: 'Das Sommerfest', emoji: 'fireworks', theme: 'garden', canDo: 'Ich kann jemanden einladen und sagen, was ich mag.', canDoJp: 'いっしょに歌いませんか。', canDoSentence: 'zusammen-singen', x: 45, y: 82 },
  { id: 'e10', place: '空港', title: 'Abschied', emoji: 'airport', theme: 'country', canDo: 'Ich kann um Hilfe bitten und mich verabschieden.', canDoJp: 'みちに まよいました。', canDoSentence: 'hilfe-verlaufen', x: 82, y: 77 },
]
export const STAGE_BY_ID = Object.fromEntries(STAGES.map(s => [s.id, s]))
