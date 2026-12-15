// ─── Freie Gespräche (KI-Gesprächspartner) ───────────────────────────────────
// Oberste Stufe der Gesprächs-Treppe (siehe DIDAKTIK.md): Zu jeder geskripteten
// Szene aus `dialogs.js` gibt es hier ein FREIES Gegenstück. Der Gesprächs-
// partner wird nicht abgespielt, sondern von der KI gespielt – er reagiert
// wirklich auf das, was gesagt wird.
//
// Warum das didaktisch die nächste Stufe ist: Wer eine Szene dreimal gespielt
// hat, erkennt „どちらまで？" am Klangbild statt am Inhalt. Jedes freie Gespräch
// hat darum eine `complication` – eine Wendung, die die lernende Person NICHT
// kennt und die das auswendig gelernte Skript unbrauchbar macht. Erst wer
// versteht und reagiert, erreicht das Ziel.
//
// Felder:
//   id           – eindeutige ID (Fortschritt: progress.completedTalks)
//   sceneId      – die geskriptete Szene, die zuerst gemeistert sein muss
//   title/emoji  – Anzeige (emoji-Namen aus components/ui.jsx)
//   goalDe       – das Ziel, das die lernende Person VORHER sieht (deutsch)
//   persona      – wen die KI spielt (Charakter, nicht nur Funktion)
//   place        – Bühnen-Kulisse (siehe components/avatar.jsx: STAGES)
//   role         – Avatar-Rolle/Accessoire (siehe components/avatar.jsx: ROLES)
//   complication – die geheime Wendung; wird NIE vorab angezeigt
//   goalCheck    – woran die KI erkennt, dass das Ziel erreicht ist
//   maxTurns     – harter Deckel (kein Endlos-Gespräch, begrenzt auch die Kosten)
export const TALKS = [
  {
    id: 't-d1', sceneId: 'd1', title: 'Kennenlernen', emoji: 'hello',
    goalDe: 'Begrüße die Person, stell dich vor und sag, woher du kommst.',
    persona: 'Eine neugierige ältere Japanerin, die im Aufenthaltsraum der Unterkunft neben dir sitzt. Herzlich, redet gern, spricht langsam und deutlich.',
    place: 'zimmer', role: 'oma',
    complication: 'Sie war selbst einmal in Deutschland und freut sich sehr darüber. Sie fragt nach, wie lange die Reise geht und ob es die erste Japan-Reise ist.',
    goalCheck: 'Ziel erreicht, wenn die lernende Person gegrüßt, ihren Namen genannt und gesagt hat, woher sie kommt.',
    maxTurns: 10,
  },
  {
    id: 't-d2', sceneId: 'd2', title: 'Taxi – diesmal echt', emoji: 'taxi',
    goalDe: 'Lass dich zum Hotel fahren und bezahle am Ende.',
    persona: 'Eine freundliche Taxifahrerin mittleren Alters in Tokyo. Geduldig, spricht ruhig, macht gern ein wenig Konversation.',
    place: 'strasse', role: 'fahrerin',
    complication: 'Die direkte Straße ist wegen einer Baustelle gesperrt. Sie schlägt einen kleinen Umweg vor und fragt, ob das in Ordnung ist. Am Ende kostet die Fahrt etwas mehr als üblich.',
    goalCheck: 'Ziel erreicht, wenn das Fahrtziel genannt, auf den Umweg reagiert und am Ende bezahlt bzw. sich bedankt wurde.',
    maxTurns: 12,
  },
  {
    id: 't-d3', sceneId: 'd3', title: 'Check-in mit Haken', emoji: 'hotel',
    goalDe: 'Checke im Hotel ein.',
    persona: 'Ein sehr höflicher junger Rezeptionist. Formell, hilfsbereit, wiederholt geduldig, wenn nötig.',
    place: 'hotel', role: 'rezeption',
    complication: 'Das Zimmer ist erst ab 15 Uhr fertig. Er bietet an, das Gepäck bis dahin aufzubewahren, und fragt, ob das recht ist.',
    goalCheck: 'Ziel erreicht, wenn Name genannt, auf die späte Zimmerübergabe reagiert und das Gepäck-Angebot beantwortet wurde.',
    maxTurns: 12,
  },
  {
    id: 't-d4', sceneId: 'd4', title: 'Bestellen, wenn es anders kommt', emoji: 'food',
    goalDe: 'Bestelle etwas zu essen und zu trinken und bitte am Ende um die Rechnung.',
    persona: 'Ein flotter, gut gelaunter Kellner in einem kleinen Restaurant. Spricht zügig, aber freundlich, und macht Vorschläge.',
    place: 'restaurant', role: 'kellner',
    complication: 'Das zuerst bestellte Gericht ist heute aus. Er entschuldigt sich und schlägt eine Alternative vor.',
    goalCheck: 'Ziel erreicht, wenn etwas zu essen bestellt (nach dem Ausfall eine Alternative gewählt), etwas zu trinken bestellt und um die Rechnung gebeten wurde.',
    maxTurns: 12,
  },
  {
    id: 't-d5', sceneId: 'd5', title: 'Café ohne Standardfall', emoji: 'coffee',
    goalDe: 'Bestelle etwas zu trinken und nimm es mit.',
    persona: 'Eine junge Barista, locker und schnell, aber sehr freundlich. Fragt gern nach.',
    place: 'cafe', role: 'barista',
    complication: 'Die kleine Größe ist ausverkauft – es gibt nur die große. Außerdem fragt sie, ob es zum Mitnehmen oder zum Hierbleiben ist.',
    goalCheck: 'Ziel erreicht, wenn ein Getränk bestellt, auf die Größen-Frage reagiert und „zum Mitnehmen" geklärt wurde.',
    maxTurns: 10,
  },
  {
    id: 't-d6', sceneId: 'd6', title: 'Nach dem Weg – wirklich', emoji: 'map',
    goalDe: 'Finde heraus, wie du zum Bahnhof kommst.',
    persona: 'Ein hilfsbereiter Passant um die dreißig. Überlegt kurz, erklärt dann in kleinen Schritten.',
    place: 'strasse', role: 'passant',
    complication: 'Der Bahnhof ist zu Fuß ziemlich weit. Er empfiehlt stattdessen den Bus und erklärt, wo die Haltestelle ist.',
    goalCheck: 'Ziel erreicht, wenn nach dem Weg gefragt, die Empfehlung verstanden bzw. nachgefragt und sich bedankt wurde.',
    maxTurns: 10,
  },
  {
    id: 't-d7', sceneId: 'd7', title: 'Ticket mit Zwischenfall', emoji: 'train',
    goalDe: 'Kaufe eine Fahrkarte nach Tokyo.',
    persona: 'Ein sachlicher, aber freundlicher Schalterbeamter am Bahnhof. Kurz angebunden, wiederholt aber geduldig.',
    place: 'bahnhof', role: 'schaffner',
    complication: 'Der nächste Zug ist voll. Es gibt einen späteren Zug mit Sitzplatz – er fragt, ob das geht.',
    goalCheck: 'Ziel erreicht, wenn das Fahrtziel genannt, einfach/hin-und-zurück geklärt, auf den vollen Zug reagiert und bezahlt wurde.',
    maxTurns: 12,
  },
  {
    id: 't-d8', sceneId: 'd8', title: 'Einkaufen mit Überraschung', emoji: 'person',
    goalDe: 'Frag nach dem Preis und kaufe den Gegenstand.',
    persona: 'Eine ruhige Ladeninhaberin in einem kleinen Souvenirgeschäft. Freundlich, lässt einem Zeit.',
    place: 'laden', role: 'verkaeuferin',
    complication: 'Kartenzahlung geht heute nicht – die Maschine ist kaputt, es geht nur bar. Sie entschuldigt sich und erklärt, wo der nächste Geldautomat ist.',
    goalCheck: 'Ziel erreicht, wenn nach dem Preis gefragt, auf „nur bar" reagiert und der Kauf abgeschlossen (oder bewusst abgebrochen) wurde.',
    maxTurns: 12,
  },
  {
    id: 't-d10', sceneId: 'd10', title: 'Plaudern mit Yuki', emoji: 'friends',
    goalDe: 'Erzähl Yuki, woher du kommst, was du gern machst und wer zu deiner Familie gehört – und frag sie auch etwas.',
    persona: 'Yuki, Ende zwanzig, Japanisch-Lehrerin aus Tokyo, die du auf der Berghütte am Fuji kennengelernt hast. Fröhlich, neugierig, spricht wie eine Lehrerin langsam und deutlich in einfachem です/ます-Japanisch und hilft mit kleinen Umformulierungen, wenn man stockt.',
    place: 'cafe', role: 'yuki',
    complication: 'Yukis jüngere Schwester fängt bald ein Studium in Deutschland an. Mitten im Gespräch fragt Yuki, welche Stadt du ihr empfehlen würdest und ob es dort im Winter sehr kalt ist.',
    goalCheck: 'Ziel erreicht, wenn die lernende Person Herkunft, ein Hobby und mindestens ein Familienmitglied genannt, auf die Frage nach einer Stadt für Yukis Schwester reagiert und ihrerseits mindestens eine Frage an Yuki gestellt hat.',
    maxTurns: 12,
  },
  {
    id: 't-d11', sceneId: 'd11', title: 'Verabreden mit Hindernis', emoji: 'clock',
    goalDe: 'Verabrede dich mit Yuki zu einem Ausflug: Tag, Uhrzeit und Treffpunkt müssen am Ende feststehen.',
    persona: 'Yuki, deine japanische Freundin und Japanisch-Lehrerin. Herzlich und unternehmungslustig, plant gern, bleibt aber flexibel. Spricht einfaches, höfliches Japanisch.',
    place: 'cafe', role: 'yuki',
    complication: 'Als alles fast steht, fällt Yuki ein, dass sie am Samstagvormittag noch unterrichten muss. Sie schlägt Sonntag vor – oder Samstag erst um 13 Uhr – und fragt, was dir lieber ist. Außerdem ist der Bahnhofsvorplatz am Wochenende sehr voll, deshalb möchte sie sich lieber vor dem Café neben dem Bahnhof treffen.',
    goalCheck: 'Ziel erreicht, wenn die lernende Person die Einladung angenommen, auf die Terminverschiebung reagiert (Sonntag oder Samstag 13 Uhr gewählt) und am Ende Tag, Uhrzeit und Treffpunkt ausdrücklich bestätigt hat.',
    maxTurns: 12,
  },
  {
    id: 't-d12', sceneId: 'd12', title: 'Sommerfest – ganz frei', emoji: 'fireworks',
    goalDe: 'Mach Yuki ein Kompliment, such dir mit ihr etwas zu essen aus und genießt zusammen das Feuerwerk.',
    persona: 'Yuki im Yukata, deine japanische Freundin und Japanisch-Lehrerin. Begeistert vom Sommerfest, zeigt auf die Stände und will alles mit dir teilen. Spricht einfaches, höfliches です/ます-Japanisch.',
    place: 'matsuri', role: 'yuki',
    complication: 'Yuki wollte mit dir Yakisoba essen, aber am Stand ist alles ausverkauft. Sie schlägt stattdessen Takoyaki vor und fragt, ob du Oktopus (たこ) isst. Kurz vor dem Feuerwerk möchte sie ein Foto mit dir machen und fragt, ob das in Ordnung ist.',
    goalCheck: 'Ziel erreicht, wenn die lernende Person Yuki ein Kompliment gemacht, sich zu einem Essen geäußert (Vorschlag angenommen oder etwas anderes genannt) und etwas zum Feuerwerk oder zum gemeinsamen Abend gesagt hat.',
    maxTurns: 12,
  },
  {
    id: 't-d9', sceneId: 'd9', title: 'Verlaufen – echte Hilfe', emoji: 'hand',
    goalDe: 'Du hast dich verlaufen – erkläre deine Lage und lass dir helfen.',
    persona: 'Eine besorgte, sehr hilfsbereite Frau, die dich angesprochen hat, weil du ratlos wirkst. Spricht langsam und beruhigend.',
    place: 'strasse', role: 'passantin',
    complication: 'Sie kennt das genannte Hotel nicht. Sie fragt nach dem Namen bzw. der Hotelkarte und schlägt dann vor, gemeinsam zur Polizeiwache (交番) an der Ecke zu gehen.',
    goalCheck: 'Ziel erreicht, wenn die Lage erklärt, auf die Rückfragen reagiert und die Hilfe angenommen oder abgelehnt wurde.',
    maxTurns: 12,
  },
]

export const TALK_BY_ID = Object.fromEntries(TALKS.map(t => [t.id, t]))
// Zu welcher geskripteten Szene gehört welches freie Gespräch?
export const TALK_BY_SCENE = Object.fromEntries(TALKS.map(t => [t.sceneId, t]))
