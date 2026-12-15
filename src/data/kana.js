import { KANA_STROKES } from '../kanaStrokes.js'

// ─── Kana-Daten: echte Strichpfade (KanjiVG, CC BY-SA) + Merkhilfen ───────────
// Jede Merkhilfe verbindet die FORM mit dem LAUT (Eselsbrücke), nicht nur mit
// der Geometrie. Verwechslungspaare (シ/ツ, ソ/ン, る/ろ, ね/れ/わ) grenzen sich
// gegenseitig ab.
const TIPS = {
  // Hiragana
  あ: 'Ein Apfel mit Stiel und Antenne – „a" wie Apfel',
  い: 'Zwei kurze Striche – ein doppeltes „i": „ii!"',
  う: 'Gesicht von der Seite, Mund gespitzt: „u"',
  え: 'Ein flotter Vogel im Lauf – „e" wie Ente',
  お: 'Fast wie あ – aber mit Schleife extra: „o"',
  か: 'Ein Karate-Tritt – „ka"!',
  き: 'Ein Schlüssel – „ki" wie engl. „key"',
  く: 'Ein offener Schnabel – „ku" wie Kuckuck',
  け: 'Pfosten und Kegel nebeneinander – „ke" wie Kegelbahn',
  こ: 'Zwei Koi-Fische übereinander – „ko" wie Koi',
  さ: 'Eine Samurai-Klinge mit Griff – „sa"',
  し: 'Ein Skischwung im Schnee – „shi" wie Ski',
  す: 'Ein Strudel, der nach unten zieht – „su" wie Sog',
  せ: 'Mast mit Querbalken – „se" wie Segelboot',
  そ: 'Ein Zickzack-Blitz – „so ein Blitz!"',
  た: 'Sieht aus wie „t" + „a" – tadaa: „ta"!',
  ち: 'Ein Küken mit Schnabel oben – piept „tschi-tschi" (chi)',
  つ: 'Eine große Welle – „tsu" wie Tsunami',
  て: 'Ein „T" mit schwungvollem Fuß – „te"',
  と: 'Ein Riegel am Tor – „to" wie Tor',
  な: 'Kreuz und Knoten: eine Nonne betet – „na"',
  に: 'Senkrechte + ZWEI Striche – „ni" heißt zwei!',
  ぬ: 'Nudeln mit Schleife auf der Gabel – „nu" wie Nudel',
  ね: 'Katze mit eingerolltem Schwanz – „ne" wie ねこ (Katze)',
  の: 'Der Schwung im Verbotsschild – „no!"',
  は: 'Ein „H" mit Ballon – lach „ha!"',
  ひ: 'Ein breites Grinsen – „hihi!"',
  ふ: 'Puste-Wölkchen in vier Teilen – blas „fu!"',
  へ: 'Ein flacher Hügel – „he" wie Heuhaufen',
  ほ: 'Wie は, mit Dach obendrauf – „ho ho ho!"',
  ま: 'Zwei Querstriche + Schleife: Mama winkt – „ma"',
  み: 'Wollknäuel mit Faden – „mi" für die Miezekatze',
  む: 'Eine Kuh von vorn – „muh!" (mu)',
  め: 'め heißt Auge (目): Schleife = Auge mit Wimper – „me"',
  も: 'Angelhaken mit zwei Ködern – „mo"',
  や: 'Ein Jak mit gebogenem Horn – „ya" wie Jak',
  ゆ: 'Das Zeichen am Badehaus-Vorhang (Onsen) – „yu"',
  よ: 'Ein Jo-Jo an der Schnur – „yo"',
  ら: 'Ein Radio mit Antenne oben – „ra"',
  り: 'Zwei Reishalme nebeneinander – „ri" wie Reis',
  る: 'Wie ろ, aber MIT Ring am Ende – „ru" hat den Ring',
  れ: 'Wie ね ohne Kringel – die Katze rennt weg: „re"',
  ろ: 'Wie る, aber OHNE Ring – „ro"',
  わ: 'Wie れ, rechts aber rund wie eine Welle – „wa"',
  を: 'Tänzer mit Schwung – als Partikel nur „o" gesprochen',
  ん: 'Ein geschwungenes „n" – das einzige Kana ohne Vokal',
  // Katakana
  ア: 'Eine Axt mit kurzem Stiel – „a" wie Axt',
  イ: 'Ein schräger Ast am Stamm – „i"',
  ウ: 'Wie う mit Dach – dasselbe „u" mit Helm',
  エ: 'Ein Stahlträger (Doppel-T) – „e" wie Eisen',
  オ: 'Ein Dirigent holt aus – „o" wie Orchester',
  カ: 'Fast wie か – derselbe Karate-Tritt „ka"',
  キ: 'Wie き ohne Bogen – derselbe Schlüssel „ki"',
  ク: 'Schnabel mit Deckel – wieder „ku" wie Kuckuck',
  ケ: 'Wie ク mit Querbalken – „ke"',
  コ: 'Offene Schachtel von der Seite – „ko" wie Karton',
  サ: 'Zwei Stängel im Beet – „sa" wie Saat',
  シ: 'Zwei LIEGENDE Tropfen, Schwung von unten – „shi" (vgl. ツ)',
  ス: 'Ein Zelt mit Stützbein – „su" wie Stütze',
  セ: 'Wie せ vereinfacht – dasselbe „se"',
  ソ: 'EIN stehender Tropfen, Strich von oben – „so" (vgl. ン)',
  タ: 'Wie ク mit Strich im Bauch – „ta"',
  チ: 'Wie ein gekipptes „f" mit Hut – „tschi" (chi)',
  ツ: 'Zwei STEHENDE Tropfen, Schwung von oben – „tsu" (vgl. シ)',
  テ: 'Ein Tisch mit einem Bein – „te" wie Tisch',
  ト: 'Baumstamm mit Ast – „to" wie Totempfahl',
  ナ: 'Ein Pluszeichen mit langem Bein – „na"',
  ニ: 'ZWEI Striche – „ni" heißt zwei (Kanji 二)!',
  ヌ: 'Wie ク mit Gabel drin – Nudeln aufgespießt: „nu"',
  ネ: 'Ein kleiner Nadelbaum – „ne" wie Nadel',
  ノ: 'Nur EIN Schrägstrich – „no"',
  ハ: 'Zwei auseinanderfallende Striche – lach „ha!"',
  ヒ: 'Ein Hockeyschläger trifft den Puck – „hi"!',
  フ: 'Eine Fahne im Wind – „fu" wie Fahne',
  ヘ: 'Genau wie へ – derselbe Hügel „he"',
  ホ: 'Ein Baum mit zwei Stützen – „ho" wie Holz',
  マ: 'Ein Wimpel am Mast – „ma" wie Mast',
  ミ: 'DREI schräge Striche – みっつ heißt drei: „mi"',
  ム: 'Ein Kuhhorn als Dreieck – wieder „muh!" (mu)',
  メ: 'Ein X mit langem Bein – ein Messer-Schnitt: „me"',
  モ: 'Wie も ohne Angelhaken-Bogen – dasselbe „mo"',
  ヤ: 'Wie や vereinfacht – dasselbe „ya"',
  ユ: 'Ein eckiges „U" mit Bodenleiste – „yu"',
  ヨ: 'Ein „E" rückwärts – ruf von hinten „yo!"',
  ラ: 'Eine Fahne mit Deckel drüber – „ra"',
  リ: 'Fast wie り – dieselben Reishalme „ri"',
  ル: 'Zwei Beine, rechts mit Aufschwung – „ru"',
  レ: 'Ein Abhak-Häkchen – „re" wie richtig ✓',
  ロ: 'Ein Kästchen – das Kanji 口 (Mund): „ro"',
  ワ: 'Ein breites Dach wie eine umgedrehte Wanne – „wa"',
  ヲ: 'Wie フ mit Querstrich – selten, gesprochen „o"',
  ン: 'EIN liegender Tropfen, Schwung von unten – „n" (vgl. ソ)',
}

// char → { romaji, strokes, tip }  (strokes aus kanaStrokes.js, 109×109-Raster)
export const KANA_DATA = Object.fromEntries(
  Object.entries(KANA_STROKES).map(([ch, v]) => [ch, { ...v, tip: TIPS[ch] }]),
)

// Lektionen = Gojūon-Zeilen, erst Hiragana, dann Katakana.
export const HIRA_ROWS = [
  ['あ','い','う','え','お'], ['か','き','く','け','こ'], ['さ','し','す','せ','そ'],
  ['た','ち','つ','て','と'], ['な','に','ぬ','ね','の'], ['は','ひ','ふ','へ','ほ'],
  ['ま','み','む','め','も'], ['や','ゆ','よ'], ['ら','り','る','れ','ろ'], ['わ','を','ん'],
]
export const KATA_ROWS = [
  ['ア','イ','ウ','エ','オ'], ['カ','キ','ク','ケ','コ'], ['サ','シ','ス','セ','ソ'],
  ['タ','チ','ツ','テ','ト'], ['ナ','ニ','ヌ','ネ','ノ'], ['ハ','ヒ','フ','ヘ','ホ'],
  ['マ','ミ','ム','メ','モ'], ['ヤ','ユ','ヨ'], ['ラ','リ','ル','レ','ロ'], ['ワ','ヲ','ン'],
]
// ─── Wörter je Lektion (Lektionsquiz: Kana über Wörter lesen) ─────────────────
// 4–6 echte, gebräuchliche Wörter je Lektion, die NUR Zeichen dieser und der früheren
// Lektionen derselben Schrift nutzen (Reihenfolge wie im Reise-Pfad). Ab hx1 gelten
// auch ゛/゜, die kleinen Zeichen (ゃ ゅ ょ っ …) und der Strich ー als bekannt – nur die
// Grundzeichen müssen dann gelernt sein (Datentest: lib/kanaQuiz.test.js). Möglichst
// Wörter, die es in der App schon gibt (gleiche Kana-Schreibweise → schon vertont).
// Katakana laufen über Lehnwörter; die Vokal-Reihe allein bildet kaum echte Wörter,
// k1 ist deshalb knapp.
// emoji: Bild zur Bedeutung im Quiz „Wort lesen → Bedeutung“.
const LESSON_WORDS = {
  h1: [
    { kana: 'いえ', de: 'Haus', emoji: '🏠' },
    { kana: 'うえ', de: 'oben', emoji: '⬆️' },
    { kana: 'あお', de: 'Blau', emoji: '🔵' },
    { kana: 'あい', de: 'Liebe', emoji: '❤️' },
    { kana: 'いいえ', de: 'nein', emoji: '🙅' },
  ],
  h2: [
    { kana: 'えき', de: 'Bahnhof', emoji: '🚉' },
    { kana: 'いけ', de: 'Teich', emoji: '🪷' },
    { kana: 'き', de: 'Baum', emoji: '🌳' },
    { kana: 'かお', de: 'Gesicht', emoji: '😊' },
    { kana: 'あき', de: 'Herbst', emoji: '🍂' },
    { kana: 'こえ', de: 'Stimme', emoji: '🗣️' },
  ],
  h3: [
    { kana: 'あさ', de: 'Morgen (früh)', emoji: '🌅' },
    { kana: 'いし', de: 'Stein', emoji: '🪨' },
    { kana: 'うし', de: 'Kuh / Rind', emoji: '🐄' },
    { kana: 'しか', de: 'Hirsch / Reh', emoji: '🦌' },
    { kana: 'すし', de: 'Sushi', emoji: '🍣' },
    { kana: 'かさ', de: 'Regenschirm', emoji: '☂️' },
  ],
  h4: [
    { kana: 'つき', de: 'Mond', emoji: '🌙' },
    { kana: 'くち', de: 'Mund', emoji: '👄' },
    { kana: 'て', de: 'Hand', emoji: '✋' },
    { kana: 'した', de: 'unten', emoji: '⬇️' },
    { kana: 'あした', de: 'morgen (Tag)', emoji: '📅' },
    { kana: 'ちかてつ', de: 'U-Bahn', emoji: '🚇' },
  ],
  h5: [
    { kana: 'いぬ', de: 'Hund', emoji: '🐕' },
    { kana: 'ねこ', de: 'Katze', emoji: '🐈' },
    { kana: 'さかな', de: 'Fisch', emoji: '🐟' },
    { kana: 'にく', de: 'Fleisch', emoji: '🍖' },
    { kana: 'おかね', de: 'Geld', emoji: '💴' },
  ],
  h6: [
    { kana: 'はな', de: 'Blume', emoji: '🌸' },
    { kana: 'ほし', de: 'Stern', emoji: '⭐' },
    { kana: 'ひと', de: 'Mensch', emoji: '🧑' },
    { kana: 'ひこうき', de: 'Flugzeug', emoji: '✈️' },
    { kana: 'はなび', de: 'Feuerwerk', emoji: '🎆' },
  ],
  h7: [
    { kana: 'うま', de: 'Pferd', emoji: '🐎' },
    { kana: 'みみ', de: 'Ohr', emoji: '👂' },
    { kana: 'むし', de: 'Insekt / Käfer', emoji: '🐛' },
    { kana: 'みせ', de: 'Laden', emoji: '🏪' },
    { kana: 'くも', de: 'Wolke', emoji: '☁️' },
    { kana: 'あめ', de: 'Regen', emoji: '🌧️' },
  ],
  h8: [
    { kana: 'やま', de: 'Berg', emoji: '⛰️' },
    { kana: 'ゆき', de: 'Schnee', emoji: '❄️' },
    { kana: 'やさい', de: 'Gemüse', emoji: '🥬' },
    { kana: 'おみやげ', de: 'Souvenir', emoji: '🎁' },
    { kana: 'やすい', de: 'günstig', emoji: '🏷️' },
  ],
  h9: [
    { kana: 'くるま', de: 'Auto', emoji: '🚗' },
    { kana: 'とり', de: 'Vogel', emoji: '🐦' },
    { kana: 'もり', de: 'Wald', emoji: '🌲' },
    { kana: 'いろ', de: 'Farbe', emoji: '🎨' },
    { kana: 'よる', de: 'Nacht / Abend', emoji: '🌃' },
    { kana: 'てら', de: 'Tempel', emoji: '🛕' },
  ],
  h10: [
    { kana: 'かわ', de: 'Fluss', emoji: '🏞️' },
    { kana: 'にわ', de: 'Garten', emoji: '🌷' },
    { kana: 'ほん', de: 'Buch', emoji: '📖' },
    { kana: 'にほん', de: 'Japan', emoji: '🗾' },
    { kana: 'わたし', de: 'ich', emoji: '🙋' },
    { kana: 'ごはん', de: 'Reis / Essen', emoji: '🍚' },
  ],
  // k1 (アイウエオ) bewusst ohne Wortliste: Aus den fünf Vokalen allein gibt es kein
  // gebräuchliches Katakana-Wort (nur Exoten wie アイアイ). Das Quiz fragt dort die Zeichen
  // ab (screens/players.jsx: QuizStep); ab k2 kommen Wörter.
  k2: [
    { kana: 'ケーキ', de: 'Kuchen', emoji: '🍰' },
    { kana: 'ココア', de: 'Kakao (Getränk)', emoji: '☕' },
    { kana: 'キウイ', de: 'Kiwi', emoji: '🥝' },
    { kana: 'オーケー', de: 'okay', emoji: '👌' },
    { kana: 'イカ', de: 'Tintenfisch', emoji: '🦑' },
  ],
  k3: [
    { kana: 'アイス', de: 'Eis (Speiseeis)', emoji: '🍦' },
    { kana: 'スキー', de: 'Ski', emoji: '⛷️' },
    { kana: 'ソース', de: 'Soße', emoji: '🥫' },
    { kana: 'サイズ', de: 'Größe', emoji: '📏' },
    { kana: 'スイカ', de: 'Wassermelone', emoji: '🍉' },
  ],
  k4: [
    { kana: 'タクシー', de: 'Taxi', emoji: '🚕' },
    { kana: 'テスト', de: 'Test / Prüfung', emoji: '📝' },
    { kana: 'チケット', de: 'Ticket', emoji: '🎫' },
    { kana: 'スーツ', de: 'Anzug', emoji: '🕴️' },
    { kana: 'トースト', de: 'Toast', emoji: '🍞' },
    { kana: 'ギター', de: 'Gitarre', emoji: '🎸' },
  ],
  k5: [
    { kana: 'テニス', de: 'Tennis', emoji: '🎾' },
    { kana: 'ノート', de: 'Heft', emoji: '📓' },
    { kana: 'ネクタイ', de: 'Krawatte', emoji: '👔' },
    { kana: 'カヌー', de: 'Kanu', emoji: '🛶' },
    { kana: 'サウナ', de: 'Sauna', emoji: '🧖' },
    { kana: 'ドーナツ', de: 'Donut', emoji: '🍩' },
  ],
  k6: [
    { kana: 'バス', de: 'Bus', emoji: '🚌' },
    { kana: 'バナナ', de: 'Banane', emoji: '🍌' },
    { kana: 'コーヒー', de: 'Kaffee', emoji: '☕' },
    { kana: 'ピアノ', de: 'Klavier', emoji: '🎹' },
    { kana: 'パスタ', de: 'Pasta', emoji: '🍝' },
    { kana: 'ハート', de: 'Herz (Symbol)', emoji: '💗' },
  ],
  k7: [
    { kana: 'ゲーム', de: 'Spiel (Videospiel)', emoji: '🎮' },
    { kana: 'トマト', de: 'Tomate', emoji: '🍅' },
    { kana: 'マスク', de: 'Maske', emoji: '😷' },
    { kana: 'メモ', de: 'Notiz', emoji: '🗒️' },
    { kana: 'ハム', de: 'Schinken', emoji: '🥓' },
  ],
  k8: [
    { kana: 'タイヤ', de: 'Reifen', emoji: '🛞' },
    { kana: 'ヨット', de: 'Segelboot', emoji: '⛵' },
    { kana: 'ヨーヨー', de: 'Jo-Jo', emoji: '🪀' },
    { kana: 'ヤギ', de: 'Ziege', emoji: '🐐' },
    { kana: 'ユニホーム', de: 'Trikot / Uniform', emoji: '🎽' },
    { kana: 'メニュー', de: 'Speisekarte', emoji: '📜' },
  ],
  k9: [
    { kana: 'ホテル', de: 'Hotel', emoji: '🏨' },
    { kana: 'カメラ', de: 'Kamera', emoji: '📷' },
    { kana: 'トイレ', de: 'Toilette', emoji: '🚻' },
    { kana: 'ビール', de: 'Bier', emoji: '🍺' },
    { kana: 'テレビ', de: 'Fernseher', emoji: '📺' },
    { kana: 'アイスクリーム', de: 'Eiscreme', emoji: '🍨', near: ['アイス'] },
  ],
  k10: [
    { kana: 'パン', de: 'Brot', emoji: '🍞' },
    { kana: 'レストラン', de: 'Restaurant', emoji: '🍽️' },
    { kana: 'ラーメン', de: 'Ramen (Nudelsuppe)', emoji: '🍜' },
    { kana: 'ワイン', de: 'Wein', emoji: '🍷' },
    { kana: 'レモン', de: 'Zitrone', emoji: '🍋' },
    { kana: 'ペン', de: 'Stift', emoji: '🖊️' },
  ],
}

// Die 20 Gojūon-Lektionen. NUR sie liefern Einzel-Kana-Karten (kanaStats.js:
// completedKanaList) – die Sonder-Lektion hx1 steht deshalb nicht hier, sondern in
// EXTRA_LESSONS.
export const LESSONS = [
  ...HIRA_ROWS.map((kana, i) => ({ id: `h${i + 1}`, title: kana.join(''), kana, script: 'Hiragana' })),
  ...KATA_ROWS.map((kana, i) => ({ id: `k${i + 1}`, title: kana.join(''), kana, script: 'Katakana' })),
].map(l => ({ ...l, words: LESSON_WORDS[l.id] || [] }))

// ─── hx1: Kleine Zeichen & Striche ───────────────────────────────────────────
// Dakuten ゛, Handakuten ゜, Yōon (きゃ/しゅ/ちょ …), kleines っ und der Langvokal ー.
// Keine neuen Grundzeichen: kana ist leer, es gibt KEINE Einzel-Kana-Karten und keine
// Strichdaten. Abschluss über completedLessons ('hx1') wie jede Kana-Lektion.
// Liegt im Pfad direkt nach h3 vor c1 (data/path.js), weil c1 schon でんしゃ und きっぷ
// bringt. Bekannt sind dort nur あ-, か- und さ-Reihe: Beispielwörter mit anderen
// Grundzeichen sind „zum Hören“ (lib/kanaQuiz.js: readableAt), das Quiz nutzt nur
// Wörter aus bekannten Grundzeichen. `mark`: kurze Formel (z. B. か → が).
export const HX1 = {
  id: 'hx1',
  title: 'が・きゃ・っ・ー',
  sub: 'Kleine Zeichen & Striche',
  script: 'Hiragana',
  kana: [],
  cards: [
    {
      id: 'dakuten', face: 'が', title: 'Zwei Striche ゛ (Dakuten)',
      text: 'Zwei kleine Striche oben rechts machen den Laut weich: k → g, s → z (ein weiches s wie in „Sonne“; し → じ = ji), t → d, h → b.',
      mark: 'か → が · さ → ざ · た → だ · は → ば',
      examples: [
        { kana: 'かぜ', de: 'Wind', emoji: '🌬️' },
        { kana: 'かぞく', de: 'Familie', emoji: '👨‍👩‍👧' },
        { kana: 'でぐち', de: 'Ausgang', emoji: '🚪' },
      ],
    },
    {
      id: 'handakuten', face: 'ぱ', title: 'Kreis ゜ (Handakuten)',
      text: 'Den kleinen Kreis gibt es nur an der は-Reihe: h → p.',
      mark: 'は → ぱ · ひ → ぴ · ふ → ぷ',
      examples: [
        { kana: 'きっぷ', de: 'Fahrkarte', emoji: '🎫' },
        { kana: 'パン', de: 'Brot', emoji: '🍞' },
      ],
    },
    {
      id: 'yoon', face: 'きゃ', title: 'Kleines ゃ ゅ ょ (Yōon)',
      text: 'Ein KLEINES ゃ, ゅ oder ょ verschmilzt mit dem Zeichen davor zu EINER Silbe.',
      mark: 'き + ゃ → きゃ (kya) · し + ょ → しょ (sho)',
      examples: [
        { kana: 'きょう', de: 'heute', emoji: '📅' },
        { kana: 'でんしゃ', de: 'Zug', emoji: '🚃' },
        { kana: 'おちゃ', de: 'Tee', emoji: '🍵' },
      ],
    },
    {
      id: 'sokuon', face: 'っ', title: 'Kleines っ (Sokuon)',
      text: 'Ein kleines っ ist eine kurze Pause: Der nächste Konsonant wird verdoppelt.',
      mark: 'がっこう = ga-k-kō',
      examples: [
        { kana: 'がっこう', de: 'Schule', emoji: '🏫' },
        { kana: 'きっぷ', de: 'Fahrkarte', emoji: '🎫' },
      ],
    },
    {
      id: 'choon', face: 'ー', title: 'Lange Vokale und ー',
      text: 'In Hiragana wird ein Vokal durch einen zweiten verlängert (おう, えい …), in Katakana durch den Strich ー.',
      mark: 'とうきょう = Tō-kyō · タクシー = ta-ku-shī',
      examples: [
        { kana: 'とうきょう', de: 'Tokyo', emoji: '🗼' },
        { kana: 'タクシー', de: 'Taxi', emoji: '🚕' },
      ],
    },
  ],
  // Quiz: nur Grundzeichen aus h1–h3, dazu ゛, kleine Zeichen und っ.
  words: [
    { kana: 'がっこう', de: 'Schule', emoji: '🏫' },
    { kana: 'かぞく', de: 'Familie', emoji: '👨‍👩‍👧' },
    { kana: 'えいご', de: 'Englisch', emoji: '🇬🇧' },
    { kana: 'きょう', de: 'heute', emoji: '📅' },
    { kana: 'かぜ', de: 'Wind', emoji: '🌬️' },
    { kana: 'がくせい', de: 'Student / Schüler', emoji: '🧑‍🎓' },
  ],
}

// Lektionen ohne eigene Grundzeichen (keine Einzel-Kana-Karten).
export const EXTRA_LESSONS = [HX1]
// Alle Kana-Lektionen, die eine Reise-Station starten kann.
export const KANA_LESSONS = [...LESSONS, ...EXTRA_LESSONS]
export const KANA_LESSON_BY_ID = Object.fromEntries(KANA_LESSONS.map(l => [l.id, l]))
