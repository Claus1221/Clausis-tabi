# Tabi – Didaktisches Konzept

> **Lebende Doku**, Schwesterdatei zu `ARCHITECTURE.md` (dort das *Wie* des Codes,
> hier das *Warum* des Lernens). Bei Änderungen an Lernmechaniken mitpflegen.
> Zielgruppe: ein erwachsener Selbstlerner (Deutsch), Ziel Japan-Reise —
> kein Prüfungs-/JLPT-Fokus, keine sozialen Features.

---

## 1. Leitidee: EIN roter Faden

Alle Inhaltstypen (Kana, Wörter, Grammatik, Story-Kapitel, Gespräche) hängen an
**einem** linearen Reisepfad (`data/path.js` → zehn Etappen von 成田 „Ankommen“ bis
空港 „Abschied“). Vorbilder aus der Recherche: Duolingos linearer Pfad (Wahlfreiheit
überfordert Anfänger), WaniKanis Mastery-Gating, SRS „in den Pfad eingebacken".
Bewusst **keine** Leaderboards und kein Streak-Druck — Solo-Lerner.

Reihenfolge (seit Umbau Stufe 10): Jede Etappe ist eine Alltagssituation mit einem
Kann-Satz (`data/stages.js`, sichtbar in Mein Japanisch). Schrift ist kein Vorkurs
mehr, sondern Trittstein zwischen den Inhalten (Hiragana in e1/e2, Katakana von e3
bis e7). Grammatik kommt höchstens zweimal am Stück und immer vor dem Kapitel oder
der Szene, die sie braucht – 〜たい vor dem Restaurant, あります vor dem Konbini,
〜てください schon unterwegs. Der Fuji (c3–c6) ist ein Ausflug nach den
Tokyo-Etappen (e7) statt eines Ziels mitten im Pfad. Die alten Tabs
(Bibliothek, Üben) bleiben als freier Zweitzugang ohne Gating.

## 2. Mechaniken im Einzelnen

### Gating (Freischaltung)
- **Pfad:** sequenziell — die erste nicht erledigte Station HINTER dem bisher
  am weitesten erledigten Knoten ist `current`, alles dahinter gesperrt
  (`lib/path.js: stationStates`). Unerledigte Stationen VOR diesem Stand (etwa
  nach einer Umsortierung neu eingefügt) sind `open`: nachholbar und freiwillig, sie
  werfen niemanden zurück, sperren nichts und kosten weder Ziel noch Stempel noch
  Zähler (`isWaivedNode`). Der Heute-Kopf empfiehlt sie nicht, solange es am Stand
  weitergeht. Optionale Stationen blockieren nie.
- **Etappen-Check** (Stufe 11, `lib/stageCheck.js`): Am Ende jeder Etappe warten 8–10
  kurze Aufgaben aus genau dieser Etappe – Sätze hören, bauen, sprechen, je ein Versuch. Ab
  70 % gibt es den Stempel, und aus „Ziel: Ich kann …“ wird „Ich kann …“. Der Check ist ein
  Angebot, kein Tor: Die nächste Etappe ist auch ohne ihn offen, der Heute-Kopf erinnert nur
  direkt nach der Etappe daran. Reicht es nicht, stehen dort die Sätze zum Nachhören,
  „Nochmal versuchen“ und „Falsche Sätze üben“ – ohne Abzug, ohne Strafton. Der Check
  bewegt den Wiederholungsplan nicht: Er misst gebündelt direkt nach dem Lernen, der Plan
  misst, was über Wochen hält. XP gibt es einmalig, damit niemand Checks „melkt“. Wer eine
  Etappe schon vor den Checks abgeschlossen hatte, behält seinen Stempel – die App sagt auch,
  warum. Ein nach langer Pause verblasster Stempel wird durch einen bestandenen Check wieder
  frisch. Kurze Sätze bekommen beim Bauen Ablenker aus der Etappe, damit der Check auch ohne
  Spracherkennung mehr prüft als Hören.
- **Etappen-Übersicht** (`components/reise/JourneyOverview.jsx`): die ganze Reise auf einen
  Blick – was schon gestempelt ist, wo man steht, wofür die nächste Etappe gut ist. Nach
  einer Pause zeigt ein gepunkteter Rückweg, dass Auffrischen ein kurzer Umweg ist und kein
  Neuanfang.
  Szenen und Talks zählen nicht zum Stand, weil sie auch im Üben-Tab
  (会話の道) abschließbar sind; sonst ließe sich der Pfad dort überspringen.
- **Tagesregel statt Kapitel-Bremse** (`lib/today.js: nextAction`, seit Umbau
  Stufe 3): Der Heute-Kopf der Reise
  empfiehlt höchstens 1 neue Hauptstation (Kapitel/Szene) pro Tag, danach
  Wiederholen bzw. Festigen – immer mit „Trotzdem weiter“, nie als Sperre. Bei
  ≥ 15 Karten heute oder mehr als 2× Tagesumfang fällig steht Wiederholen vorn.
  So verteilen sich neue Kapitel weiter über Tage (Spacing-Effekt statt
  Binge-Lernen).
- **Szenen-Freischaltung nach dem Pfad**: eine Gesprächs-Szene ist spielbar, sobald
  ihre Station auf der Reise erreicht ist (`lib/path.js: stationStates`) – im
  Üben-Tab (Situationen, `lib/situations.js`) nach derselben Regel. Dass die
  Grammatik ihrer Antwortsätze vorher gelehrt wird, sichert die Pfad-Reihenfolge
  ab (`data/path.test.js` mit `lib/dialog.js: dialogRequirements`).

### SRS (Spaced Repetition, SM-2 angepasst)
- SM-2 in `useProgress.js`; Bewertungen Nochmal/Schwer/Gut/Leicht → q 1/3/4/5.
- **Entspannter Rückfall:** „Nochmal" wirft nur eine Kenntnisstufe zurück und
  macht die Karte nach 4 h wieder fällig (Abend-Session) — kein Frust-Reset. Das nächste
  Bestehen bringt sie dafür höchstens eine Woche weit: Wer etwas eben noch vergessen
  hatte, soll es nicht erst in zwei Monaten wiedersehen.
- **Pausen zählen mit:** Wer eine Karte nach langer Pause noch sicher weiß (Gut/Leicht),
  hat mehr gezeigt, als ihr Intervall verlangte. Mindestens 80 % der überstandenen Tage
  werden zum neuen Intervall – bei „Schwer“ nicht, die Erinnerung war knapp.
- **Verblasste Sterne:** Kapitel-Sterne gehen nie verloren. Sind die Wörter aber um ein
  ganzes Intervall (und mindestens eine Woche) überfällig, werden sie blass gezeichnet, und
  der Satzbau fragt wieder mit Kacheln statt Tastatur. Nach dem Auffrischen leuchten sie.
- **Sanfter Einstieg:** Neues wird gestaffelt eingeplant (~8 Items/Tag ab
  morgen, `scheduleNew`), damit „fällig" nie explodiert.
- 5 Kenntnisstufen (Neu/Lernphase/Vertraut/Gefestigt/Gemeistert) an den
  Intervallgrenzen [1, 7, 30, 120] Tagen.
- **Anti-Hochpump-Prinzip:** Nur *wirklich fällige* Karten verändern den Plan;
  freies Üben (Fleiß-Übung) gibt XP, verschiebt aber keine Intervalle.
- **Kana treten zurück** (Stufe 8): Zeichen lernt man über Wörter. Jede Kana-Lektion
  hat 4–6 echte Wörter (`data/kana.js: words`), die nur schon bekannte Zeichen nutzen
  (Datentest; kleine Katakana wie ュ erst, wenn ihr Grundzeichen ユ bekannt ist); das
  Lektionsquiz fragt diese Wörter ab statt Zeichen → Romaji, ohne sinnverwandte oder
  bildgleiche Ablenker (`near`, Emoji). Ausnahme k1 (アイウエオ): aus Vokalen allein gibt
  es kein gebräuchliches Wort, dort bleibt das Zeichen-Quiz. Die
  Sonder-Lektion hx1 (゛ ゜ Yōon っ ー, ohne neue Einzel-Kana-Karten) liegt nach h3 vor
  c1, weil c1 schon でんしゃ und きっぷ bringt; Beispiele mit noch unbekannten
  Grundzeichen sind „zum Hören“. Eine Kana-Karte wird **stillgelegt** (verschwindet aus
  Deck und Fällig-Zählern, `lib/learned.js: isRetiredKana`), sobald sie „Gefestigt“
  (Stufe ≥ 3) ist oder das Zeichen in ≥ 3 Wort-/Kapitelkarten ab „Vertraut“ vorkommt
  (゛/゜ zählen zum Grundzeichen). Verwechslungspaare (シ/ツ, ソ/ン, ぬ/め, る/ろ,
  わ/れ/ね) bleiben immer, ebenso ein Kana, dessen eigene Karte gerade mit „Nochmal“
  zurückgefallen ist (offene Auffrischung). Reiner Lese-Filter: nichts wird gelöscht, fällt ein Wort
  zurück, ist das Kana wieder da; die Schrift-Werkzeuge üben weiter alle Kana.
  Gemessen (erfahrenes Profil, 90 Tage Wiederholung): Kana-Anteil 17 % → 4 %.
- SRS-Items: Kana (Zeichen), Wörter (Schlüssel = Kanji), Kapitel-Vokabeln,
  Wendungen aus freien Gesprächen (`extraPhrases`) sowie **je eine Karte pro
  gelerntem Grammatik-Thema** (`lib/grammarSrs.js`). Grammatik war bis dahin ein
  EINMALIGES Ereignis – Thema lesen, zwei Übungen, abgehakt, nie wieder gesehen;
  kein Wunder, dass sie im Gespräch nicht abrufbar war. Die Karte zieht bei jeder
  Wiederholung eine ANDERE Übung aus dem Thema, damit die Regel geübt wird und
  nicht eine bestimmte Frage. Eine Quelle für alle Stapel und Zähler:
  `lib/learned.js: learnedItems`.
- **Satzkarten als Kern** (Stufe 7, `data/sentences.js`): 176 Kernsätze – die
  Antworten der Szenen, ausgewählte Satzbau- und Gesprächs-Sätze der Kapitel und die
  vollständigen Reise-Floskeln, dazu 49 Alltagssätze von Konbini, Restaurant, Bahnhof und
  Notfall (Stufe 12) – werden mit dem Abschluss ihrer Station zu SRS-Karten
  `s:<id>`. Gelernt wird ein Satz in drei Formaten reihum (nach Zahl der
  Wiederholungen): **Hören** (Satz anhören → deutsche Bedeutung aus vier wählen; keine
  Fast-Synonyme als Ablenker; Preise gegen andere Preise), **Bauen** (Deutsch → Satz aus Kacheln, mit 1–2 falschen
  Kacheln) und **Sprechen** (Deutsch → per Mikrofon sagen, jederzeit „Stattdessen
  bauen“; ohne Spracherkennung automatisch Bauen). Sätze, die nur das
  Gegenüber sagt (温めますか？), werden immer nur gehört. So wandert ein Satz vom Verstehen
  über das Zusammensetzen zum freien Abruf. Nach „Nochmal“ beginnt er wieder mit Hören;
  wo Bauen nichts abfragt (≤ 3 Kacheln ohne Ablenker, z. B. ホテル|まで|おねがいします),
  kommt stattdessen Sprechen bzw. Hören. Beim Sprechen zählt auch ein gleichbedeutender
  anderer Kernsatz (これは いくらですか für „Was kostet das?“). Danach die Rückseite (Satz, Lesung,
  Bedeutung, Merkhilfe); gewusst → Schwer/Gut/Leicht, nicht gewusst → Nochmal.
  Eingeplant wird mit eigener Staffel (8 pro Tag ab morgen) – auch wer schon viele
  Stationen erledigt hat, bekommt keinen Fällig-Berg. Steht derselbe Satz schon als
  übernommene Gesprächs-Wendung im Plan, gibt es ihn nicht doppelt.

### Abruf statt Wiedererkennen, L1 verblasst
- Übungen fragen **ohne deutsche Krücke** ab: NPC spricht Japanisch,
  Antwortoptionen Japanisch, Deutsch erst im Feedback.
- **Verblassendes Scaffolding** in Dialogen (`scaffold: voll → mittel → frei`):
  Übersetzung sofort → erst nach Antwort → gar nicht; Optionen werden mehr und
  ähnlicher. Optional (Settings): Audio-only (Text erst nach Antwort) und
  Sprech-Modus (Antwort per Mikrofon, Web Speech + optional KI-Bewertung).
- **Hören zuerst:** NPC-Zeilen und neue Wörter werden automatisch vorgelesen.
- **Tipp-Modus:** Satzbau wechselt von Kacheln zu freier Tastatur-Eingabe,
  sobald die Vokabeln des Satzes „Gefestigt" sind (`shouldTypeSentence`) – nach langer
  Pause erst wieder, wenn sie aufgefrischt sind.
- **Ablenker beim Satzbau** (`lib/buildTiles.js`): Jeder Satzbau – Kapitel, Üben,
  Kurz-Test, Satzkarten – bekommt 0–2 plausible, aber falsche Kacheln, wo ein sicher
  falscher Kandidat existiert (rund drei Viertel der Sätze; Bitten mit ください/おねがいします,
  〜ませんか und Zwei-Kachel-Sätze meist nicht). Liegen Ablenker da, sagt das leere Feld
  „nicht alle Kacheln gehören in den Satz“. Ablenker sind falsche Partikeln
  (を statt に) oder falsche Verbformen (ません/ました statt ます, でした statt です). Vorher
  lagen genau die Kacheln der Lösung da, und es ging nur um die Reihenfolge. Konservativ:
  Ein Ablenker darf nie eine ANDERE richtige Lösung ergeben – deshalb kein は↔が, kein
  に↔へ, kein を→に bei 撮る (写真に撮る), keine Verneinung vor か (〜ませんか ist eine
  höfliche Frage), feste Wendungen auch in Kanji (お願いします) unangetastet und im
  Zweifel lieber kein Ablenker.

### Die Gesprächs-Treppe (vom Skript zum freien Sprechen)
Jede Reise-Situation (Taxi, Check-in, Restaurant …) wird in Stufen gelernt. Die
Treppe steht und fällt mit ihrer Reihenfolge: Erst braucht man das Skript der
Situation, dann muss es einem Schritt für Schritt weggenommen werden.

| Stufe | Was passiert | Wo im Code |
|---|---|---|
| H Hören | Szene einmal ganz hören (beide Seiten, Text verdeckt), danach EINE Verständnisfrage aus den vorhandenen Daten; bucht keinen Abschluss | `DialogPlay mode='listen'`, `listenQuestion` (`lib/dialog.js`) |
| 0 Aufwärmen | alle Sätze, die gleich gebraucht werden: hören, Wörter antippen; danach höchstens fünf davon einmal wiedererkennen | `SceneWarmup` (`screens/players.jsx`) |
| 1 Kennenlernen | geskriptete Szene, Antwort antippen, Hilfen sichtbar; gemeistert erst ab 2/3 beim ersten Versuch richtig, sonst „Nochmal, diesmal mit Hilfe“ | `DialogPlay` (`scaffold: voll`), `sceneMastered` |
| 2 Sprechen | dieselbe Szene, Antwort sprechen statt antippen | `settings.speakDialogs` |
| 3 Ohne Vorlage | Optionen zunächst verdeckt; wer die Szene schon gemeistert hat, spielt sie automatisch eine Stufe schwerer (außer im Wiedereinstieg, s. §4) | `hideOptions`, `HARDER_SCAFFOLD`, `scaffoldOverride` |
| 4a Geführt frei | KI-Gesprächspartner, geradlinig, mit eingeblendeten Antwort-Vorschlägen | `TalkPlay`, `guided`/`withComplication` |
| 4b Frei | KI-Gesprächspartner, ohne Netz, **plus unbekannte Wendung** | `TalkPlay` (ab dem 2. Durchgang) |

Im Üben-Tab steht jede freigeschaltete Szene mit ihren drei Stufen **Hören · Skript ·
Frei**; „Frei“ öffnet erst, wenn die Szene gemeistert ist. Auf der Reise folgt jeder
Szene ein **optionaler Talk-Knoten** (freies Gespräch): Er blockiert nie, ist nie die
empfohlene nächste Station und braucht einen eigenen KI-Key – ohne Key oder vor dem
Meistern erklärt er, was fehlt. Solange seine Szene noch gesperrt ist, wird er auf der
Karte auch gesperrt gezeichnet. Ein erstmals geschafftes freies Gespräch zählt – egal
ob über den Knoten, im Anschluss an die Szene oder im Üben-Tab – wie eine Szene als
neue Einheit des Tages (Tagesregel); danach bietet der Heute-Kopf „Trotzdem weiter“ an,
gesperrt wird nichts.

**Die 2/3-Regel:** Wer sich durch eine Szene klickt, hat sie nicht gemeistert. Erst ab
zwei Dritteln beim ersten Versuch passender Antworten gilt sie als geschafft (Abschluss,
XP, Freischaltung des freien Gesprächs). Darunter heißt es „Fast!“ – keine Strafe, sondern
eine zweite Runde mit voller Hilfe (Übersetzung sofort, das Aufwärmen gleich vorweg), die
ebenfalls zählt. „Fast!“ steht nur, wenn genau ein Treffer zur Grenze fehlt, sonst „Noch
nicht ganz“; lief die Runde schon mit voller Hilfe, heißt der Knopf ehrlich „Nochmal
versuchen“. Ein Treffer zählt nur beim ersten Versuch – hat die KI eine frei gesprochene
Antwort schon abgelehnt, zählt ein späterer Treffer im selben Zug nicht mehr. Was einmal gemeistert war, bleibt gemeistert.

**Die Hörstufe kommt ohne neue Inhalte aus:** Die Frage spielt eine gehörte Antwort nur
auf Japanisch vor und fragt nach ihrer Bedeutung (`answerDe`); die deutsche NPC-Zeile steht
bewusst nicht dabei, sonst ergäbe sich die Lösung aus der deutschen Logik. Die Ablenker
sind die Bedeutungen der anderen Züge derselben Szene – man muss den Satz also am Klang
wiedererkennen. Fast gleichbedeutende Sätze („Danke.“ / „Vielen Dank.“) werden als
Ablenker verworfen, damit nie zwei richtige Antworten zur Wahl stehen.

**Stufe 0 ist die Antwort auf „ins kalte Wasser geworfen".** Vorher begann eine
Szene mit dem Ziel auf Deutsch – und dann sprach sofort der Gesprächspartner.
Die Sätze, die man dabei braucht, hatte man als GANZEN Satz nie geübt: Die
Vokabeln kamen einzeln in einem Wortblock vor, womöglich vor Tagen. Das
Aufwärmen zeigt sie erst und fragt sie dann ab. Es ist zugleich die
**Festigungs-Bremse**: In die Szene kommt nur, wer jeden Satz einmal
wiedererkannt hat. Bremse heißt aber nicht Sperre – falsch Beantwortetes kommt
einfach nochmal, beliebig oft. (Bewusst so statt einer SRS-Schwelle: die
Lexikon-Schlüssel der Dialoge decken sich nur teilweise mit den SRS-Karten, eine
Schwelle darauf hätte oft falschen Alarm geschlagen. Wo es einen echten
Kartenstand gibt, wird er als Hinweis eingeblendet – `dialogShakyWords`.)

**Stufe 4a ist die fehlende Sprosse.** Frei sprechen UND etwas Unerwartetes
abfangen sind zwei Aufgaben auf einmal. Beim ERSTEN Durchgang einer Situation
läuft das Gespräch darum geradlinig, und zu jedem Zug stehen ein bis zwei
mögliche Antworten da (`settings.talkGuide`, Standard `auto`). Erst ab dem
zweiten Mal fällt das Netz weg und die geheime Wendung kommt dazu. Ein
Sicherheitsnetz, das sich von selbst löst.

**Warum die Wendung überhaupt sein muss:** Wer eine Szene dreimal gespielt hat,
erkennt „どちらまで？" am Klangbild statt am Inhalt. Die `complication`
(`data/talks.js`) macht das auswendig gelernte Skript wertlos – die Straße ist
gesperrt, das Gericht ist aus, die Karte geht nicht.

**Verständlicher Input auf Lernniveau (i+1):** Der KI-Partner darf nur mit dem
sprechen, was schon gelernt wurde. Die Wortschatz-Grenze kommt aus demselben
`reiseVocab`, das die Szenen-Freischaltung steuert (`lib/talk.js:
learnedVocabList` → System-Prompt-Whitelist mit Bedeutungen). Genau das kann
eine allgemeine Chat-App nicht – und darin liegt der didaktische Wert.

**Flüssigkeit vor Genauigkeit — Korrektur erst danach:** Im Gespräch korrigiert
der Partner nie ausdrücklich, sondern wiederholt das Gemeinte beiläufig richtig
(Recast: „ああ、ホテルまで ですね。") und spricht weiter. Ein einzelnes Wort oder
fehlende Partikeln versteht er wohlwollend; erst wenn wirklich nichts ankommt,
fragt er natürlich nach — auch das ist Lernstoff (Reparatur-Strategien).
Explizite Korrekturen kommen in der **Nachbesprechung**, zusammen mit 1–2
Wendungen, die gefehlt haben. Die lassen sich per Knopf als SRS-Karte
übernehmen (`addPhrase`) — so füttert jedes Gespräch das Wiederholungssystem.

**Hilfe darf nichts kosten:** Der Knopf „Was sag ich?" nennt 1–2 mögliche
Antworten. Wer Hilfe holt, wird nicht bestraft — nur die Nachbesprechung weiß
davon. Hilfe, die sich nach Scheitern anfühlt, wird vermieden, und dann
schweigt man lieber. Die eingeblendeten Vorschläge der Stufe 4a zählen NICHT
als Hilfe: sie standen ja ungefragt da.

**Grammatik und Sprechen greifen ineinander:** Eine Regel zu lesen und
anzukreuzen ist etwas anderes, als sie im Sprechen zu treffen. Darum gibt es zu
jedem gelernten Thema ein Übungsgespräch, das genau diese Struktur immer wieder
provoziert (Üben → „Grammatik sprechen") – ohne Reiseziel und ohne Wendung,
damit die Struktur die Hauptrolle spielt. Ein erreichtes Ziel wird gespeichert
(`gt-<Thema>`, ✓ in der Liste, Bonus nur beim ersten Mal) und zählt als Bewertung
der Grammatik-Karte: 4 bei erreichtem Ziel, 2 sonst – wie überall bewegt eine gute
Bewertung den Plan nur, wenn die Karte fällig ist. Und andersherum nennt die
Nachbesprechung eines freien Gesprächs zu jeder Korrektur das Grammatik-Thema
dahinter: nicht nur „was war falsch", sondern „welche Regel muss ich mir
nochmal ansehen".

**Verblassende Hilfen auch hier** (`settings.talkScaffold`): `gestuetzt`
(Zeile sofort lesbar) → `hoerend` (Standard: erst zuhören, Text auf Wunsch) →
`immersiv` (zusätzlich ohne Übersetzung). Nachhören geht immer.


### Grammatik-Umfang
31 Themen von は und です bis zur Wörterbuchform. Acht davon (früher eine eigene
Pfad-Welt 会話の力 kurz vor dem Abschied, jetzt auf e3–e10 verteilt) zielen bewusst auf das, was ein
Gespräch braucht und was bis dahin ganz fehlte: あります/います („es gibt" –
der häufigste Reisesatz überhaupt), 〜たいです („ich möchte"), 〜てもいいですか
(„darf ich?"), 〜てはいけません (Verbote auf Schildern – die muss man LESEN
können, nicht sagen), 〜から („weil"), 〜ましょうか („soll ich?"), die
Wörterbuchform und 〜ことができます („können"). Jedes Thema hat mindestens vier
Übungen, damit die Wiederholungskarte variieren kann.

### Story als Träger (Kapitel)
28 Kapitel erzählen eine durchgehende Reise (Ankunft → Tokyo → Ausflug
zum Fuji → Freundin Yuki → Abschied). Jedes Kapitel: Erzählbeats (`story`, antippbare
Sätze) + Wort-Einführungen (`intro`: Bild, Schrift, Lesung, Audio,
Kanji-Herkunft) + Abruf-Übungen (nur mit bereits eingeführtem Stoff —
geprüft durch `scripts/audit-examples.mjs`). Kapitel-Vokabeln werden
SRS-Karten; die Kapitel-Sterne (1–5 ⭐) spiegeln deren SRS-Kenntnisstand.
**Fehler haben Folgen:** Was im Kapitel beim ersten Versuch daneben ging (oder
übersprungen wurde), kommt am Ende als kurzer „Nochmal“-Block – höchstens drei
Schritte, damit das Ende kein zweites Kapitel wird. Die Sterne ändert das nicht: Sie
messen, wie lange das Wissen hält, nicht diese eine Runde.

### Verstehen statt Auswendiglernen
- **Kanji mit Lesung in den Szenen** (Stufe 12): Wer reist, sieht 駅 und nicht えき. Szenen
  und Alltagssätze zeigen deshalb Kanji mit Furigana, in der Frage und in allen Optionen
  gleich, damit die Schrift die Antwort nicht verrät. Zwei Wortblöcke üben Schilder
  (改札, 乗り換え, 営業中, 押す/引く). Freie KI-Gespräche bleiben in der Schreibung der KI.
- **Kanji-Herkunft** (`data/kanjiOrigin.js`, 196 Einträge): Piktogramm/
  Ideogramm/Zusammensetzung mit Radikal-Zerlegung bei jeder Einführung.
- **Antippbare Sätze überall** (Tokens `{t, r, de, b}`): Wort antippen →
  Lesung, Bedeutung, grammatische Rolle.
- **Merkhilfen** (Form↔Laut-Eselsbrücken) für alle 92 Kana, inkl. gezielter
  Verwechslungspaare (シ/ツ, ソ/ン).

### Motivation (bewusst schlank)
XP je Aktion (Kana 10, Karte 5, Wort-Block 15, Grammatik 20, Dialog 25,
Kapitel 30, freies Gespräch 60 + 8 je eigenem Zug), 1000 XP/Level, einstellbares
Tagesziel (Standard 200), 18 Abzeichen mit messbarem Stand. Keine
Wettbewerbs-Mechaniken und keine Tage-in-Folge-Zahl: statt eines Streaks, der nach
einem verpassten Tag auf 0 fällt, zeigen Reise und Fortschritt „aktive Tage diese
Woche x/7“ und „Lerntage gesamt“ (`lib/stats.js`). Die Serien-Abzeichen (3/7 Tage)
messen die längste je erreichte Serie und gehen nicht mehr verloren. Im Monatsblick
erscheinen Wochen ohne XP als „Pause“ statt als leere Balken. Die eigenen Züge zählen auch bei abgebrochenem Gespräch —
gesprochen ist gesprochen, sonst lohnt sich das Wagnis nicht.

## 3. Sprach-Didaktik der Audio-Ausgabe

- Studio-Audio (Google Neural2) statt System-TTS, damit Aussprache verlässlich
  und geräteunabhängig ist (Details: `ARCHITECTURE.md` §4).
- **Zitierformen langsamer (Rate 0.8), Sätze natürlich (Rate 1):** Einzelwörter
  sollen lautlich durchhörbar sein (ひと mit hörbarem i statt entstimmlichtem
  „Sto"); Sätze behalten die natürliche Entstimmlichung und Prosodie — so hört
  der Lerner beides: die klare Form und den echten Klang.
- Mehrdeutige Kanji werden nie der TTS überlassen: gesprochen wird immer die
  geprüfte Kana-Lesung (`itemReading`/`speakTokens`).

## 4. Übungstypen-Inventar

| Kontext | Typen |
|---|---|
| Wiederholung (Satzkarte) | Hören → Bedeutung wählen · Deutsch → Satz bauen (mit Ablenkern) · Deutsch → sprechen (Fallback Bauen) |
| Üben-Tab | **Wiederholen** (die eine Wiederholung, s. u.) · **Situationen** (Szene spielen, Frei sprechen, Grammatik sprechen) · **Werkzeuge**, eingeklappt: Satzbau, Schrift auffrischen (Erkennen Zeichen→Lesung, Hören Audio→Zeichen, Tippen Romaji), freies Training (Gemischt üben, Fleiß-Übung) |
| Kapitel (Reise) | story, intro, pic, pic_choice, audio, sign, dialog, gap, tf, build, trace |
| Kana-Lektion | je Zeichen: groß, Lesung, 🔊, Merkhilfe (Strichfolge + Nachzeichnen nur freiwillig unter „✍️ Zeichen genauer ansehen“) → Wortquiz: Wort hören → Wort wählen / Wort lesen → Bedeutung (Bild + Deutsch) |
| hx1 „Kleine Zeichen & Striche“ | Erklärkarten ゛ ゜ ゃ/ゅ/ょ っ ー mit Beispielwörtern (lesbar bzw. „👂 zum Hören“) → Wortquiz |
| Wort-Block | Intro → 5× Wort-Detail → Kanji→Bedeutung-Quiz |
| Grammatik | Erklärung + Beispiele → Lücken-Übungen |

**Die eine Wiederholung** (`lib/reviewPlan.js`): Jeder Wiederholen-Knopf startet
dieselbe Sitzung. Sie enthält nur fällige Karten, gedeckelt auf den Tagesumfang
(klein/mittel/groß = 15/30/45, Einstellungen), und sortiert nach Nutzen statt
zufällig: Sätze, dann die Wörter der gerade erlebten und der nächsten Etappe,
dann übrige Wörter und Wendungen, dann Grammatik, zuletzt Kana. Kana sind auf 3
je Sitzung begrenzt, solange genug andere Karten fällig sind; sonst füllen sie die
freien Plätze auf (in der Kana-Phase bleibt so nichts Fälliges liegen). Was
zu lange liegt (Überfälligkeit relativ zum Intervall), kommt innerhalb seiner Art
zuerst; noch Wackeliges vor Gefestigtem. Was heute mit „Nochmal“ bewertet wurde,
ist nach 4 h wieder fällig und kommt dann auch bei erschöpftem Tagesumfang dazu –
es zählt schon einmal im Umfang und verbraucht ihn nicht erneut; die Wiederholung
nach einem Fehler am selben Tag ist die wichtigste Karte. Jede Bewertung einer
fälligen Karte zählt zum Tagesumfang, egal wo (auch Kapitel-Übung, Gemischt,
Fleiß) – wer schon dort viel wiederholt hat, sieht danach früher „Für heute geschafft“. Am Ende steht „Für heute geschafft“ mit
„10 weitere“ oder „Weiter auf der Reise“ – kein Fällig-Berg, kein Kana-Drill als
Standard (früher startete „fällig“ den Mix, der zu großen Teilen Kana abfragte).

**Wiedereinstieg nach einer Pause** (`lib/comeback.js`, Karte `components/reise/WelcomeBack.jsx`):
Die Pause misst sich am letzten aktiven Tag VOR heute (xpByDate, ergänzt um
`lastActive`), damit sie nach der ersten XP des Tages nicht verschwindet. Stufen:
- 0–3 Tage: normal.
- 4–13 Tage („kurze Pause“): Willkommens-Karte statt Tageskopf („Heute ca. 6 Min.
  Auffrischung“), 15 Karten in normaler Priorität.
- 14–41 Tage („Pause“): Rückblick „Was bisher geschah“ (die letzten 3 Story-Beats,
  mit Audio), 20 Karten – vor allem Sätze und Wörter der letzten Etappen, höchstens
  3 Kana im ganzen Ablauf (sind kaum andere Karten fällig, ist der Karten-Schritt
  entsprechend kürzer statt Runde um Runde wieder 3 Kana) –, dann die zuletzt gemeisterte Szene noch einmal, bevorzugt gesprochen
  (ohne Spracherkennung wie gewohnt antippen) und ohne Abschluss-Bonus. Anders als
  beim normalen Wiederspielen wird sie dabei NICHT eine Hilfe-Stufe schwerer: gleiche
  Stufe wie zuletzt, nach langer Pause eine leichter (`comebackSceneScaffold`).
- ab 42 Tagen („lange Pause“): vorab ein optionaler, abbrechbarer Kurz-Test (je 4
  Aufgaben aus den letzten 3 Welten: Satz hören → Bedeutung, Deutsch → Satz bauen,
  Szenenantwort wählen). Unter 50 % wird die Welt als „auffrischen“ markiert und auf
  der Karte zum Üben angeboten, über 80 % werden ihre überfälligen Karten ohne
  Abfrage auf 3–10 Tage gestaffelt (Erfolg wird nicht bestraft). Danach wie „Pause“.
  Die Markierung „auffrischen“ gilt nur für diese Rückkehr und nur für die Welten,
  die dieser Test geprüft hat; bei der nächsten zählt nur ein neuer Kurz-Test.
Es gibt keine Sperre: „Weiter auf der Reise“ bleibt antippbar, nur als
zurückgenommener Zweitknopf. Erledigte Schritte bleiben auch nach einem App-Neustart
erledigt (`comebackMemo`). Wer nach erkannter Rückkehr nur die App öffnet und nichts
lernt, dem gilt die Pause am nächsten Tag als noch nicht beendet: Lücke, Stufe und
5-Tage-Fenster rechnen dann ab diesem Tag neu. Der Karten-Schritt kommt an jedem Tag
des offenen Ablaufs wieder (gezählt wird, was heute wiederholt wurde).
Zum Abschluss wird der übrige Rückstand über höchstens 14 Tage verteilt (15 Karten
pro Tag, wichtigste zuerst, nie nach vorn verschoben) – statt „205 fällig“ steht
dort „über N Tage verteilt“. Ab der Stufe „Pause“ sind Tagesumfang und XP-Ziel 5
Tage lang halbiert (Wiedereinstiegswoche). Bewusst nur auf „Fertig“: Wer den Ablauf
liegen lässt, bekommt nach 5 Tagen ohne Glättung wieder den normalen Tageskopf – der
Tagesdeckel hält den Berg trotzdem klein, und es werden keine Fälligkeiten ohne
Zutun verschoben.

## 5. Offene didaktische Beobachtungen

- Phrasen (50 Überlebensphrasen): Die vollständigen Sätze darunter sind seit Stufe 7
  Satzkarten (einer thematisch passenden Szene zugeordnet); Ein-Wort-Floskeln und
  Platzhalter-Sätze (○○, „みぎ / ひだり“) bleiben reine Bibliothek. `phrases.js` geht
  erst später in `sentences.js` auf (Audio-Skript und Nachschlagen lesen sie noch).
