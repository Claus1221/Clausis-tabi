# Umbaukonzept: Tabi „Schritt für Schritt zum Alltag“: eine Wiederholung, ein Rückkehr-Modus, 3 Tabs, Satzkarten und eine Etappen-Reise. Ausgeliefert in 14 einzeln testbaren Stufen, ohne dass Lernstand verloren geht

> Stand 2026-12-14. Erstellt aus 6 parallelen Code-Analysen, 3 konkurrierenden Konzepten (lerner-zuerst, alltag-zuerst, risiko-zuerst) und 2 Gutachten (Didaktik, Technik). Basis: „risiko-zuerst“, ergänzt um die besten Ideen der anderen.

## Umsetzungsstand (15.12.2026)

**Alle Stufen (0–13) sind umgesetzt.**

Achtung: Die Commits zählen anders als die Stufen. „Umbau Teil 10“ ist Stufe 11.

| Stufe | Commit |
|---|---|
| 0–2 | 1d74017 (Teil 1), Nachbesserung dcfeb5a |
| 3 | f58be56 (Teil 2) |
| 4 | d51ff2a (Teil 3), danach f5dfc7a: Karten kommen gemischt |
| 5 | ecc37bd (Teil 4) |
| 6 | 9168974 (Teil 5) |
| 7 | cbf66fb (Teil 6) |
| 8 | 2792c13 (Teil 7) |
| 9 | 554e464 (Teil 8) |
| 10 | 82baad0 (Teil 9) |
| 11 | 9b35a1d (Teil 10) |
| 12 | Teil 11 |
| 13 | Teil 11 (gemeinsam mit Stufe 12) |

Abweichungen vom Konzept (Details in ARCHITECTURE.md und DIDAKTIK.md):
- Fuji ist ein Ausflug in Etappe 7 (so entschieden, siehe Offene Fragen).
- `phrases.js` bleibt vorerst neben `sentences.js` bestehen.
- k1 hat keine Wortliste und behält das Zeichen-Quiz.
- Die Kartenspur bleibt die Standardansicht, die Übersicht liegt hinter „🗺 Übersicht“. `StageTrail` gibt es nicht.
- Der Etappen-Check ist freiwillig und blockiert nie. Vor Stufe 11 geschaffte Etappen gelten als gestempelt.

- Stufe 12: Szenen-Texte bleiben in Kana gespeichert, Kanji mit Furigana kommen bei der Anzeige dazu (`DIALOG_FURI`) – in allen Optionen, nicht nur in der richtigen. d12 steht vor c28, weil c28 schon der letzte volle Tag ist.
- Stufe 13: Die überstandene Zeit zählt nur bei „Gut“ und „Leicht“, nicht bei „Schwer“.

Für neue Inhalte wichtig:
- Neue japanische Texte brauchen Studio-Aufnahmen: `npm run audio` mit `GOOGLE_TTS_API_KEY` in `.env.local` (nicht im Repo). Der Pre-Commit-Hook prüft das, nach einem frischen Klon einmal `git config core.hooksPath .githooks` ausführen. Azure gilt nur für Nepali.

## Leitidee

Basis ist das Konzept „risiko-zuerst“. Es wird um das inhaltliche Zielbild aus „alltag-zuerst“ ergänzt und um die Tageslogik aus „lerner-zuerst“.

Der Kernbefund trägt alles: Der Lernstand hängt an IDs, nicht an Positionen. Die Listen completed* speichern Stations-IDs (src/useProgress.js:14-27), und isNodeDone prüft nur die Zugehörigkeit (src/lib/path.js:7-14). Pfad umsortieren, Etappen bilden und Symbole tauschen ist deshalb reine Datenarbeit. Echte Brüche gibt es nur an zwei Stellen:
(a) Stationen, die vor der aktuellen Position eingefügt werden. Die Regel „erste unerledigte ist current, Rest gesperrt“ (src/screens/reise.jsx:637-641) würde den Nutzer dann zurückwerfen.
(b) Neue SRS-Kartenarten.
Beides wird zuerst abgesichert, und zwar mit der Zustandsregel 'open'/optional und mit gestaffelter Einplanung.

Reihenfolge nach Nutzen pro Risiko:
1. Sicherheitsnetz.
2. Die eine Wiederholung. Sie behebt das größte Loose End: „X fällig“ startet heute Mix, und Mix zieht per rand(learnedAll) zu 3/5 Kana-Aufgaben (src/lib/mix.js:13-31, src/useProgress.js:65).
3. Wiedereinstieg.
4. Startbildschirm mit genau EINER empfohlenen Aktion.
5. 3 Tabs.
6. Loose Ends schließen.
7. Sätze als SRS-Kern.
8. Kana über Wörter.
9. Kartengrafik.
10. Zum Schluss die Neuordnung nach Alltagssituationen und neue Inhalte.

Inhaltlich verschiebt sich das Gewicht von Zeichen zu Sätzen. Jede Etappe ist eine Reise-Situation mit einem Kann-Satz. Kana werden zu kleinen Trittsteinen in den Wörtern, die die Etappe braucht. Jede Szene hat drei Stufen: hören, dann skriptiert, dann frei. Die App empfiehlt immer genau eine nächste Aktion und sperrt nie. Der Üben-Tab bleibt als freier Zugang für den erwachsenen Selbstlerner.

## Navigation

3 Tabs statt 4 Tabs plus verstecktem Einstellungs-Tab (src/TabiApp.jsx:45-54, 87-102).

1) 旅 REISE (Startscreen): Heute-Kopf und Karte
- Oben ein fixierter, einzeiliger Heute-Kopf. Er ersetzt den heutigen Stapel aus Titel, Erklärsatz, DailyStrip, Weiter, Balken und Geschichte (ca. 330 px, src/screens/reise.jsx:711-753).
- Der Kopf zeigt genau EINE Aktion aus der reinen Funktion nextAction(progress, heute) in src/lib/today.js. Rangfolge:
  (1) Rückkehr-Sitzung, wenn eine Pause erkannt wurde;
  (2) „Wiederholen (N Karten, ~M Min.)“, wenn N ≥ 15 oder mehr als 2× Tagesdeckel fällig sind (ersetzt die wirkungslose Kapitel-Bremse, src/lib/chapters.js:195-201, src/screens/reise.jsx:655-659);
  (3) „Weiter: <Station>“;
  (4) „Frei sprechen: <letzte Situation>“, wenn alles erledigt ist.
  Höchstens 1 neue Hauptstation (Kapitel oder Szene) pro Tag wird empfohlen. Das ist eine Empfehlung, keine Sperre: Ein kleiner Zweitknopf führt immer weiter.
- Darunter die Karte: Etappen-Übersicht mit Stempeln, Antippen öffnet die Detailspur einer Etappe.
- „Deine Geschichte“ (StoryJournal) wandert in den Etappen-Kopf.
- Auto-Scroll (src/screens/reise.jsx:549-553) erst nach dem Laden (Lade-Tor über `loading` aus useProgress wie in NepaliApp), dazu ein schwebender Knopf „Zu meiner Station“ (IntersectionObserver).
- Erledigte Stationen öffnen immer ein Sheet „Stand · Kurz üben · Nochmal erleben“. Heute gibt es drei verschiedene Verhalten (src/screens/reise.jsx:796-810).

2) 練習 ÜBEN: 3 Gruppen statt 9 gleichrangiger Kacheln (src/screens/ueben.jsx:810-846)
- „Wiederholen“: EIN Knopf, dieselbe gedeckelte Sitzung wie im Heute-Kopf. Am Ende das Angebot „10 weitere“ (ersetzt Fleiß). Gemischt, SRS und Fleiß gehen darin auf.
- „Situationen“: alle erlebten Szenen nach Etappe, je mit den Stufen Hören, Skriptiert, Frei sprechen und Grammatik sprechen. DialogHub und GrammarTalkHub gehen darin auf. Freischaltung nach denselben Pfadzuständen wie die Reise, nicht mehr nach DIALOGS-Reihenfolge und dialogGate (src/screens/ueben.jsx:652-659). Damit verschwindet der Widerspruch bei d6/d7.
- „Werkzeuge“ (eingeklappt): Satzbau-Training und „Schrift auffrischen“ (Erkennen, Hören, Tippen). Automatisch aufgeklappt nur, solange Kana-Karten schwach sind oder Wortkarten gehäuft Lesefehler zeigen.

3) 帳 MEIN JAPANISCH: führt Bibliothek (src/screens/lernen.jsx) und Fortschritt (src/screens/fortschritt.jsx) zusammen
- Kopf: Kann-Liste aller erreichten Etappen (gestempelt / auffrischen).
- „Satzbuch“ als Standardansicht statt Kana (src/screens/lernen.jsx:244): gelernte Sätze, extraPhrases (src/useProgress.js:21) und gesammelte CardNotes, abspielbar.
- „Nachschlagen“: Wörter, Grammatik, Schrift, jeweils mit „gelernt“ bzw. „kommt in Etappe X“.
- „Statistik“: EINE Karte mit Level, XP-Chart und Woche, dazu „aktive Tage diese Woche x/7“ statt Streak-Feuer. Abzeichen darunter.

⚙ EINSTELLUNGEN als Sheet in 3 Gruppen:
- Lernen: Tagesumfang klein/mittel/groß statt dailyGoal/roundSize/freeSize, Szenen-Optionen.
- Gespräch/KI: talkScaffold, talkGuide, API-Keys.
- Konto: Sprache, Abmelden (aus dem Header), „Fortschritt zurücksetzen“ (aus src/screens/fortschritt.jsx:280), Admin-Freigabe.
Der Header zeigt nur noch ⚙.

ENTFÄLLT: Einstellung standardReview (wird ignoriert, nicht gelöscht), DailyStrip als eigener Block, Level-Pille im Header, die 8 verschiedenen Wiederholen-Einstiege mit unterschiedlichem Verhalten (src/TabiApp.jsx:43; src/screens/reise.jsx:57, 437, 466, 734; src/screens/fortschritt.jsx:222; src/screens/ueben.jsx:788, 811-813). Alle rufen startReview(). Die Fällig-Zahl steht nur noch im Heute-Kopf und auf dem Wiederholen-Knopf, Level und Streak nur noch in der Statistik.

## Lernlogik: weg von Einzel-Kana, hin zu Sätzen

A) Etappe als Lerneinheit
Jede Etappe ist eine Reise-Situation mit `place` (Kanji), `title`, `emoji`, `theme`, `canDo` („Ich kann im Restaurant bestellen“) und `canDoJp` (antippbarer Beispielsatz mit Ton). Fester Rhythmus für neue und umgeordnete Inhalte:
1. Szene hören (DialogPlay-Modus 'listen' mit Verständnisfrage);
2. Schlüsselsätze als Satzkarten;
3. höchstens 2 Grammatik-Stationen am Stück, direkt vor der Szene, die sie braucht;
4. Kapitel;
5. Szene skriptiert (gemeistert ab 2/3);
6. Frei sprechen (Knoten 'talk', TalkPlay);
7. Etappen-Check.

B) Ziel-Pfad: 10 Etappen. Vollständige Zuordnung aller 101 heutigen IDs (src/data/path.js:6-127). Die Story-Reihenfolge der Kapitel bleibt erhalten, nur der Natur/Fuji-Block c3–c6 wandert als Ausflug nach hinten:
- E1 Ankommen 成田: h1, h2, h3, hx1 (NEU: Dakuten, Yōon, っ, ー mit でんしゃ/きっぷ/おちゃ, VOR c1), c1, g2, g1, h4, g8, d1, t-d1, Check
- E2 Hotel & Tokyo 新宿: h5, h6, h7, c2, g6, g3, h8, h9, h10, c7, g4, d2, d3, t-d2, t-d3, dr1, Check
- E3 Essen gehen 食堂: k1, k2, wb4, c8, g25, d4, t-d4, k3, c9, g24, d5, t-d5, dr2, Check
- E4 Unterwegs 駅: k4, k5, g5, c10, d7, t-d7, c11, d6, t-d6, g11 〜てください (bisher Station ~90), g7, Check
- E5 Sehenswürdiges 浅草: k6, k7, c12, g29, g26, c13, g27, c14, Check
- E6 Zahlen & Konbini コンビニ: k8, wb5, wb6, wb7, wb10, g9, g23, c15, d8, t-d8, Check
- E7 Ausflug Fuji 富士: k9, k10, wb1, wb2, wb3, c3, c4, g10, c5, c6, Ziel fuji, Check
- E8 Yuki 友達: g12, c17, g13, c18, wb8, wb9, g14, c19, g15, c20, c21, c22, (Phase 2: d10 Smalltalk, d11 Verabreden), Check
- E9 Sommerfest 祭り: g16, g17, c23, g18, c24, g19, c25, g28, g20, c26, g21, c27, g30, g22, c28, (Phase 2: d12), Check
- E10 Abschied 空港: g31, d9, t-d9, c16, Abschluss-Check
Damit löst sich 会話の力 auf (src/data/path.js:118-123), ebenso der 5er-Grammatikblock (src/data/path.js:19-26). Es gibt nur noch eine Ankunft, Fuji ist kein Ziel mehr mitten im Pfad, und c16 steht am Ende in der richtigen Erzählposition. Natur- und Tierwortschatz liegt dort, wo er gebraucht wird. Ein Integritätstest prüft zusätzlich, dass jede Grammatik, die dialogGate/tokenGrammarId für eine Szene verlangt (src/lib/dialog.js:38-50), im Pfad VOR dieser Szene liegt. Bei Bedarf wird g9 dann nach vorn gezogen.

C) Sätze als Kern
Neue zentrale Datei src/data/sentences.js: etwa 120 Kernsätze mit stabiler, handvergebener ID (Schlüssel `s:<id>`, nicht Text und nicht Zugnummer, damit Furigana- oder Satzzeichen-Korrekturen keine Karten verwaisen lassen). Felder: id, jp (Furigana-Tokens wie in chapters.js), kana, de, etappe, source (dialog/turn, chapter/step oder phrase), optional slots für austauschbare Nomen (「○○を ください」). Gespeist aus den Szenen-Antworten (answer/answerDe, src/data/dialogs.js), ausgewählten build-Sätzen und den 50 PHRASES. phrases.js geht darin auf, es bleibt eine einzige Satzquelle (DIDAKTIK.md:194-197).
Eine Satzkarte wird reihum in drei Formaten abgefragt:
(1) Hören → Bedeutung wählen;
(2) Deutsch → aus Kacheln bauen, mit 1–2 automatischen Ablenkern aus src/lib/buildTiles.js (falsche Partikel bzw. Verbform). Das gilt auch für alle 59 Kapitel-build-Schritte, heute ist tiles == answer;
(3) Deutsch → sprechen über src/lib/speech.js. Ohne Spracherkennung automatisch Format (2).

D) Wörter
Wort- und Kapitelkarten werden ab Stufe ≥ 2 (srsStageIndex, src/lib/srs.js:87-101) abwechselnd auch Deutsch → Japanisch abgefragt. Das ist eine Darstellungsvariante im selben SRS-Eintrag, kein neuer Schlüssel.

E) Kana treten zurück
- Das Lektionsquiz fragt statt Zeichen → Romaji (src/screens/players.jsx:23-40) 4–6 Wörter aus bereits bekannten Zeichen ab, im Format Wort hören → Wort wählen und Wort lesen → Bild/Bedeutung. Die Wortlisten stehen als Feld `words` je Lektion in src/data/kana.js (あ: あい, いえ, うえ, あお; か: かお, えき, いけ; さ: すし, かさ, いす …). Katakana laufen über Lehnwörter (メニュー, コーヒー, タクシー).
- Merkhilfe, Strichfolge und Nachzeichnen (src/screens/players.jsx:152-202) werden zur optionalen Hilfe „Zeichen genauer ansehen“.
- Kana-Karten werden aus dem Fällig-Stapel stillgelegt (isRetiredKana in src/lib/learned.js), sobald Stufe ≥ 3 erreicht ist oder das Zeichen in ≥ 3 Wortkarten mit Stufe ≥ 2 vorkommt. Verwechslungspaare (シ/ツ, ソ/ン, ぬ/め, る/ろ, わ/れ/ね) bleiben im Stapel. Der Kana-Anteil sinkt so von ca. 30–40 % auf unter 5 %.

F) Beispiel-Etappe E3 „Essen gehen“
Kann-Satz: „Ich kann im Restaurant bestellen und bezahlen.“ Beispielsatz 「すみません、おかいけい おねがいします。」
1. Hören: d4 im Modus 'listen', Frage „Was bestellt der Gast?“;
2. Schrift-Trittsteine k1/k2 über メニュー, コーヒー, ラーメン;
3. wb4 und Kapitel c8 (Meilenstein 🍜);
4. g25 〜たい mit 「ラーメンが たべたいです」;
5. Szene d4 skriptiert (ab 2/3);
6. Frei sprechen t-d4;
7. k3, c9, g24 あります/います, d5 und t-d5, dr2;
8. Check mit 8–10 Satzkarten (メニューを ください · おすすめは なんですか · カードで いいですか …), Stempel ab 70 %.

## Übungen: Loose Ends schließen

LOOSE ENDS, DIE GESCHLOSSEN WERDEN

1) Eine Wiederholung
Neu: src/lib/reviewPlan.js mit buildReviewDeck(progress, {limit, now}).
- Nur fällige Karten, gedeckelt (Tagesumfang klein/mittel/groß = 15/30/45; heute ist der Modus 'due' unbegrenzt, src/screens/ueben.jsx:40-44).
- Priorität: (1) Satzkarten, (2) Wörter der zuletzt erlebten und der nächsten Etappe, (3) übrige Wörter und extraPhrases, (4) Grammatik g:, (5) höchstens 3 Kana-Stichproben. Innerhalb jeder Klasse kommt die Stufe Lernphase/Vertraut vor Gefestigt, danach wird nach Überfälligkeit sortiert ((heute − due) / interval).
- Die Sitzungsregeln (startSession/rateCard/isFinished) übernimmt eine JA-Fassung nach dem Muster src/ne/lib/reviewQueue.js. Kein neutraler Kern im ersten Schritt, damit der Nepali-Zweig unberührt bleibt.
- Ende: „Für heute geschafft“ mit dem Angebot „10 weitere“ oder „Weiter auf der Reise“.
- Mix verschwindet als Standard. Wo Abwechslung gewünscht ist, kommt sie aus den Formaten der Karten.
- Test: Nach einer Runde sinkt die Fällig-Zahl genau um die bewerteten Karten.

2) Eine Karteikarte
src/components/Flashcard.jsx ersetzt die vier Kopien in SRSQuiz, MixStep, ChapterPractice und GrammarSrsCard (src/screens/ueben.jsx:146-193, 543-596; src/screens/reise.jsx:362-387). Sie bietet Richtung JP→DE oder DE→JP, Satzmodus (Hören, Bauen, Sprechen), KanjiOrigin und überall CardNote. Die Regel „nur fällige Karten bewegen den Plan“ (heute dreifach, src/screens/ueben.jsx:420-425; src/screens/reise.jsx:325-330) liegt in einem Hook useReview.

3) Fehler haben Folgen
- ChoiceStep und BuildStep melden ok (src/screens/reise.jsx:93, 261-264). ChapterPlayer spielt falsche Schritte am Kapitelende als „Nochmal“-Block erneut ab, höchstens 3.
- DialogPlay: „Szene gemeistert“, completeDialog und talkGate (src/lib/talk.js:28-35) erst ab ≥ 2/3 richtig, sonst „Nochmal, diesmal mit Hilfe“ (src/screens/players.jsx:765-800). Bereits gespeicherte Abschlüsse bleiben gültig.

4) Jeder Abschluss führt weiter
Eine Komponente <NextStep> (src/components/ui.jsx) ersetzt alle reinen „Fertig/Zurück“-Enden: UebenDone, UebenEmpty, SRSQuiz-Ende, ChapterPractice, TalkPlay-Ende (src/components/ueben.jsx:24-39; src/screens/talk.jsx:485; src/screens/reise.jsx:568-603). Sie zeigt nextAction(): nach einer Szene den Free-Talk, nach einem Kapitel mit weniger als 3 Sternen die Kapitel-Übung, sonst die nächste Station. Der Rücksprungtext in DialogPlay richtet sich nach dem Kontext (src/screens/players.jsx:785). Der veraltete Hinweis auf den „Lernen“-Tab (src/screens/ueben.jsx:239-240) entfällt.

5) Sprechen auf der Reise
Neuer Knotentyp 'talk' direkt nach jeder Szene (completedTalks 't-dX' gibt es schon). onFreeTalk wird auch aus der Reise an DialogPlay übergeben (heute bewusst weggelassen, src/screens/reise.jsx:609-613).

6) Grammatik sprechen wird gespeichert
Als 'gt-<id>' in completedTalks. XP_PER_TALK nur beim ersten Mal, das Ergebnis geht als Bewertung (Qualität 4 bzw. 2) an g:<id>. Die Liste zeigt ✓ je Thema (heute src/screens/ueben.jsx:718-760: nichts gespeichert, beliebig oft +60 XP).

7) Hörstufe
DialogPlay-Modus 'listen' spielt die Szene ab und stellt eine Verständnisfrage. Diese wird automatisch aus answerDe eines Zuges mit 3 Ablenkern aus anderen Zügen erzeugt, also ohne neue Daten.

8) Etappen-Check
Knotentyp 'check' mit 8–10 Satzkarten der Etappe in den drei Formaten, bestanden ab 70 %. Das ist der Checkpoint, den der Kommentar in src/data/path.js:4-5 verspricht.

REDUZIERTES ÜBUNGSSET
Sichtbar:
- Wiederholen (eine Sitzung),
- Situationen (Hören, Skript, Frei, Grammatik sprechen),
- Werkzeuge (Satzbau, Schrift auffrischen),
- jede Station über die Reise.
Intern: Satzkarte (3 Formate), Wortkarte (2 Richtungen), Grammatikkarte, Szene (3 Stufen), Free-Talk, Kana-Trittstein (Wortquiz).
Gestrichen als eigene Modi: Gemischt, Fleiß und SRS als drei Kacheln, Kana→Romaji-Tippen als Hauptübung. Diese Teile werden technisch nicht gelöscht, sie rücken nur in die Werkzeuge. pic_choice/tf bleiben im Code, werden aber nicht ausgebaut.

## Grafische Darstellung der Reise

Zwei Zoomstufen ersetzen die rund 12.700 px lange Spur aus 101 gleichen Kreisen (src/screens/reise.jsx:623-650).

STUFE A: Reparieren und Hierarchie (auf der bestehenden Spur, sofort nutzbar)
- `theme` an jeden Welt- bzw. Etappen-Eintrag wie in src/ne/data/path.js. BAND_THEMES (src/screens/reise.jsx:675-689, 18 Einträge für 19 Welten) wird gestrichen. Das behebt die falsche Kulisse für 会話の力 und さよなら.
- Kulisse ohne top:-40-Versatz (src/screens/reise.jsx:758). 'xMidYMin slice' statt preserveAspectRatio="none" (src/lib/scene.jsx:198), Rücken an der Spurbreite ausgerichtet. Kreise werden so nicht mehr zu Ellipsen.
- Drei Knotengrößen:
  - Kapitel und Szenen als Meilensteine (R≈36) mit eigenem `emoji` (Feld in chapters.js/dialogs.js, Rückfall auf das erste pic-Bild) statt immer 物/話 (src/lib/path.js:143-148);
  - Wörter, Grammatik und Satzsets als mittlere Knoten mit deutschem Kurzlabel (`shortDe`, z. B. „ich möchte …“) statt der Symbol-Kanji 欲/故/在/能;
  - Kana-Trittsteine und Talk-Knoten als kleine Punkte (R≈14–16).
- Labels zweizeilig statt Ellipse bei 130 px (src/screens/reise.jsx:829-831).
- Die nächsten 3 gesperrten Knoten zeigen ihren Titel, dahinter liegt ein Nebelschleier statt einer 🔒-Wand.
- Fortschritt je Welt bzw. Etappe („3/6 · ⭐ 2,4“). Global heißt es „erledigt“ statt „gemeistert“ (src/screens/reise.jsx:743).
- Erledigte Abschnitte werden eingeklappt. Die Spur schrumpft auf 2–3 Bildschirmhöhen.

STUFE B: Etappen-Übersicht (src/components/reise/JourneyOverview.jsx, SVG, viewBox ca. 360×520)
- Stilisierte Honshu-Route als Polyline, gegangene Strecke in shu-Rot durchgezogen, kommende gestrichelt.
- 10 Eki-Stempel (Hanko-Optik, Ortskanji 成田 · 新宿 · 食堂 · 駅 · 浅草 · コンビニ · 富士 · 友達 · 祭り · 空港) mit Fortschrittsring x/y und Pin „Du bist hier“.
- Unter dem aktiven Stempel stehen der Kann-Satz und der japanische Beispielsatz mit 🔊. Nach bestandenem Check steht dort „Ich kann …“ statt eines Häkchens. Etappen mit Status „auffrischen“ haben einen verblassten Stempel.
- Antippen öffnet die Detailspur (src/components/reise/StageTrail.jsx) mit nur 8–15 Knoten und der Kulisse aus `theme`, je mit einem Leitmotiv aus src/lib/scene.jsx (Torii, Fuji, Laternen, Tokyo Tower).
- Der Gipfel bzw. der Etappenabschluss ist antippbar und öffnet eine Rückschau mit gelernten Sätzen, Szenen und Sternen.
- Rückkehr-Modus: ein gepunkteter „Rückweg“-Bogen über die letzten 1–2 Stempel („Kurz zurück, dann weiter“). Nach der Auffrischung springt der Pin wieder nach vorn.

## Wiedereinstieg nach einer Pause

Neu: src/lib/comeback.js, reine Funktionen mit Tests und festen Datumswerten.

ERKENNUNG
- lastActiveDay = größtes Datum VOR heute mit XP > 0 in xpByDate (src/useProgress.js:23), ergänzt durch das neue Feld `lastActive`, das awardXp mitschreibt (src/useProgress.js:267). Weil nur Tage vor heute zählen, springt gap nicht nach der ersten XP des Tages auf 0. Genau diesen Fehler hatte die Variante ohne Feld.
- gap = heute − lastActiveDay.
- Beim Start einer Rückkehr wird `comebackAt` = heute gespeichert, nach Abschluss des Ablaufs `comebackDone` = heute. Daraus berechnen sich Wiedereinstiegswoche und „schon erledigt“ stabil über mehrere Tage.

STUFEN
- gap 0–3: normal.
- 4–13 „Kurze Pause“: Willkommens-Karte statt Heute-Kopf („Schön, dass du wieder da bist – 9 Tage. Heute ca. 6 Min. Auffrischung.“), 15 priorisierte Karten, danach normaler Betrieb.
- 14–41 „Pause“, Mini-Ablauf:
  (1) „Was bisher geschah“: die letzten 3 Story-Beats des zuletzt abgeschlossenen Kapitels mit Audio (StoryJournal wiederverwenden, src/screens/reise.jsx:475-518);
  (2) 20 Karten, davon ≥ 70 % Satz- und Wortkarten der letzten beiden Etappen, höchstens 3 Kana;
  (3) die zuletzt gemeisterte Szene noch einmal sprechen (DialogPlay, ohne XP-Bonus).
- ≥ 42 „Lange Pause“: vorab ein optionaler, abbrechbarer Kurz-Test mit 12 Aufgaben (je 4 aus den letzten 3 Etappen: Satz hören → Bedeutung, Deutsch → Satz bauen, Szenenantwort wählen). Je Etappe gilt:
  - unter 50 %: `etappeStatus[eX] = 'auffrischen'`. Satzset und Szene dieser Etappe werden als nächste Aktion empfohlen, der Stempel verblasst;
  - 50–80 %: normal;
  - über 80 %: die überfälligen Karten dieser Etappe werden ohne Einzelabfrage auf due = heute + 3…10 Tage gestaffelt. Die Intervalle werden nicht halbiert, Erfolg wird also nicht bestraft.
  Danach folgt der Ablauf der Stufe „Pause“.
- In allen Stufen gibt es keine Sperre. „Weiter auf der Reise“ bleibt als Zweitknopf antippbar, wird aber erst nach dem Ablauf wieder Primärknopf.
- In der ersten Ansicht erscheinen kein „0 🔥“ und keine Gesamt-Fällig-Zahl.

RÜCKSTAND GLÄTTEN (ab 4 Tagen, einmalig)
spreadBacklog(keys) in src/useProgress.js nach dem Muster von scheduleNew (src/useProgress.js:375-388): Fällige Karten, die nicht in der Sitzung waren, bekommen nach Priorität due = heute + 1 + floor(i/15), höchstens über 14 Tage. Karten werden nur nach hinten verschoben, nie nach vorn. Ein einziger setDoc-Merge, im selben Schreibvorgang wie comebackDone. Die UI zeigt dann „Rückstand wird über N Tage verteilt“ statt „205 fällig“.

WIEDEREINSTIEGSWOCHE
Ab Stufe „Pause“ wird der Tagesumfang 5 Tage lang halbiert (aus comebackAt berechnet, z. B. 30 → 15 Karten, Tagesziel 200 → 100 XP). Der Wochenchart zeigt Pausenwochen als „Pause“ statt als leere Balken (src/screens/fortschritt.jsx:48).

MOTIVATION OHNE DRUCK (DIDAKTIK.md:16)
„Aktive Tage diese Woche x/7“ und „Lerntage gesamt“ statt Tage in Folge. bestStreak wird aus xpByDate abgeleitet (src/lib/stats.js). Die Abzeichen „3-/7-Tage-Serie“ messen sich daran und gehen nicht mehr verloren (heute src/screens/fortschritt.jsx:94-95).

SM-2 FÜR RÜCKKEHRER (letzter Schritt, src/useProgress.js:127-166)
- Optionales `lr` (letzte Bewertung) im srs-Eintrag. Fehlt es, gilt due − interval.
- Beim Erfolg: interval = max(round(interval·ease), round(elapsed·0,8)).
- Nach einem Rückfall setzt das Flag `lapsed` das nächste Bestehen auf höchstens 7 Tage statt ca. 59 (relaxedLapseInterval 30 × 1,96).
- Kapitel-Sterne: Der Bestwert bleibt als Trophäe. Die Darstellung auf der Karte verblasst bei stark überfälligen Kapitelkarten. shouldTypeSentence (src/lib/chapters.js:139-144) nutzt eine nach Überfälligkeit abgewertete Stufe.

## Lernstand bleibt erhalten

Grundsatz: nur ergänzen, nichts umbenennen oder löschen, kein einmaliger Migrationslauf. Ableitungen geschehen zur Laufzeit. Der Firestore-Doc users/{uid} (Pfad über progressPath in src/lib/lang.js) bleibt für alte und neue Clients lesbar. useProgress.js wird auch von src/ne/NepaliApp.jsx genutzt, deshalb gibt es dort nur optionale Felder und neue Funktionen. dueKana bleibt als Alias von dueItems bestehen.

1) Stationen
Alle IDs (h*, k*, wb*, g*, c*, d*, dr*, t-*) und alle completed*-Listen bleiben unverändert. Etappen und neue Reihenfolge stehen nur in src/data/path.js bzw. src/data/stages.js. Ein Fixture-Schnappschuss aller heutigen 101 IDs in src/data/path.test.js stellt sicher, dass keine ID verschwindet.

2) Zustandsregel (Schritt 0, vor jedem Umsortieren)
stationStates in src/lib/path.js:
- Ein unerledigter Knoten VOR dem am weitesten erledigten Knoten ist 'open' („nachholbar“, Badge „neu“), nicht current, und sperrt nichts.
- Knoten mit optional:true ('talk', Kurz-Test) blockieren nie.
- Ein Etappen-Check gilt als „erlassen“, wenn alle Stationen der Etappe oder danach schon erledigt sind. Das wird abgeleitet, nicht geschrieben, und nur angeboten („Stempel abholen“).
- Erklär-Sheet beim ersten Start nach der Neuordnung: „Deine Reise wurde neu geordnet – nichts ist verloren.“

3) SRS
- Alle bestehenden Schlüssel (Kana, Kanji, Kapitel-Vokabeln, extraPhrases, g:<id>) bleiben.
- Kana werden nur per Filter stillgelegt, die Regel lässt sich jederzeit umkehren.
- Neue Satzkarten `s:<id>` werden für schon erledigte Szenen und Kapitel über scheduleNew mit höchstens 8 pro Tag eingeplant (im useEffect von src/TabiApp.jsx:31-38). Es entsteht kein Fällig-Berg. Schritt 1 (Deckel) kommt zwingend vor Schritt 7.
- Optionale Felder `lr` und `lapsed` stören alten Code nicht.

4) Nur zwei Stellen schreiben in Bestehendes
spreadBacklog (nur `due`, nur nach hinten) und completedTalks per arrayUnion ('gt-<id>').

5) Neue optionale Felder in DEFAULT_PROGRESS
lastActive, comebackAt, comebackDone, etappeStatus {}, checks {eX: {best, at}}, damit reset/emptyProgress sie mitleert (src/useProgress.js:31-34). Settings: dailySize (beim ersten Start aus dailyGoal abgeleitet: ≤ 120 klein, ≤ 250 mittel, sonst groß). standardReview bleibt gespeichert, wird aber nicht mehr gelesen. roundSize/freeSize bleiben intern.

6) Alte PWA-Clients
Sie ignorieren s:-Schlüssel und neue Felder. Abweichende Fällig-Zahlen bis zum Update sind harmlos. Zusätzlich wird die Version angehoben, damit der Service-Worker-Update-Hinweis greift.

7) Absicherung
src/lib/migration.test.js mit einem echten, anonymisierten Fortschritts-Snapshot und zwei synthetischen Profilen (Anfänger, Stand c20). Erwartungen:
- keine erledigte Station wird gesperrt,
- current liegt nicht vor dem bisherigen Stand,
- das Wiederholungsdeck ist ≤ Deckel,
- alle IDs existieren im neuen PATH.
Zusätzlich laufen die Nepali-Tests als Regression mit.

## Umsetzungsschritte

### 0 · Sicherheitsnetz: reine Pfadlogik, Integritätstests, Kulissen-Fix (Aufwand M)

**Dateien:** src/lib/path.js, src/lib/path.test.js (neu), src/data/path.js (theme je Welt), src/data/path.test.js (neu, ID-Schnappschuss), src/lib/migration.test.js + test/fixtures/progress-*.json (neu), src/screens/reise.jsx, ARCHITECTURE.md (§504 dialog-Typ, §311 Abhängigkeit)

Diese Funktionen werden aus src/screens/reise.jsx:623-673 herausgezogen: stationStates (inklusive Regel 'open'/optional/erlassen), nextOpenIndex, layoutMap, goalStars und etappeProgress, nach dem Muster src/ne/lib/path.js. BAND_THEMES entfällt. Integritätstests: Jede ID existiert, jeder Inhalt kommt genau einmal im Pfad vor, jede Welt hat ein theme, die von dialogGate verlangte Grammatik liegt vor der Szene, und der heutige ID-Schnappschuss ist vollständig enthalten. Prüfbar mit vitest. Sichtbar ändert sich nur die korrekte Kulisse für 会話の力 und さよなら.

### 1 · Die eine Wiederholung: gedeckelt, priorisiert, überall gleich (Aufwand M)

**Dateien:** src/lib/reviewPlan.js + Test (neu), src/lib/reviewSession.js + Test (neu, JA-Fassung nach src/ne/lib/reviewQueue.js), src/screens/ueben.jsx (SRSQuiz, MixQuiz), src/TabiApp.jsx (goToReview → startReview), src/screens/reise.jsx, src/screens/fortschritt.jsx, src/useProgress.js (dueItems + Alias dueKana, Deckel-Setting)

buildReviewDeck mit Deckel und Priorität (Sätze > Wörter der Etappe > übrige > Grammatik > max. 3 Kana). Alle 8 Einstiege starten dieselbe Sitzung, standardReview wird ignoriert. Am Ende „Für heute geschafft“ plus „10 weitere“. Tests: Deckel, Reihenfolge, die Fällig-Zahl sinkt um die bewerteten Karten. Ist schon allein auslieferbar und behebt das größte Loose End.

### 2 · Wiedereinstieg: Erkennung, Willkommens-Ablauf, Rückstand glätten, sanfter Streak (Aufwand M)

**Dateien:** src/lib/comeback.js + Test (neu), src/lib/stats.js + Test (neu, computeStats aus src/useProgress.js:175-195 plus bestStreak und activeDaysThisWeek), src/useProgress.js (lastActive in awardXp, comebackAt/comebackDone, spreadBacklog), src/components/reise/WelcomeBack.jsx (neu), src/screens/reise.jsx, src/screens/fortschritt.jsx

Stufen 4/14/42 Tage. Ablauf aus Story-Rückblick, 15/20 Karten und Szene. Kurz-Test ab 42 Tagen mit etappeStatus. spreadBacklog mit 15 pro Tag, nur nach hinten, atomar mit comebackDone. Wiedereinstiegswoche (5 Tage halber Umfang). Serien-Abzeichen an bestStreak. Tests mit festen Datumswerten, z. B. Profil mit 230 Karten und 8 Wochen Pause: Deck ≤ 20, Rest verteilt, keine Karte wird vorgezogen, gap bleibt nach der ersten XP des Tages stabil.

### 3 · Heute-Kopf mit nextAction statt Stapel (Aufwand M)

**Dateien:** src/lib/today.js + Test (neu: nextAction), src/components/reise/TodayBar.jsx (neu), src/components/reise/StationSheet.jsx (neu), src/screens/reise.jsx (Kopf 711-753, Auto-Scroll 549-553, Klick 796-810), src/TabiApp.jsx (Lade-Tor über loading)

Ein einzeiliger, fixierter Kopf mit EINER Aktion: Rückkehr > Wiederholen bei ≥ 15 bzw. > 2× Deckel > Weiter > Frei sprechen, dazu ein Zweitknopf ohne Sperre. Ersetzt Kapitel-Bremse und BrakeSheet. Scrollen erst nach dem Laden, „Zu meiner Station“ per IntersectionObserver. Einheitliches StationSheet für erledigte Stationen. Tests für die Rangfolge von nextAction, danach Sichtprüfung im Browser auf 360 und 480 px.

### 4 · 3 Tabs: Üben in 3 Gruppen, „Mein Japanisch“, Einstellungen ordnen (Aufwand M)

**Dateien:** src/TabiApp.jsx (Tabs reise/ueben/meinjapanisch, Header nur ⚙), src/screens/ueben.jsx (Menü 810-846, DialogHub-Freischaltung über stationStates), src/screens/meinjapanisch.jsx (neu, aus src/screens/lernen.jsx und src/screens/fortschritt.jsx), src/screens/settings.jsx (Lernen/Gespräch/Konto, dailySize, Abmelden und Zurücksetzen)

Gruppen Wiederholen · Situationen · Werkzeuge (eingeklappt, Kana-Drills nur bei schwachen Kana aufgeklappt). Mein Japanisch mit Kann-Liste (vorerst nach Welten), Satzbuch als Standard (extraPhrases, CardNotes), Nachschlagen mit „gelernt“-Marke und einer Statistik-Karte. Fällig, Level und Streak erscheinen je nur an einer Stelle. Reine UI-Umstellung ohne Datenänderung, Sichtprüfung.

### 5 · Eine Karteikarte und <NextStep> (Aufwand M)

**Dateien:** src/components/Flashcard.jsx (neu), src/hooks/useReview.js (neu), src/components/ui.jsx (NextStep), src/screens/ueben.jsx (SRSQuiz, MixStep, GrammarSrsCard), src/screens/reise.jsx (ChapterPractice 325-399), src/screens/talk.jsx (485), src/components/ueben.jsx

Ersetzt die vier Kartenkopien. Richtungswahl JP→DE und DE→JP ab Stufe 2, CardNote überall. Jeder Abschluss zeigt den nächsten Schritt aus nextAction, und der Rücksprungtext in DialogPlay richtet sich nach dem Kontext. Komponententests für die Richtungswahl und die „nur fällig bewegt den Plan“-Regel.

### 6 · Fehler mit Folgen, Szenen-Stufen, Talk-Knoten, Grammatik sprechen speichern (Aufwand M)

**Dateien:** src/screens/reise.jsx (ChoiceStep 93, ChapterPlayer 261-264, onFreeTalk 609-613), src/screens/players.jsx (DialogPlay 731, 765-800: Modus 'listen', ≥ 2/3), src/lib/dialog.js (sceneMastered, listenQuestion + Test), src/lib/talk.js, src/lib/path.js (Typ 'talk', optional), src/data/path.js (t-dX nach jeder Szene), src/screens/ueben.jsx (GrammarTalkHub 718-760)

Falsche Kapitelschritte kommen in einem Nochmal-Block (höchstens 3). Eine Szene gilt erst ab 2/3 als gemeistert, talkGate öffnet sich danach. Die Hörstufe erzeugt ihre Verständnisfrage automatisch. Talk wird ein optionaler Knoten auf der Reise. 'gt-<id>' mit einmaligem Bonus und einer Bewertung auf g:<id>. Tests für sceneMastered, listenQuestion und den einmaligen Bonus, dazu ein Migrationstest, dass bestehende Abschlüsse gültig bleiben.

### 7 · Satzkarten als SRS-Kern (Aufwand L)

**Dateien:** src/data/sentences.js (neu, stabile IDs, Furigana-Tokens, etappe, source, slots), src/lib/sentences.js + Test (neu), src/lib/buildTiles.js + Test (neu, Ablenker), src/lib/learned.js (s:-Karten), src/data/phrases.js (geht in sentences.js auf, lernen.jsx liest von dort), src/components/Flashcard.jsx (Satzmodus Hören/Bauen/Sprechen mit Fallback), src/screens/ueben.jsx (Satzbau-Pool, XP, Bewertung), src/TabiApp.jsx (scheduleNew für Bestandsnutzer)

**Offener Punkt aus Schritt 1:** Versionsanhebung für den Service-Worker-Update-Hinweis („Lernstand bleibt erhalten“ 6) spätestens hier mit den s:-Karten erledigen, sonst in Schritt 13.

Satzkarten entstehen mit ihrer Station. Für bereits Erlebtes werden höchstens 8 pro Tag eingeplant. Ablenker gibt es automatisch für alle build-Schritte. Tests: IDs eindeutig und stabil, keine Dopplung mit extraPhrases, Ablenker unterscheiden sich von der Lösung, Einplanung gestaffelt, Fallback ohne SPEECH_INPUT_SUPPORTED.

### 8 · Kana über Wörter und Stilllegung, Station für kleine Zeichen (Aufwand M)

**Dateien:** src/data/kana.js (Feld words je Lektion, neue Lektion hx1 Dakuten/Yōon/っ/ー ohne Strichdaten), src/screens/players.jsx (LessonPlayer 152-202 Hilfen optional, QuizStep 23-40 Wortquiz), src/lib/learned.js (isRetiredKana + Test), src/lib/reviewPlan.js, src/data/path.js (hx1 vor c1, wird für Bestandsnutzer 'open')

Das Quiz fragt Wort hören → wählen und Wort → Bild/Bedeutung ab. Stilllegung bei Stufe ≥ 3 oder bei ≥ 3 Wortkarten mit Stufe ≥ 2, Verwechslungspaare bleiben. Datentest: Jede Wortliste nutzt nur bereits bekannte Zeichen. Test: Profil mit allen 92 Kana hat einen Kana-Anteil im Deck unter 5 %.

### 9 · Karte Stufe A: Hierarchie, Emojis, Labels, Einklappen (Aufwand M)

**Dateien:** src/components/reise/JourneyMap.jsx (neu, aus reise.jsx gelöst), src/lib/path.js (pathNodeMeta mit Größe, Emoji, shortDe), src/data/chapters.js und src/data/dialogs.js (Feld emoji), src/data/grammar.js (Feld shortDe), src/lib/scene.jsx (slice, Versatz)

Drei Knotengrößen, zweizeilige Labels, Nebel ab dem 4. gesperrten Knoten, Fortschritt je Abschnitt, erledigte Abschnitte eingeklappt, Gipfel antippbar. layoutMap-Tests für Höhe und Einklappen, danach Sichtprüfung auf 360 und 480 px.

### 10 · Pfad nach 10 Alltags-Etappen neu ordnen (Aufwand M)

**Dateien:** src/data/stages.js (neu: place, title, emoji, theme, canDo, canDoJp, x/y), src/data/path.js (Zuordnung laut Lernlogik B, Typ 'check'), src/lib/path.js (isNodeDone für check und erlassen), src/data/grammar.js (GRAMMAR_ORDER aus PATH ableiten), src/data/chapters.js (nur deutsche story-Texte c3–c7 an „Fuji als Ausflug“ angleichen)

Gleiche IDs, neue Anordnung: Kana als Trittsteine, höchstens 2 Grammatik-Stationen am Stück, g11/g24/g25 vor Restaurant und Bahn, 会話の力 aufgelöst, c16 am Ende, eine Ankunft. Das behebt die Abweichungen g23/g24/g25/g29. Die Integritätstests aus Schritt 0 (jede ID genau einmal, Grammatik vor Szene) und der Migrationstest (Stand-c20-Profil wird nicht zurückgeworfen) müssen grün sein.

### 11 · Etappen-Übersicht und Etappen-Check (Aufwand L)

**Dateien:** src/components/reise/JourneyOverview.jsx (neu), src/components/reise/StageTrail.jsx (neu), src/components/reise/Stamp.jsx (neu), src/lessons/StageCheck.jsx (neu), src/screens/reise.jsx (nur noch Komposition; ChapterSheet und StoryJournal nach src/components/reise/sheets.jsx), src/screens/meinjapanisch.jsx (Kann-Liste nach Etappen)

SVG-Route mit 10 Eki-Stempeln, Ringen, Pin, Kann-Satz und Beispielsatz. Detailspur je Etappe. Check mit 8–10 Satzkarten, bestanden ab 70 %, für alte Etappen erlassen. Rückweg-Bogen im Rückkehr-Modus. Tests für etappeProgress und die Check-Logik, danach Sichtprüfung. Die Übersicht kann vorab hinter einem Einstellungs-Schalter laufen.

### 12 · Inhalte: Gespräche für späte Etappen, Alltagsfelder, Kanji mit Furigana (Aufwand L)

**Dateien:** src/data/dialogs.js (Furigana-Schreibweise, neu d10 Smalltalk, d11 Verabreden mit 〜ませんか, d12 Sommerfest), src/data/talks.js (t-d10 bis t-d12), src/data/sentences.js (Konbini 温めますか/袋, Bahn 乗り換え/番線/改札, ひとり/ふたり/何名様, Preise wie 1.280円, Schilder 入口/出口/営業中/押/引), src/lib/dialog.js (tokenGrammarId über g9 hinaus), Audio über die Azure-Pipeline wie im Commit 032ad4d

Reine Datenarbeit auf der stabilen Logik. Neue Stationen erscheinen für Bestandsnutzer als „neu · nachholbar“. Datentests: Jede neue Szene hat einen Talk, jeder Satz hat Audio oder TTS-Fallback, und die Grammatik jeder Szene liegt im Pfad davor.

### 13 · SM-2-Korrektur, Aufräumen, Doku (Aufwand M)

**Dateien:** src/lib/sm2.js + Test (neu, aus src/useProgress.js:127-166 gelöst: lr, lapsed, Überfälligkeit), src/lib/chapters.js (aktuelle Stufe für shouldTypeSentence, verblassende Sterne), Kommentar-Leichen (src/screens/reise.jsx:546/757, src/screens/players.jsx:398), ARCHITECTURE.md, DIDAKTIK.md (§1 Etappen, §4 Übungstabelle, Wiedereinstieg), TODO.md

Bewusst der letzte Schritt. Tests: nach einem Rückfall ergibt das nächste Bestehen ≤ 7 Tage, überfällig Gekonntes bekommt ≥ 0,8·elapsed, fehlendes lr fällt auf due − interval zurück, und das Verhalten für Nepali-Aufrufe bleibt unverändert. Erledigte TODO-Punkte werden gestrichen.

## Risiken

- Geteilter Code mit dem Nepali-Zweig (useProgress.js, lib/scene.jsx, lib/progress.js): Deshalb gibt es nur optionale Felder und neue Funktionen, dueKana bleibt als Alias, die Review-Sitzung bekommt zunächst eine JA-Fassung statt eines neutralen Kerns, und bei jedem Schritt laufen alle Tests (aktuell 570, davon 29 ne-Dateien) samt src/ne/imports.test.js mit.
- Umordnung des Pfads (Schritt 10) und eingefügte Stationen könnten Bestandsnutzer scheinbar zurückwerfen (Regel in src/screens/reise.jsx:637-641). Gegenmittel: die Regel 'open'/optional/erlassen aus Schritt 0, der Migrationstest mit echtem Snapshot und das Erklär-Sheet „nichts ist verloren“.
- Story-Kontinuität: Wenn c3–c6 als Fuji-Ausflug hinter Tokyo wandern, müssen die deutschen story-Texte (u. a. c7 „Ankunft in Tokyo“, src/data/chapters.js:221) von Hand angepasst werden, sonst wirkt die Erzählung sprunghaft.
- Grammatik-Abhängigkeiten der Szenen (dialogGate/tokenGrammarId) können durch die Umordnung verletzt werden, zum Beispiel wenn g9 nach hinten rückt. Gegenmittel: ein Integritätstest „Grammatik liegt vor der Szene“, bei Verstoß wird die Zuordnung angepasst.
- Satzkarten könnten den Stapel aufblähen. Gegenmittel: Schritt 1 (Deckel) muss vor Schritt 7 kommen, und die Einplanung ist auf 8 pro Tag gestaffelt.
- spreadBacklog verschiebt viele due-Werte auf einmal. Gegenmittel: nur fällige Karten und nur nach hinten, ein einziger Merge-Write zusammen mit comebackDone, Unit-Tests.
- Spracherkennung (src/lib/speech.js) funktioniert zuverlässig nur in Chrome/Android. Das Format Sprechen ist deshalb nie Pflicht und fällt automatisch auf Bauen zurück, auch im Etappen-Check.
- Die Kana-Stilllegung könnte wackelige Zeichen verdecken. Gegenmittel: Verwechslungspaare bleiben im Stapel, „Schrift auffrischen“ öffnet sich bei Lesefehlern automatisch, und die Regel ist rein lesend und damit umkehrbar.
- Strengere Szenen-Wertung (2/3) und Nochmal-Blöcke können frustrieren. Gegenmittel: bestehende Abschlüsse bleiben gültig, höchstens 3 Wiederholschritte, der zweite Versuch zeigt Hilfen.
- Die drei Gott-Screens (reise.jsx 854, ueben.jsx 850, players.jsx 950 Zeilen, viele Inline-Styles, keine UI-Tests): Pro Schritt wird nur die betroffene Komponente herausgelöst (TodayBar, JourneyMap, Flashcard), kein Big-Bang-Umbau, und nach jedem UI-Schritt gibt es eine Sichtprüfung im Browser.
- Der Inhaltsaufwand (Wortlisten je Kana-Zeile, ca. 120 Kernsätze, Kann-Sätze, Emojis, shortDe, 3 neue Szenen mit Audio) ist groß. Die Schritte 0–11 funktionieren ohne die Inhalte aus Schritt 12. Bis dahin übernimmt in E8/E9 „Grammatik sprechen“ den Sprechen-Block.

## Begründung

Beide Jurys haben „risiko-zuerst“ als Basis gewählt (Technik: Machbarkeit 9, Risiko 8,5; Didaktik: 9/9). Der Grund: Der Lernstand hängt an IDs (src/useProgress.js:14-27, src/lib/path.js:7-14), deshalb lässt sich der Umbau in einzeln auslieferbaren Stufen machen. Das größte Ärgernis kommt zuerst dran: Der Knopf „X fällig“ baut die fälligen Karten kaum ab (src/lib/mix.js:13-31, src/useProgress.js:65).

Die Basis hatte drei Schwächen, und für jede habe ich eine Idee aus den anderen Konzepten übernommen:

1) Wunsch 6 war nur halb erfüllt, weil die Kana-Welten bloß umbenannt wurden. Übernommen aus „alltag-zuerst“: die echte Neuordnung nach Alltagssituationen, die Hörstufe vor dem Sprechen, eine zentrale sentences.js mit stabilen IDs (statt s:<jp> oder s:<dialogId>-<turn>, die bei Textänderungen verwaisen) und automatische Ablenker beim Satzbau.
Die Etappenliste habe ich gegen src/data/path.js vollständig neu aufgestellt. Damit sind auch die Lücken der Vorlagen geschlossen: g3 fehlte in „alltag-zuerst“, und in „lerner-zuerst“ fehlten c7, d2, d3, dr1, dr2, g3, g4, g5, g7, wb4, wb8 und wb9. Außerdem liegt die Station für kleine Zeichen jetzt wirklich vor c1.

2) Es blieben 4 Tabs. Übernommen: Bibliothek und Fortschritt werden zu „Mein Japanisch“ zusammengelegt, der Üben-Tab bleibt als freier Zugang.

3) Der Wiedereinstieg „ohne Schema-Änderung“ hatte einen Fehler. Die Pause wurde aus dem letzten Tag mit XP berechnet, und die zählte schon nach der ersten Karte des Tages wieder als 0. Behoben, indem nur Tage vor heute zählen und lastActive, comebackAt und comebackDone gespeichert werden (Idee aus „lerner-zuerst“).

Weitere Übernahmen aus „lerner-zuerst“:
- die Regel „mehr als 2× Deckel fällig → Wiederholen ist die Empfehlung“ als Ersatz für die wirkungslose Kapitel-Bremse,
- Talk- und Check-Knoten, wobei der Check für bereits durchlaufene Etappen als „erlassen“ gilt,
- dailySize statt drei Zahlenwerten,
- der Migrationstest mit einem echten Snapshot.

Bewusst nicht übernommen:
- die harte Sperre neuer Stationen nach einer Pause,
- das Halbieren der Intervalle bei über 80 % Trefferquote im Kurz-Test,
- das komplette Abschaffen des Üben-Tabs,
- die grobe Kana-Stilllegung „Skript komplett“.

Die Reihenfolge der Schritte sorgt dafür, dass kein Lernstand verloren geht: Erst kommen Zustandsregel und Deckel, dann Satzkarten und Umordnung. Jeder Schritt ist mit Vitest prüfbar, UI-Schritte zusätzlich per Sichtprüfung.

Geprüft habe ich in diesem Durchlauf nur src/data/path.js. Die Tests habe ich nicht selbst ausgeführt, die Zahl 570 stammt aus der Code-Analyse. Alle übrigen Datei:Zeile-Angaben stammen aus den Analysen.

## Offene Fragen

- Story: Darf der Natur/Fuji-Block (c3–c6) als „Ausflug“ hinter Tokyo wandern, so dass die deutschen Erzähltexte angepasst werden müssen? Oder soll die heutige Erzählreihenfolge unangetastet bleiben, und die Etappen fassen nur die bestehenden Welten zusammen (weniger Alltagsnähe am Anfang)?
- Auf welchem Gerät und in welchem Browser lernst du überwiegend? Davon hängt ab, ob „Sprechen“ (Spracherkennung nur Chrome/Android) ein Kernformat der Satzkarten und Checks wird oder nur eine Zusatzoption.
- Soll der Streak ganz durch „aktive Tage diese Woche“ ersetzt werden, oder willst du die Tage-in-Folge-Zahl zusätzlich behalten?
- Ist dir die strengere Wertung recht? Szene erst ab 2/3 richtig „gemeistert“, falsche Kapitelschritte werden am Ende wiederholt.
- Wie viel Wiederholung pro Tag ist für dich realistisch? Vorschlag: klein 15, mittel 30, groß 45 Karten, Standard mittel.
- Sollen für die neuen Inhalte (ca. 120 Kernsätze, d10–d12) wieder Azure-Aufnahmen erzeugt werden (Kosten und Key wie beim Nepali-Audio), oder reicht zunächst die Gerätestimme?

## Anhang: wichtigste Analysebefunde

### navigation

Die App hat 4 Tabs (Reise, Bibliothek, Üben, Fortschritt) und dazu einen Einstellungs-Pseudo-Tab hinter dem Zahnrad. Fast jede Lernaktivität ist aber über 2 bis 5 Wege erreichbar: Allein „Wiederholen“ hat 8 Einstiege, Dialoge und Grammatik haben je 3 bis 4. Der Startbildschirm (Reise) stapelt Titel, Erklärtext, Tageszielring, Streak, Fällig-Zähler, Weiter-Knopf, Fortschrittsbalken, Geschichte-Knopf und eine Karte mit 119 Stationen in 19 Welten. Das automatische Scrollen zur aktuellen Station schiebt genau diesen Kopfbereich aus dem Bild. Üben ist ein flaches Raster aus 9 gleichrangigen Kacheln ohne Empfehlung, 3 davon sind reine Einzel-Kana-Drills. Auch die Standard-Wiederholung „Gemischt“ besteht zu etwa 3/5 aus Kana-Aufgaben und arbeitet die angezeigten fälligen Karten gar nicht gezielt ab. Freies Sprechen (KI-Gespräch) ist nur tief verschachtelt unter Üben → Rollenspiel zu finden und liegt nicht auf der Reise. Einen Wiedereinstieg nach einer Pause gibt es an keiner Stelle. Navigationskarte (Tab → Unterbereiche → Overlays): [Header] Level-Pille, ⚙ → Einstellungen (Sprache, Standard-Wiederholung, Szenen-Optionen, KI-Gespräch, API-Keys, Zahlenwerte, Admin-Freigabeliste), Abmelden. [旅 Reise] DailyStrip (Fällig → Üben), Weiter-Knopf oder Bremse → BrakeSheet (→ ChapterPractice oder Üben), Deine Geschichte → StoryJournal, Karte → Station: Kana → LessonPlayer, Wort → BlockCourse, Grammatik → GrammarLesson, Kapitel → ChapterPlayer (erledigt: ChapterSheet → ChapterPractice oder erneut erleben), Dialog → DialogPlay (ohne Übergang ins freie Gespräch). [辞書 Bibliothek] 4 Umschalter Kana/Wörter/Grammatik/Phrasen → LibSheet-Details, nur lesen. [練習 Üben] Fällig-Banner und 9 Kacheln: Gemischt, SRS, Fleiß, Erkennen, Hören, Tippen, Satzbau, Rollenspiel → DialogHub → DialogPlay oder TalkPlay, Grammatik sprechen → GrammarTalkHub → TalkPlay. [進歩 Fortschritt] 7 Karten (XP/Level/Streak, Woche, Level-Balken, XP-Chart, Vokabel-Stufen → Üben, Fertigkeiten, 18 Abzeichen) und den Knopf zum Zurücksetzen.

- **„Wiederholen“ hat 8 verschiedene Einstiege mit unterschiedlichem Verhalten** (src/TabiApp.jsx:43; src/useProgress.js:65; src/screens/reise.jsx:57, 466, 734, 437, 302; src/screens/fortschritt.jsx:222; src/screens/ueben.jsx:788, 811-813): Einstiege: DailyStrip „X fällig →“, „Alles gemeistert – Wiederholen“, BrakeSheet „Alle fälligen Karten wiederholen“, Fortschritt-Knopf, Üben-Fällig-Banner, die Kacheln Gemischt, SRS und Fleiß, dazu ChapterPractice über ChapterSheet und BrakeSheet. Die Reise- und Fortschritt-Knöpfe starten über goToReview die Einstellung standardReview (Vorgabe 'mix'). Das Banner im Üben-Tab startet dagegen immer 'srs'. Gleich beschriftete Knöpfe („X fällig“) führen damit je nach Tab in verschiedene Übungen. Dass ChapterPractice eine dritte, eigene Kartenansicht in reise.jsx ist, verstärkt das noch.
- **Der Fällig-Knopf startet „Gemischt“, das die fälligen Karten nicht gezielt abarbeitet** (src/lib/mix.js:13-16, 24-31; src/useProgress.js:65; src/screens/reise.jsx:31, 57): buildMixTasks erzeugt roundSize zufällige Aufgaben. Davon sind erkennen, hoeren und tippen (3 von 5 Typen) reine Einzel-Kana-Aufgaben. 'karte' zieht ein beliebiges gelerntes Item statt eines fälligen. Wer auf „37 fällig →“ tippt, bekommt etwa 10 gemischte Aufgaben mit überwiegend Kana-Drills, und der Fällig-Zähler sinkt kaum. Das ist ein Loose End und widerspricht direkt Ziel 6 (weg von Einzel-Kana).
- **Startbildschirm überladen, und das Auto-Scroll versteckt den Kopf** (src/screens/reise.jsx:551-553, 711-753, 784-850; src/TabiApp.jsx:83-86): Auf der Reise stehen untereinander: Überschrift, Erklärsatz, DailyStrip (Ring, XP, Streak, Fällig), Weiter- oder Bremse-Knopf, Fortschrittsbalken, „x/119 Stationen“, Geschichte-Knopf, darunter die Karte mit 119 Stationen und 19 Weltüberschriften. Beim Laden scrollt scrollIntoView({block:'center'}) zur aktuellen Station. Ab etwa Welt 3 verschwinden damit Tagesziel, Weiter-Knopf und Fällig-Hinweis aus dem sichtbaren Bereich. Level steht zusätzlich im Header, Streak und Level auch in Fortschritt.
- **Kein Wiedereinstieg nach einer Pause** (src/screens/reise.jsx:27-66, 655-656, 725-737; src/lib/chapters.js (weakChapterList/BRAKE_LIMIT)): Es gibt keine Erkennung von Inaktivität und keinen Willkommen-zurück-Ablauf (grep nach lastSeen, Pause, „Willkommen zurück“ ohne Treffer). Nach Wochen Pause zeigt DailyStrip Streak 0 und einen eventuell dreistelligen Fällig-Zähler. Der Weiter-Knopf führt zur nächsten neuen Station, sofern die Kapitel-Bremse nicht greift. Die Bremse zählt nur Kapitel-Sterne, sie berücksichtigt weder Zeitabstand noch fällige Menge.
- **Üben ist ein flaches Raster aus 9 gleichrangigen Kacheln: zu viele Entscheidungen, Fokus auf Kana** (src/screens/ueben.jsx:221, 335, 240, 810-820, 833-846; src/screens/lernen.jsx:241-242): Gemischt, SRS und Fleiß sind drei Varianten derselben Wiederholung. Erkennen, Hören und Tippen nutzen ausschließlich completedKanaList, also nur Einzel-Kana, nie Wörter oder Sätze. Satzbau nutzt nur Grammatik-Beispiele. Rollenspiel und Grammatik sprechen stecken als Hubs mit eigenen Unterlisten dazwischen. Es gibt keine Empfehlung, was jetzt sinnvoll ist. Der Hinweistext verweist auf einen „Lernen“-Tab, der als Lernort nicht mehr existiert, weil Lernen jetzt die Bibliothek ohne Lektionen ist.

### uebungen

Tabi hat 9 Übungsmodi im Üben-Tab, 5 Stationstypen auf der Reise, 10 Schritt-Arten in den Kapiteln, 2 Arten von KI-Gesprächen sowie die Kapitel-Übung, das Aufwärmen vor Szenen und die Bibliothek. Die Karteikarte ist dabei viermal fast gleich nachgebaut. Der größte offene Punkt: Der Knopf „X fällig →“ startet in der Standardeinstellung die gemischte Wiederholung. Diese zieht ihre Karten zufällig, und 3 der 5 Aufgabenarten sind reine Kana-Übungen. Die fälligen Karten werden dadurch kaum abgebaut, und Kana bleiben bis Kapitel 28 der Kern der Wiederholung. Sätze (aus Dialogen, Kapiteln und Grammatik-Beispielen) und die 50 PHRASES kommen nie als eigene SRS-Karte vor. Fehler in Kapiteln und Szenen haben keine Folgen: Eine Szene gilt bei 0/3 richtigen Antworten als „gemeistert“. Die Free-Talks erreicht man nur über Üben → Rollenspiel, nie von der Reise aus. Die Welten 友達・一 bis 会話の力 (12 Kapitel, 16 Grammatik-Themen) haben keine einzige Gesprächs-Szene. Jeder Abschluss führt mit einem „Fertig/Zurück“ ohne nächsten Schritt aus der Übung heraus. Für den Wiedereinstieg fehlt jede Begrenzung: Nach einer Pause enthält die SRS-Sitzung ALLE fälligen Karten.

- **Der Knopf „X fällig →“ baut die fälligen Karten nicht ab** (src/screens/reise.jsx:30-31, 57-60; src/TabiApp.jsx:43; src/useProgress.js:65; src/lib/mix.js:24-31; src/screens/ueben.jsx:420-425): DailyStrip zeigt die Zahl der fälligen Karten, der Knopf ruft goToReview auf. Das startet settings.standardReview, und der Standardwert ist 'mix'. buildMixTasks wählt den Aufgabentyp zufällig aus 5 Typen. Nur 'karte' berührt das SRS, und diese Karte ist rand(learnedAll), also eine beliebige gelernte Karte, keine fällige. Bei roundSize 12 kommen im Schnitt etwa 2 Karteikarten vor, und meist sind sie gar nicht fällig. Wer dem Knopf folgt, sieht danach fast dieselbe Fällig-Zahl. Die Wiederholungsschleife hat also keinen Abschluss.
- **Die Wiederholung bleibt dauerhaft Kana-lastig (gegen Wunsch 6)** (src/lib/mix.js:13-16; src/screens/ueben.jsx:826-828, 333-350): In der gemischten Wiederholung sind 3 von 5 Typen (erkennen, hoeren, tippen) reine Kana-Aufgaben, sobald mindestens 2 Kana gelernt sind. Das wird nie zurückgefahren, auch nicht in Kapitel 28. Dazu kommen drei eigene Kana-Kacheln im Üben-Grid (Erkennen, Hören, Tippen), die zusammen ein Drittel des Menüs belegen. 'Tippen' heißt Kana→Romaji, ist also keine japanische Produktion. Für Wörter oder Sätze gibt es keine Hör- oder Tippübung (z. B. Audio→Satz oder Deutsch→Japanisch).
- **Sätze und Phrasen sind keine SRS-Einheit** (src/lib/learned.js:17-26; src/data/phrases.js:2; src/screens/lernen.jsx:4,33-60; DIDAKTIK.md:196-197): learnedItems enthält Kana, Wort-Kanji, Kapitel-Vokabeln, extraPhrases und Grammatik-Themen, aber keinen einzigen Satz. Die Antwortsätze der Szenen (answer/answerDe, zum Teil fertig übersetzt) werden nur im Aufwärmen einmal wiedererkannt und danach nie wiederholt. Die 50 PHRASES werden einzig in lernen.jsx verwendet: Liste mit 🔊, keine Übung, kein SRS, kein Pfad. DIDAKTIK bestätigt das als offenen Punkt.
- **Fehler haben in Kapiteln und Szenen keine Folgen** (src/screens/reise.jsx:93, 261-264; src/screens/players.jsx:731, 765-773, 797-800; src/lib/talk.js:28-35): ChoiceStep ruft onSolved() auch bei falscher Antwort auf. ChapterPlayer verwirft das ok-Flag von BuildStep (onSolved={() => setSolved(true)}). Falsche Schritte kommen weder nochmal noch als SRS-Lapse an. DialogPlay geht nach dem letzten Zug unabhängig vom Ergebnis auf 'done' und zeigt „Szene gemeistert!“ auch bei 0/3. completeDialog öffnet dann über talkGate das freie Gespräch, obwohl die Szene nicht sitzt.
- **Freie Gespräche sind von der Reise aus nicht erreichbar** (src/screens/reise.jsx:611-612; src/screens/players.jsx:686-689, 785; src/screens/ueben.jsx:622-631): Die Reise ruft DialogPlay ohne onFreeTalk auf. Laut Kommentar ist das Absicht („bleibt der Knopf einfach weg“). Die oberste Stufe der Gesprächs-Treppe (Stufe 4a/4b) findet man so nur, wenn man selbst unter Üben → Rollenspiel sucht. Umgekehrt zeigt der Abschluss der Szene im Üben-Tab den Knopf „Zurück zum Pfad →“, obwohl man gar nicht vom Pfad kommt.
- **Lange Pfad-Strecken ohne Gespräch, 会話の力 ohne Anwendung** (src/data/path.js:57-85, 86-123, 118-126; src/data/talks.js:26-98): Die Szenen d1 bis d8 liegen alle vor 友達・一, d9 ganz am Ende. Die Welten 友達・一 bis 友達・六 (c17 bis c28, 12 Kapitel) und 会話の力 (g26, g27, g28, g30, g31) haben keine dialog-Station und damit auch keinen Free-Talk. 会話の力 besteht aus 5 Grammatik-Stationen hintereinander, ohne Kapitel und ohne Szene. Gerade die gesprächswichtigen Strukturen (darf ich, weil, können) werden nie in einer Situation angewendet.
- **Kein Mechanismus für den Wiedereinstieg** (src/screens/ueben.jsx:40-44; src/useProgress.js:169-193; src/screens/reise.jsx:657-659; src/lib/chapters.js:68-74): Für den 'due'-Modus ist die SRS-Sitzung unbegrenzt: buildDeck schneidet nur im 'free'-Modus ab (freeSize). Nach Wochen Pause landen also alle überfälligen Karten in einer Sitzung, ungewichtet und ohne Priorität nach Alter oder Typ. Im Code gibt es kein lastActive und keine Auswertung von „Tage seit…“. Die Kapitel-Bremse misst nur Kapitel-Sterne. Sie bremst weder Kana noch Grammatik, und sie sieht nicht, dass seit der letzten Sitzung viel Zeit vergangen ist. Der Streak fällt still auf 0.

### reisegrafik

Die Reisekarte (src/screens/reise.jsx:622-851) ist eine rund 12.700 px lange Zickzack-Spur aus 101 gleich großen Kreisen. Kana-Zeilen, Grammatik-Themen und Story-Kapitel sehen gleich aus. Kapitel tragen immer 物, Dialoge immer 話, Grammatik erfundene Symbol-Kanji, und gesperrte Knoten zeigen nur 🔒. Die Welten sind nach Lernstoff benannt (ひらがな・一 …) statt nach Reise-Orten. Die Story-Geografie ist widersprüchlich: Fuji-Gipfel als Ziel mitten im Pfad, danach ein zweites 'Ankunft in Tokyo'. Technisch sind die Kulissen um eine Welt verschoben, weil BAND_THEMES 18 Einträge für 19 Welten hat. Außerdem ist der Hintergrund 40 px gegen die Spur versetzt und horizontal verzerrt. Fortschritt gibt es nur global ('gemeistert' meint eigentlich 'erledigt'). Beim Kaltstart zentriert die Karte vermutlich zu früh auf die aktuelle Station, und ein Weg zurück zur aktuellen Station fehlt. Vorschlag: eine Etappen-Karte mit echten Japan-Orten, Eki-Stempeln, Kann-Sätzen und zwei Zoomstufen, die Kana nur noch als Trittsteine führt und den Wiedereinstieg als 'Rückweg' darstellt.

- **Die Karte ist 12.700 px hoch und zeigt 101 gleich große Knoten** (src/screens/reise.jsx:623-647, src/screens/reise.jsx:649, src/data/path.js:6-127): Das Layout setzt jeden Knoten gleich: R=30, Abstand 2R+56 = 116 px, je Welt-Überschrift weitere 50 px. Bei 101 Stationen und 19 Welten ergibt das eine Spurhöhe von rund 12.750 px. Ein Kana-Zeilchen (h1), ein Grammatik-Thema und ein Story-Kapitel sehen gleich aus. Es gibt keine Etappen und keine Meilensteine. Wo man insgesamt steht, ist nur am Balken über der Karte ablesbar, nicht auf der Karte selbst.
- **Die Karte vermittelt Schrift-Lektionen statt Reise-Orte und Können** (src/data/path.js:7-54, src/lib/path.js:143, src/data/chapters.js:118, src/data/chapters.js:203, src/data/chapters.js:221, src/data/chapters.js:382): Die Welt-Namen sind Lernstoff-Kategorien (ひらがな・一/二/三, カタカナ・一/二, 文を作る, 会話の力), keine Orte. Kana-Knoten tragen Zeichenreihen wie 'あいうえお' als Label. Die ersten 36 Stationen bis c4 bestehen zu 2/3 aus Kana-Lektionen. Die Story verortet sich nur in den Kapiteltiteln (Ankunft in Japan, Zum Gipfel, Ankunft in Tokyo …). Ihre Geografie ist zudem widersprüchlich: Ankunft, dann Natur, dann der Fuji-Gipfel als Ziel mitten im Pfad, dann ein zweites Mal 'Ankunft in Tokyo', dann Abschied am Flughafen. Ein Kann-Ziel wie 'ich kann im Konbini bezahlen' steht nirgends auf der Karte. Das widerspricht dem Wunsch nach Wörtern und Sätzen statt einzelner Kana.

### inhalte

Der Pfad hat 101 Stationen in 19 Welten: 20 Kana-Einzelzeichen-Lektionen (20 %), 10 Wortblöcke (10 %), 31 Grammatik-Themen (31 %), 28 Story-Kapitel (28 %), 11 Dialoge, davon 2 Wiederholungen (11 %), und 1 Ziel. Gewichtet nach Position sieht es ungünstiger aus. Von den ersten 33 Stationen sind 20 Kana-Drill (61 %), erst ab Station 34 gibt es keine Kana-Lektion mehr. Den ersten Satz baut man selbst an Station 19 (c3), das erste Rollenspiel kommt an Station 20 (d1). Die Kana-Lektionen enthalten kein einziges Wort: pro Zeichen gibt es Merkhilfe, Strichanimation und Nachzeichnen, danach ein Quiz von Zeichen zu Romaji. Dakuten (が/ば/ぱ), kleine Kana (しゃ, っ) und der Langvokal ー werden nirgends gelehrt, obwohl schon c1 an Station 4 でんしゃ und きっぷ verlangt. Im SRS sind 92 von rund 306 Karten einzelne Kana (etwa 30 %), dazu kommen 11 Wörter, die doppelt in Wortblöcken und Kapiteln stehen. Die Satzarbeit ist dünn: 59 Satzbau-Aufgaben ganz ohne Ablenker-Kacheln, nur 29 Dialogzüge auf dem ganzen Pfad, und Sätze selbst sind keine SRS-Karten. Die 50 Reisephrasen liegen nur in der Bibliothek. Für den Alltag fehlen zentrale Bausteine (Konbini, Bahn, Personenzählung, Preise jenseits von runden Hundertern, Schilder, Apotheke, Smalltalk). Dafür füllen Natur, Tiere, Körper, Himmelsrichtungen und zehnmal „X番です" einen großen Teil des frühen Wortschatzes.

- **Die ersten 33 Stationen sind überwiegend Einzelzeichen-Drill** (src/data/path.js:7-47 (Welten ひらがな・一 bis カタカナ・二); src/data/path.js:31-35 und 40-44 (je 5 Kana-Stationen am Stück)): Hiragana h1–h10 und Katakana k1–k10 stehen als 20 Stationen im vorderen Drittel des Pfads (Station 1–33). Dazwischen gibt es nur 3 Kapitel, 1 Dialog, 6 Grammatik-Themen und 3 Wortblöcke. Die erste Grammatik kommt an Station 13 (g2), der erste selbst gebaute Satz an Station 19 (c3), der erste Dialog an Station 20 (d1). Katakana bekommt zwei eigene Welten mit 10 Lektionen am Stück, statt über Lehnwörter (ホテル, コーヒー, タクシー) in den Tokyo-Welten mitgelernt zu werden.
- **Kana-Lektionen enthalten kein einziges Wort** (src/data/kana.js:110-123 (LESSONS = reine Zeilen); src/screens/players.jsx:23-40 (QuizStep: Zeichen→Romaji); src/screens/players.jsx:152-202 (phase 0/1/2 pro Zeichen)): Eine Lektion ist eine Gojūon-Zeile. Pro Zeichen gibt es 3 Phasen (Merkhilfe, Strichfolge, Nachzeichnen), danach fragt QuizStep nur von Zeichen zu Romaji ab, mit Romaji-Ablenkern. Bei 92 Zeichen sind das rund 276 Einzelzeichen-Bildschirme ohne Bedeutung. Lesen heißt hier, Romaji zuzuordnen, nicht ein Wort zu verstehen. Die Merkhilfen beziehen sich nur ausnahmsweise auf echte Wörter (ね: ねこ, め: 目).
- **Dakuten, kleine Kana und Langvokal werden nie gelehrt, aber sofort verlangt** (src/data/kana.js:105-107 (KANA_DATA aus 92 KANA_STROKES); src/data/chapters.js:118-124 (c1: でんしゃ, きっぷ); src/data/dialogs.js (d4 ごちゅうもん, d5 コーヒー)): KANA_STROKES/KANA_DATA umfassen genau 92 Grundzeichen, also kein が/ざ/だ/ば/ぱ, kein きゃ/しゅ, kein っ und kein ー. Schon c1 (Station 4, nach nur 3 Hiragana-Zeilen) führt でんしゃ und きっぷ ein, c2 お茶 (ちゃ). Die Dialoge verwenden ごちゅうもん, コーヒー, チェックイン. Das ist eine echte Lücke beim Lesen: Fast jedes Alltagswort braucht diese Zeichen.
- **Sätze sind keine eigenen Lern- und Wiederholungseinheiten** (src/lib/learned.js:16-25; src/lib/dialog.js:114-123; src/data/phrases.js:1-60; src/screens/lernen.jsx:4,37-43; DIDAKTIK.md:195-197): Das SRS kennt Kana, Wörter, Kapitel-Vokabeln, übernommene Wendungen aus freien Gesprächen und Grammatik-Karten, aber keine Schlüsselsätze. Dialog-Antworten werden nur im Aufwärmen vor einer Szene gezeigt (phrasesFromTurns). Die 50 Reisephrasen sind laut DIDAKTIK bewusst ohne SRS und Pfad und nur in der Bibliothek zu finden, Lesen eingeschlossen. Damit wiederholt die App genau das nicht, was laut Ziel ins Zentrum soll: ganze Sätze.
- **Sehr wenig Dialogpraxis im Pfad** (src/data/dialogs.js:13-70; src/data/path.js:86-117 (友達-Welten ohne dialog)): Es gibt nur 9 Szenen mit zusammen 29 Zügen sowie 2 Wiederholungs-Knoten. Hinzu kommen 25 Einzelzeilen-„dialog"-Schritte in den Kapiteln. Auf dem Pfad kommt nach d8 (Station 68) bis d9 (Station 100) kein Dialog mehr. Die gesamte Freundes-Handlung (友達・一 bis 六, 32 Stationen) hat keinen einzigen Rollenspiel-Dialog, obwohl Smalltalk und Verabreden genau dort Thema sind.
- **Lücken beim Alltagsjapanisch** (grep über src/data/{chapters,dialogs,grammar,words,phrases,talks}.js; src/data/words.js:123-140 (Geld nur runde Beträge)): In chapters, dialogs, grammar, words, phrases und talks nicht gefunden: 何名/一人/二人 (Personen im Restaurant, nur das förmliche 名), 温め/袋 (Konbini; 袋 nur in phrases), 現金, 予約, 乗り換え, 番線, 改札, 入口, 押/引, 営業中/準備中, 禁煙, 持ち帰り/店内, 薬, 信号/角, あれ/どれ/その, 二十 und Preise wie 1.280円, 何分, 仕事/趣味 (Smalltalk), お手洗い, 免税, レシート, 辛い. Vorhanden sind dagegen いくら, Uhrzeit (g15, c20), どこ (d6), Notfall (d9).

### wiedereinstieg

Für den Wiedereinstieg gibt es in der App heute keine eigene Logik. Nirgends wird ein lastActive-Wert gespeichert oder ausgewertet, die Länge einer Pause spielt also keine Rolle. Ich habe ein Beispielprofil durchgerechnet: alle 92 Kana, etwa 40 Block-Wörter, 90 Kapitelwörter und 12 Grammatikkarten, zusammen rund 230 Karten. Der Fällig-Stapel wächst dann ungedeckelt auf etwa 100 Karten nach 1 Woche, etwa 155 nach 3 Wochen und etwa 205 nach 8 Wochen. Er wird nur gemischt und nicht priorisiert, und rund 40 % davon sind einzelne Kana. Der auffälligste Knopf („N fällig →" auf der Reise) startet wegen der Voreinstellung standardReview='mix' eine Runde mit 12 zufälligen Aufgaben, die den Stapel nur um etwa 1–2 Karten verkleinert. Gleichzeitig bleibt „Weiter: nächste Station" der Hauptknopf. Die Kapitel-Bremse greift nach einer Pause nie, weil die Sterne nur steigen und nie sinken. Die Kenntnisstufen hängen allein am gespeicherten Intervall, deshalb meldet der Fortschritt nach 8 Wochen Pause dieselben Zahlen für „Gemeistert" wie vorher. Der Streak fällt schon nach einem verpassten Tag auf 0, und verdiente Serien-Abzeichen verschwinden wieder. Das widerspricht DIDAKTIK.md:16 („kein Streak-Druck"). Mein Vorschlag ist ein gestuftes Wiedereinstiegs-System: die Pause aus xpByDate erkennen, eine Auffrischung mit Deckel anbieten, in der Wörter und Sätze vor Kana kommen, den Rückstand über mehrere Tage verteilen, nach langer Pause einen Kurz-Test machen, Sterne neben dem Bestwert auch als aktuellen Stand führen und den Streak sanft gestalten.

- **Keine Rückkehr-Erkennung: kein lastActive, keine Willkommens-Logik** (src/useProgress.js:14-27, src/screens/reise.jsx:713-737): Gespeichert werden nur xpByDate, history und srs. Ein Feld für die letzte Aktivität gibt es nicht, und kein Screen wertet den Abstand zum letzten Lerntag aus (eine Suche nach lastActive, „Willkommen" oder „Pause" im Japanisch-Teil findet nichts). Nach 1, 3 oder 8 Wochen sieht die Reise genauso aus wie am Tag nach der letzten Sitzung: Kopfzeile, DailyStrip, „Weiter: …". Den letzten Lerntag könnte man ohne Schema-Änderung als größtes Datum in xpByDate mit XP > 0 bestimmen.
- **Fällig-Stapel ohne Deckel und ohne Priorisierung** (src/screens/ueben.jsx:36, 40-44, 119, 141; src/lib/learned.js:118-127): Im Modus 'due' übernimmt SRSQuiz den kompletten dueSet und mischt ihn nur. Begrenzt wird nur der Fleiß-Modus (freeSize). Durchgerechnet mit etwa 230 Karten und einer typischen Intervallverteilung (25 % unter 7 Tagen, 40 % 7–30 Tage, 30 % 30–120 Tage, 5 % darüber): nach 1 Woche etwa 100 fällig, nach 3 Wochen etwa 155, nach 8 Wochen etwa 205. Im Alltag sind es sonst etwa 15–25 pro Tag. Weil „Nochmal" die Karte ans Ende der Schlange stellt und eine Runde erst endet, wenn alles bestanden ist, kommen nach 8 Wochen bei 30–50 % Vergessensrate rund 280 Kartenansichten zusammen, also etwa 40–50 Minuten. Die Kopfzeile zeigt dann „0 / 205 gekonnt". Es gibt keine Reihenfolge nach Wichtigkeit, Stufe oder Überfälligkeit. Einzelne Kana (92 Karten, rund 40 % des Stapels) stehen gleichrangig neben alltagstauglichen Wörtern und Wendungen.
- **Der Haupt-Einstieg „N fällig →" baut den Rückstand praktisch nicht ab** (src/TabiApp.jsx:43; src/useProgress.js:65; src/lib/mix.js:13-16, 24-31; src/screens/ueben.jsx:465-467, 546, 788): DailyStrip ruft goToReview auf. Das startet settings.standardReview, und der Standardwert ist 'mix'. Die MixQuiz-Runde hat 12 zufällige Aufgaben aus allen gelernten Karten. Drei der fünf Aufgabentypen (erkennen, hoeren, tippen) fragen nur Kana ab und rufen cardReview gar nicht auf. Nur der Typ „karte" (etwa 1/5 der Aufgaben) bewertet eine Karte, und auch nur dann, wenn die zufällig gezogene Karte gerade fällig ist. Pro Runde verschwinden so etwa 2 von 205 fälligen Karten. Der Nutzer sieht vor der Runde „205 fällig" und danach „203 fällig". Der Banner im Üben-Tab mit derselben Zahl führt dagegen ins SRS-Quiz. Gleiche Zahl, verschiedenes Verhalten: ein klassisches loose end.
- **Neuer Stoff bleibt nach einer Pause der Hauptknopf, die Bremse greift nie** (src/lib/chapters.js:180-182, 195-201; src/useProgress.js:385, 392-402; src/screens/reise.jsx:56-60, 658-659, 725-732): Die Kapitel-Bremse prüft chapterStarsShown < 2. Diese Funktion liefert das Maximum aus gespeichertem Bestwert und aktuellem Stand, und bumpChapterStars hebt den Bestwert nur an, senkt ihn nie. Ein Kapitel, das einmal 2 Sterne hatte, bremst also nie wieder, egal wie lange die Pause war. Nach 8 Wochen zeigt die Reise als großen Primärknopf „Weiter: <nächstes Kapitel> →", während die 205 fälligen Karten nur als kleine Pille im DailyStrip auftauchen. Jedes neue Kapitel bringt über scheduleNew weitere Karten in den Plan (gestaffelt 8 pro Tag ab morgen). DIDAKTIK.md:40 verspricht, dass „fällig" nie explodiert. Das gilt nur für neue Items, nicht für den Rückstand nach einer Pause.

### code

`npx vitest run` läuft durch: 40 Testdateien, 570 Tests, alle grün, 1,56 s. Nur 11 dieser Dateien gehören zum Japanisch-Teil, 29 zum Nepali-Zweig. Gerade die Logik, die ein Umbau von Navigation und Lernlogik anfassen würde, hat im Japanisch-Teil keine Tests: Pfad, Karten-Layout, Mix, Fälligkeit und Abschluss. Der Japanisch-Teil ist schwer zu warten, weil drei „Gott-Screens“ Pfadlogik, Karten-Layout, Overlay-Navigation und Lektionsabläufe vermischen. Das sind reise.jsx (854 Z.), ueben.jsx (850 Z.) und players.jsx (950 Z.). Hinzu kommt, dass die Reihenfolge des Lernstoffs doppelt gepflegt wird (PATH und GRAMMAR_ORDER) und die Welt-Kulissen über ein Parallel-Array laufen. Dieses Array ist bereits um eins verrutscht. Der Nepali-Zweig zeigt das bessere Muster: getestete reine Pfadlogik (ne/lib/path.js), das Kulissen-Thema direkt im Pfad, ein gemeinsamer LessonFrame. Dafür sind Karten-Engine, SRS-Anzeige und Shuffle zwischen beiden Zweigen kopiert statt geteilt. Für den Wiedereinstieg fehlt jede Grundlage: kein Stapel-Deckel, keine Erkennung von Pausen. Übungsmenü, Mix und Pfadbeginn sind weiterhin stark auf einzelne Kana ausgerichtet.

- **Kulissen-Themen um eine Welt verrutscht (Parallel-Array statt Daten)** (src/screens/reise.jsx:675-689; src/data/path.js:110 (会話の力) und :117 (さよなら); Vergleich src/ne/data/path.js:17,25): BAND_THEMES hat 18 Einträge, PATH hat aber 19 Welten. Dadurch bekommt „会話の力“ (Index 17) die Kulisse 'country', die eigentlich für „さよなら“ gedacht war. „さよなら“ (Index 18) fällt auf den Standard 'mountain' zurück. Der Kommentar „bei neuen Welten hier ergänzen“ zeigt die Ursache: Das Thema steht nicht beim Welt-Eintrag. Im Nepali-Zweig ist das gelöst, dort trägt jede Welt `theme` direkt im Pfad.
- **reise.jsx ist ein Gott-Screen mit ungetesteter Kernlogik** (src/screens/reise.jsx:27-519 (lokale Unterkomponenten), :562-615 (Overlay-Weiche), :623-650 (Layout und Zustände), :665-673 (Gipfelsterne); src/ne/lib/path.js:86-93): ReiseScreen vereint in einer Funktion mehrere Aufgaben: Stationszustände (done/current/locked), Karten-Geometrie, Gipfelsterne, Kapitel-Bremse, Kulissenwahl und eine Overlay-Weiche für fünf Stationstypen. Außerdem liegen in derselben Datei DailyStrip, ChoiceStep, IntroStep, TraceStep, ChapterPlayer, ChapterPractice, ChapterSheet, BrakeSheet und StoryJournal. Nichts davon ist getestet. Nepali hat dieselbe Logik als reine Funktion `stationStates` in ne/lib/path.js, mit 35 Tests in path.test.js. src/lib/path.js im Japanisch-Teil hat keine einzige Testdatei.
- **Kein Fundament für den Wiedereinstieg nach einer Pause** (src/screens/ueben.jsx:40-44 (kein Deckel im Modus 'due'); src/useProgress.js:65 (standardReview 'mix'); src/lib/mix.js:15-38 (karte = rand(learnedAll)); src/screens/ueben.jsx:416-421 (nur zufällig getroffene fällige Karten werden bewertet); src/useProgress.js:175-195 (computeStats ohne Pausen-Erkennung)): Der Fällig-Stapel ist nicht gedeckelt. buildDeck nimmt im Modus 'due' alle fälligen Karten, nur der Fleiß-Modus schneidet auf freeSize zu. Nach Wochen Pause landet man also vor einem Berg von Hunderten Karten. Der Standard für „Wiederholen“ ist 'mix', und Mix zieht Karteikarten zufällig aus allen gelernten Einträgen statt gezielt aus den fälligen. Damit wird der Rückstand nie systematisch abgebaut. Es gibt weder „zuletzt aktiv“ noch „Tage seit der letzten Sitzung“; der Fortschritt kennt nur den Streak. xpByDate wäre als Datenquelle dafür bereits vorhanden.
- **Übungslogik ist stark auf einzelne Kana zugeschnitten** (src/lib/mix.js:15-19; src/screens/ueben.jsx:221, :335, :408, :813-818; src/data/path.js:7-29; src/data/phrases.js:2 und src/screens/lernen.jsx:33-38 (einzige Verwendung); src/screens/ueben.jsx:377-401): Im Mix sind drei der fünf Aufgabentypen reine Kana-Aufgaben (erkennen, hören, tippen), und die Typen werden gleich gewichtet gezogen. Drei der neun Kacheln im Üben-Menü speisen sich nur aus completedKanaList. Im Pfad kommen 20 Kana-Stationen; die erste Wort- oder Dialog-Station ist erst die 18. Station. Die 50 Reisesätze (PHRASES) stehen nur in der Bibliothek und kommen weder ins SRS noch in eine Übung. Satzbau vergibt weder XP noch SRS, und der Satz-Pool kommt nur aus Grammatik-Beispielen, nicht aus Dialogen oder Phrasen.
