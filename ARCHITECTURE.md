# Tabi – Architektur & Struktur

> **Lebende Doku.** Diese Datei ist die Karte der App. **Bei jeder strukturellen
> Änderung mitpflegen** (neues Modul, verschobene Funktion, neues Datenschema).
> Sie ist bewusst so geschrieben, dass eine KI (oder ein neuer Mensch) die App
> versteht, ohne alle Dateien zu lesen.

Tabi (旅 „Reise") ist eine PWA zum Japanisch-Lernen für Reisende: Hiragana/Katakana,
Wörter, Grammatik, eine durchgehende „Reise" (Lernpfad mit Geschichts-Kapiteln),
Üben (Wiederholen, Situationen, Werkzeuge) und „Mein Japanisch“ (Kann-Liste, Satzbuch,
Nachschlagen, Statistik mit XP, Level, aktiven Tagen).
React + Vite, Daten in Firebase/Firestore, Deployment via GitHub Pages.

---

## 1. Schichten & Abhängigkeitsrichtung

Importe zeigen **immer nach unten**, nie nach oben oder seitwärts über Schichten
hinweg. So bleibt der Graph zyklenfrei und jede Datei ist isoliert verständlich.

```
main.jsx
  └─ AuthGate.jsx            (Login-Wand, Auth-Context)
       └─ LangGate.jsx       (Sprachwahl nach dem Login, Sprach-Context; lädt lazy;
            │                 zeigt Schreibfehler der Sprachwahl als Banner)
            ├─ TabiApp.jsx   (Japanisch. Orchestrator: Header nur mit ⚙, TabBar mit 3 Tabs,
            │   │             ProgressCtx-Provider, lazy-geladene Screens)
            │   └─ screens/      (ein Vollbild je Tab; default-Export, lazy)
            │        └─ components/   (geteilte UI-Bausteine)
            │             └─ lib/     (reine Logik: SRS, Pfadzustände, Szene-SVG …)
            │                  └─ data/    (reine Inhaltsdaten, kein React)
            │                       └─ theme.js · state/ · useProgress.js · kanaStrokes.js
            └─ ne/NepaliApp.jsx  (Nepali, Geschwister von TabiApp; eigene Schichten
                                  unter src/ne/, Importregel s. „Zweig ne/" in §2)
```

Faustregel beim Importieren aus `src/<schicht>/datei`:
`screens → components → lib → data`, dazu quer erlaubt: `theme`, `state/ProgressContext`,
`state/NavContext`, `hooks/` (React-Hooks über den Contexts, z. B. `hooks/useReview.js`),
`useProgress`, `kanaStrokes`, außerdem `useAuth` (aus `AuthGate.jsx`) und `useLang`
(aus `LangGate.jsx`) für Screens und Apps. Die Wurzel-Stores `accessStore.js` und
`useProfile.js` hängen an `firebase`, `lib/` und `useProgress.js` (`localDate`, `isDeniedError`). Eine Datei darf **nie** aus ihrer eigenen oder einer
höheren Schicht importieren (außer Geschwister in `lib/` mit klarer Richtung, s. u.).

---

## 2. Verzeichnis-Karte (was liegt wo)

### Wurzel `src/`
| Datei | Rolle |
|---|---|
| `main.jsx` | Mount-Punkt: `<AuthGate><LangGate/></AuthGate>`. |
| `AuthGate.jsx` | Google-Login, Freigabe-Prüfung (Admin aus `ADMIN_EMAILS`, sonst Dokument `allowed/<e-mail>` in Firestore; Zustände prüfen/Kein Zugang/Offline), `useAuth()`-Context mit `user`, `logout`, `isAdmin`, `recheckAccess`. |
| `firebase.js` | Firebase-Init; exportiert `auth`, `db`, `ADMIN_EMAILS`, `isConfigured`. `db` läuft mit persistentem Offline-Cache (IndexedDB, mehrere Tabs geteilt) – lesen/schreiben funktioniert auch offline, Sync folgt automatisch. |
| `useProgress.js` | **Firestore-Hook + Fortschritts-Domäne**: `useProgress(uid, lang = 'ja', opts)` (live-Daten der gewählten Sprache + Schreib-Funktionen + `saveError`; Dokumentpfad über `progressPath` aus `lib/lang.js`), `DEFAULT_PROGRESS`, `emptyProgress` (was `reset()` schreibt), `progressView` (zeigt beim Sprachwechsel nie den Stand der anderen Sprache), `afterListenerError`, `isDeniedError`, `localDateTime`, `addHours`, `isDue`, `LAPSE_RETRY_HOURS`, `computeStats`, `dueItems` (fällige unter den übergebenen Karten; `dueKana` bleibt als Alias), `sm2`, `getSettings`, `localDate`, `addDays`, `SETTINGS_DEFAULTS`, `SRS_STAGE_BOUNDS`. Fortschritts-Felder u. a. `completedTalks` (gemeisterte freie Gespräche) und `extraPhrases` (aus Gesprächen übernommene Wendungen; `addPhrase` legt sie an UND plant sie als SRS-Karte ein). `reviewCard` schreibt neben dem SM-2-Ergebnis das optionale `lr` (Tag der letzten Bewertung, gilt auch für Nepali, dort ungelesen). **Wiedereinstieg:** optionale Felder `lastActive` (schreiben alle XP-Gutschriften, `reviewCard` und `finishComeback` mit), `comebackAt`, `comebackDone`, `comebackMemo` (`{ at, steps }`: erledigte Ablauf-Schritte), `etappeStatus`, `etappeStatusAt` (Tag des letzten Kurz-Tests), `etappeStatusKeys` (Welten dieses Tests); Schreib-Funktionen `startComeback` (Tag der Rückkehr), `finishComeback(backlogKeys)` (comebackDone + geglätteter Rückstand in EINEM setDoc), `saveQuickTest(statusPatch, strongKeys)` (setzt auch `etappeStatusAt`/`etappeStatusKeys`), `markComebackStep(at, step)`; **Etappen-Checks (Stufe 11):** optionales Feld `checks` (`{ eX: { best, at, passed } }`), `saveCheck(stageId, { correct, total })` (`checkPatch` aus `lib/checkScore.js`, einmalig `XP_PER_CHECK`, kein SRS) und `initSetting(name, compute)` (leitet eine fehlende Einstellung EINMALIG aus dem Server-Stand ab, offline nichts, höchstens ein Schreibversuch je Sitzung; nur `TabiApp` für `settings.stampedAtLaunch`, das `emptyProgress` mitleert); reine Helfer `spreadBacklogPatch` (heute + 1 + floor(i/15), höchstens + 14, `backlogPerDay`, `backlogSpreadDays` = Anzahl Tage), `staggerPatch` (heute + 3 … 10), beide nur `due` und nur nach hinten, `dayPlus(tag, n)`. `computeStats` (mit `streak`) bleibt hier für den Nepali-Zweig; die japanische UI liest `lib/stats.js`. Schreibvorgänge laufen über das interne `safeWrite` (try/catch → `saveError`), damit ein echter Schreibfehler (Firestore-Regel, Quota) sichtbar wird statt den Fortschritt still zu verlieren. Unit-Tests: `useProgress.test.js`. |
| `LangGate.jsx` | Nach dem Login: entscheidet per `useProfile`, welche App läuft. Neue Person ohne Lernstand → Auswahlbildschirm („Was möchtest du lernen?“), aber nur, wenn `selectableLangs(isAdmin)` mehr als eine Sprache enthält (derzeit nur der Admin); sonst wird die einzige wählbare Sprache still verwendet; sonst `TabiApp` bzw. `ne/NepaliApp` (beide `React.lazy`, `key={lang}`). Stellt `useLang()` = `{ lang, setLang, langs, error }` bereit. |
| `useProfile.js` | `useProfile(uid, isAdmin, onDenied)` → `{ lang, loading, setLang, error }`. Liest `users/{uid}/meta/profile` per `onSnapshot`, prüft einmalig per `getDoc`, ob `users/{uid}` existiert, und wendet `lib/lang.js: initialLang` an. Zeigt nie wegen eines langsamen oder fehlgeschlagenen Lesens die Auswahl. Nur `setLang` (ausdrückliche Wahl) schreibt `{ lang }`; der stille Standard nicht. Die Entscheidungstabelle steckt als reine Funktion in `lib/lang.js: resolveLang` (getestet); der Hook sammelt nur die Eingaben. Geräte-Hinweis: die aufgelöste Sprache steht in `localStorage` unter `tabi_lang_<uid>` und trägt nur, solange die Lesevorgänge noch laufen (Kaltstart ohne Netz); `setLang` lehnt nicht wählbare Sprachen ab. Dev-Bypass (kein `uid` oder keine `db`): Sprache aus `?lang=`, nur im Speicher. |
| `accessStore.js` | Freigabeliste in Firestore (`allowed/<e-mail>`): `watchAllowed` (Live-Liste, nach E-Mail sortiert), `addAllowed`, `removeAllowed`. Nur der Admin darf schreiben (Firestore-Regeln). |
| `kanaStrokes.js` | Generierte KanjiVG-Strichpfade: `HIRAGANA`, `KATAKANA`, `KANA_STROKES`, `STROKE_VIEWBOX`. (Generator: `scripts/gen-kana-strokes.mjs`.) |
| `theme.js` | `C` (Farb-Token) · `JP` (japanischer Font-Stack) · `NE` (Devanagari-Font-Stack). |
| `TabiApp.jsx` | Root-Orchestrator (≈120 Z.). Drei Tabs `reise` · `ueben` · `meinjapanisch` (`components/ui.jsx: JA_TABS`), dazu `einstellungen` hinter dem ⚙ im Header (Rücksprung auf den vorigen Tab). Der Header zeigt nur Hanko, Titel und ⚙ – Level steht in „Mein Japanisch → Statistik“, Abmelden unter Einstellungen → Konto. Hält Tab-State, lädt Screens via `React.lazy`, stellt `ProgressCtx` bereit (samt `loading`) und `NavCtx` mit `go(aktion)`: führt eine Aktion aus `lib/today.js: nextAction` aus (Ziel nach `state/NavContext.js: navTarget`) – `'review'` → `startReview` (Üben, `initialMode`), `'comeback'`/`'next'`/`'practice'`/`'talk'` → Reise mit der einmaligen Prop `initialAction` (+ `onConsumeInitial`), `'rest'` → nichts. Ein offenes Vollbild-Overlay schließt sich dabei (Tab-Wechsel hängt den Screen neu ein; im selben Tab schließen die Effekte von `initialAction`/`initialMode` die Overlays). **Lade-Tor** wie in `ne/NepaliApp.jsx`: solange `loading` (aus `useProgress`) wahr ist, steht statt des Screens `ScreenFallback` (Kopfzeile und TabBar bleiben) – so rechnet kein Screen mit dem leeren Standard, und das Auto-Scroll der Reise zur nächsten Station läuft erst mit echtem Lernstand. |

### `ne/` — Zweig für Nepali (Yatra)
Alles Nepalische liegt unter `src/ne/` mit denselben Schichten wie oben.

| Datei | Rolle |
|---|---|
| `ne/NepaliApp.jsx` | Root der Nepali-App: Kopfzeile (Level, ⚙ mit 44 px; Sprachwechsel und Abmelden sind in die Einstellungen gewandert, weil die Kopfzeile bei 360 px dreizeilig umbrach), Speicherfehler-Banner, `ProgressCtx` für Sprache `ne` mit `settings: neSettings(progress)`, Tabs wie `TabiApp` (Reise, Lernen, Üben, Fortschritt + Einstellungen über ⚙; `TabBar` mit `NE_TABS` und Schrift `NE`). Alle fünf Screens lazy. Einplan-Effekt wie `TabiApp`: bei Änderung von `completedLessons`/`completedWordBlocks`/`completedGrammar`/`completedChapters`/`srs` → `scheduleNew(learnedItems(progress))` (idempotent; `completedDialogs` gehört bewusst nicht dazu – Szenen bringen keine Karten). `goToReview` springt mit `initialMode: 'srs'` in den Üben-Tab (Fortschritt → „jetzt wiederholen“). **Lade-Tor:** solange `loading` (aus `useProgress`, auch im Context) wahr ist, zeigt die Hülle statt JEDES Screens `ScreenFallback` (Kopfzeile bleibt) – kein Screen initialisiert Stapel/Runden aus dem leeren Standard, keine erledigte Lektion wirkt offen. `ScreenFallback` (auch Suspense-Platzhalter) bietet nach 4 s „Zu Japanisch wechseln“ und „Abmelden“ (44 px), damit beides nicht an einem hängenden lazy Chunk hängt. |
| `ne/lib/reviewQueue.js` | Reine Regeln einer Wiederholungsrunde (unveränderlicher Zustand): `startSession(deck, dueKeys)`, `rateCard(state, quality)` → `{ state, review }` (`review` = `{ key, quality }` für `reviewCard` oder `null`), `currentCard`, `isFinished`. „Nochmal“ (< 3) ans Ende; jede Karte höchstens einmal je Runde in den Plan, mit ihrer ersten Bewertung; nur beim Start fällige Karten; Runde endet bei leerer Warteschlange. Tests: `reviewQueue.test.js`. |
| `ne/lib/learned.js` | Eine Quelle für alle Stapel und Zähler (Gegenstück zu `lib/learned.js` + `srsItemInfo`): `learnedItems(progress)` → Karten-Schlüssel (NFC, ohne Doppel; erst die Zeichen abgeschlossener Schrift-Lektionen in Lektionsreihenfolge, dann die Wörter abgeschlossener Wortblöcke über `learnedWords` als `wordKey(dev)`, dann die intro-Wörter abgeschlossener Kapitel (`chapterWords`, Kapitel-Reihenfolge = Pfad-Reihenfolge) ebenfalls als `wordKey(dev)` – das Ziel `'goal'` in `completedChapters` fällt dabei weg –, dann je abgeschlossenem Grammatik-Thema `grammarKey(id)` in `GRAMMAR_ORDER`), `itemInfo(key)` → Zeichen `{ key, front, roman, de, kind: 'script', say, kindLabel }` (`front` = `shown`, `de` = Merkhilfe) bzw. für `w:`-Schlüssel Wort `{ key (mit Präfix), front: dev, roman, de, kind: 'word', say: dev, kindLabel: 'Wort', ex }` (`ex` = Beispielsatz; ein Kapitelwort holt Umschrift und Bedeutung aus `CHAPTER_WORD`, `ex: null`; ein unbekannter `w:`-Schlüssel zeigt den Text ohne Präfix, `ex: null`) bzw. für `g:`-Schlüssel `{ key, front: glyph, roman: '', de: title, kind: 'grammar', say: '', kindLabel: 'Grammatik', ex: null, summary }` (unbekanntes Thema: `front` = id ohne Präfix); alle Text-Felder Strings, nie `undefined`, auch für unbekannte Schlüssel. **Schlüssel-Regel:** Zeichen = der Text, Wörter = `w:` + Text (`wordKey(dev)`, exportiert; `WORD_PREFIX`), Grammatik = `g:` + id – so sind `छ` (Konsonant) und `w:छ` („sechs“) zwei Karten; `learned.test.js` prüft ohne Ausnahmeliste, dass kein Schlüssel aus zwei Quellen kommt. `srsEntry(progress, key)` (Lookup über `nfc`; findet auch einen Altbestand unter anderer Unicode-Form), `dueItems(progress)` (gelernt und `isDue`, ungeplant zählt als fällig – wie `dueKana`), dazu `KIND_LABEL` und `alone` (kombinierende Zeichen auf ◌) für die Anzeige. Tests: `learned.test.js` (inkl. zerlegte/zusammengesetzte Form → derselbe `srs`-Eintrag). |
| `ne/lib/settings.js` | `NE_SETTINGS_DEFAULTS` (`showRoman: true`) und `neSettings(progress)` = japanische `SETTINGS_DEFAULTS` + Nepali-Standards + Gespeichertes. Einzige Lesestelle für Einstellungen im Nepali-Zweig; `SETTINGS_DEFAULTS` selbst bleibt unverändert (Japanisch erbt keinen Schalter). Tests in `learned.test.js`. |
| `ne/lib/srs.js` | `SRS_RATINGS` (Nochmal 1 · Schwer 3 · Gut 4 · Leicht 5), `SRS_STAGES` (Grenzen aus `SRS_STAGE_BOUNDS`), `feedbackColor` – bewusst dieselben Werte wie `lib/srs.js`, das hier nicht importiert werden darf; bei Änderungen dort nachziehen. |
| `ne/components/sound.jsx` | Die einzige Fassung der Ton-Bausteine (Lektion, Lernen, Üben): `useSound()` (`null` = prüfen, dann `true`/`false` aus `soundAvailable`), `usePlayback()` (Token je Klick: nur die jüngste Wiedergabe setzt die „spricht…“-Anzeige zurück, Unmount bricht laufende Folgen über `playSequence` ab, kein State nach Unmount), `ListenButton({ text, sound, label, quiet, ariaLabel })` (`ariaLabel` für Knöpfe ohne sichtbaren Text, z. B. „Anhören: पानी“; prüfen → gesperrt; kein Ton → `NoSoundMark` bzw. mit `quiet` gar nichts; Ton → 44-px-Knopf über `usePlayback`), `NoSoundMark` (stummes 🔇, `aria-label` „kein Ton“), `NoSoundBanner({ sound, extra, style })` (der Hinweis, je Screen einmal ausgeschrieben, nur bei `sound === false`; Text aus `noSoundHint(showRoman)` – mit Umschrift „die Umschrift zeigt dir die Aussprache“, ohne der Verweis auf die Einstellungen), `useListenProbe(text, key = text)` → `{ sound, shown, reveal, canReveal(answered) }` (Hör-Aufgabe: Ton beim Zeigen prüfen, mit Ton einmal vorlesen, ohne Ton das Geschriebene sofort zeigen; „Nichts gehört? … zeigen“ auch während der Prüfung; `text = null` → keine Probe; benutzt von der Hör-Aufgabe im Kapitel und der Hörfrage im Wort-Quiz). Kreis-Import mit `text.jsx` (`useShowRoman`) – unschädlich, beide nutzen sich erst beim Rendern. |
| `ne/lib/soundRules.js` | Reine Ton-Regeln für `sound.jsx`: `noSoundHint(showRoman)`, `PROBE_START` (`{ sound: null, shown: false }`), `probeResult(state, ok)` (kein Ton → `shown`; schon Eingeblendetes bleibt), `offerReveal(state, answered)`. Tests: `soundRules.test.js`. |
| `ne/components/lesson.jsx` | Gemeinsamer Rahmen aller Lektionen (Schrift, Wörter, Grammatik, Kapitel, Ziel, Szenen): `LessonFrame({ title, step, total, onClose, footer })` (✕ 44 px, Balken, Zähler; `footer = null` → keine Fußleiste; springt je Schritt an den Anfang), `useFinishOnce(onComplete, onClose)` → `[finishing, finish]` (Ref-Sperre, sofort buchen, nach 350 ms schließen – kein Doppeltipp auf der TabBar), `useOnce(fn)` (erster Aufruf gewinnt – Weiter-Knöpfe einmal beantworteter Aufgaben), `LessonDone({ xp, alreadyDone, sub, alreadyNote, before, children })` (🎉, धेरै राम्रो!, Unterzeile, `before` (Sterne, Trefferzahl), dann +XP oder bei Wiederholung der Hinweis ohne XP, danach `children`), `stepLabel(text)` (kleine Schritt-Überschrift). |
| `ne/components/Choice.jsx` | `Choice({ dev, roman, text, de, showDe, state, disabled, onClick, size, textSize, align, ariaLabel })`: EINE Antwort-Option für jede Stelle, an der man eine von mehreren Möglichkeiten antippt (Schrift- und Wort-Quiz, Kapitel-Aufgaben, Szenen, `GapDrill`, Erkennen im Üben). Regel: Devanagari immer, Umschrift nur mit `showRoman`, Bedeutung nur mit `showDe` (nach der Auflösung bzw. bei falscher Wahl), Farben über `feedbackColor`, ≥ 52 px hoch. Klartext-Optionen (deutsche Bedeutung, Lesung im Schrift-Quiz) über `text`. `ChoiceGrid({ columns })` = Raster mit 8 px Abstand. |
| `ne/lib/choice.js` | `choiceState(option, picked, correct)` → `'neutral'` (noch keine Wahl; 0 ist eine Wahl) \| `'correct'` \| `'wrong'`. Tests: `choice.test.js`. |
| `ne/screens/ueben.jsx` | Üben-Tab (default, `initialMode`/`onConsumeInitial` wie Japanisch): Fällig-Banner, **Wiederholen** (`SRSQuiz`: Front groß in `NE` → Aufdecken → bei Zeichen Umschrift, Zeichenart, Merkhilfe; bei Wörtern vorn die Umschrift nur mit `showRoman` und die Frage „Was bedeutet das?“, aufgedeckt Umschrift, Bedeutung und der Beispielsatz als `TappableSentence`; Anhören nur mit Ton → vier Bewertungen. **Grammatik-Karten** (`g:`) dagegen als EIN Lückensatz (`GrammarReview` → `GapDrill`, Übung über `pickDrill(topic, srsEntry, Math.random, avoid)` einmal beim Erscheinen gewählt; `avoid` = zuletzt gezeigte Frage dieser Karte, damit ein „Nochmal“ in derselben Runde eine andere Übung bringt); keine vier Knöpfe – richtig beim ersten Versuch = 4, falsch = 1 (`GRAMMAR_QUALITY`); Rundenregeln aus `lib/reviewQueue.js`, gerechnet auf einer Ref, damit ein Doppeltipp nicht doppelt schreibt), **Fleiß** (alle gelernten Karten, `freeSize`), **Erkennen** (nur Zeichen) aus einer Fragenquelle (`buildScriptQuiz` mit `settings.options`, `roundSize` Fragen): „Lesen“ (Zeichen → Lesung), „Finden“ (Lesung → Zeichen) und nur mit Ton „Hören“ (Ton → Zeichen, mit „Umschrift zeigen“ als Ausweg); ohne Ton ist „Hören“ sichtbar gesperrt mit Hinweis. **Gespräche:** Kachel „Szenen“ (geschafft / alle, volle Breite) → `DialogHub` aus `screens/dialog.jsx`. Kopfzeile `UebenHead` mit `closeSize={44}`; `UebenEmpty`/`UebenDone` geteilt. |
| `ne/screens/fortschritt.jsx` | Fortschritt-Tab (default, `onReview`): XP/Level/Streak, „Diese Woche“ (`weekSummary`: XP, aktive Tage; darunter „neu gelernt“ aus den Tageszählern in `history` über `weekLearned` – nur Arten über 0, sonst „noch nichts Neues gelernt“), Level-Balken, XP-Verlauf (`periodBuckets`, Woche/Monat/Jahr), Karten nach Kenntnisstand (über `learnedItems` mit geplantem `srsEntry`) mit Fällig-Knopf, Stand von Schrift, Wörtern und Grammatik (gezählt je Art über `itemInfo(key).kind`: `script`, `word`, `grammar`; Stationen, Wortblöcke bzw. Themen; Wörter-Gesamtzahl = Wortblock-Wörter + `CHAPTER_WORD`, weil Kapitelwörter ebenfalls `word`-Karten sind). Kapitel-Sterne stehen auf der Karte; keine Abzeichen. |
| `ne/lib/week.js` | `weekLearned(week)` → `{ n, label }[]` in fester Reihenfolge Zeichen (`kana`), Wörter (`words`, Wortblöcke und Kapitel-Wörter), Grammatik-Themen, Kapitel, Szenen; nur Arten über 0, Einzahl/Mehrzahl. Eingabe = `weekSummary(progress)` aus `lib/progress.js`. Tests: `week.test.js`. |
| `ne/screens/settings.jsx` | Einstellungen (default, `onClose`): Sprache wechseln (nur bei mehreren wählbaren Sprachen), „Umschrift bei Wörtern und Sätzen“ an/aus (`showRoman`; wirkt erst mit Wörtern/Sätzen – bei Schriftzeichen steht die Umschrift überall immer), Tagesziel, Rundengröße, Antwortmöglichkeiten (− / + mit 44 px), Konto (Abmelden), Nepali-Lernstand zurücksetzen (`window.confirm`, nennt ausdrücklich: nur Nepali, Japanisch bleibt), `AdminUsers` nur für den Admin. Keine API-Keys (noch keine KI im Zweig). |
| `ne/screens/lernen.jsx` | Lernen-Tab als Bibliothek (default), Umschalter „Zeichen“ / „Wörter“ / „Grammatik“ (44 px). **Grammatik:** alle Themen in `GRAMMAR_ORDER` (Zeichen, Titel, Kurzbeschreibung; erledigte mit ✓, nicht erledigte mit grauer Zeichen-Kachel bei voll lesbarem Titel, „Kommt noch auf der Reise“ nur bei Themen, die weder erledigt noch die offene Station sind (`stationStates`); alles aufschlagbar); Antippen → `GrammarSheet` (`GrammarHead`, `GrammarExplain`, `GrammarExamples` aus `components/grammar.jsx`; keine Übungen, kein XP). **Wörter:** Abschnitte in Pfad-Reihenfolge – Wortblöcke frei einsehbar wie die japanische `WordLibrary` (✓ bei erledigtem Block) und die intro-Wörter jedes Kapitels unter „📖 KAPITEL n · Titel“ (✓ bei erledigtem Kapitel; bis dahin grau, als Zeile ohne Knopf, „öffnet sich mit dem Kapitel“ – die einzige Sperre der Bibliothek, die Wörter gehören zur Geschichte); je Wort Devanagari, Umschrift nach `showRoman`, Bedeutung; Antippen → `WordSheet({ word, source })` (Herkunft, Umschrift immer, Bedeutung, Anhören nur mit Ton, Beispielsatz als `TappableSentence` mit Übersetzung bzw. bei Kapitel-Wörtern die `note`). **Zeichen:** Zeichentafel nach Lektion (Umschrift immer unter dem Zeichen, unabhängig von `showRoman`; ✓ bei erledigter Lektion; ohne Ton einmal der ausgeschriebene Hinweis), Antippen → `LibSheet` als Overlay über der weiter gerenderten Tafel (Scroll-Position bleibt) mit großer Form, ◌-Form, Zeichenart, Umschrift (immer), Anhören/Hinweis, Merkhilfe und den Laut-Hinweisen, in denen das Zeichen vorkommt; eigener Eintrag „Laut-Hinweise“ mit allen `SCRIPT_NOTES` und Paaren. |
| `ne/data/path.js` | `NE_PATH`: der vollständige Lernpfad in verbindlicher Reihenfolge (Schema und Reihenfolge unten) – neun Welten mit Kapiteln, Szenen und dem Ziel als letzter Station; dazu `GOAL_ID` (`'goal'`, hier definiert, damit `lib/path.js` die Kapitel-Logik nicht laden muss). |
| `ne/data/chapters.js` | `CHAPTERS` (zehn Kapitel `nc1…nc10`, Schema unten), `CHAPTER_BY_ID`, `chapterWords(chapter)` (intro-Wörter, NFC), `CHAPTER_WORD` (`{ [dev]: { roman, de, chapter } }` aller intro-Wörter). Reine Daten, Nepali-Inhalt gegengelesen. Tests: `chapters.test.js` (Pflichtfelder je Art, Antwort unter den Optionen, Satzbau legbar, `alsoAccept` = Umstellungen, `romanFits`, Wortschatz Schritt für Schritt, keine Grammatik vorweg). |
| `ne/lib/chapters.js` | Reine Kapitel-Logik: `GOAL_ID` (aus `data/path.js` weitergereicht), `TASK_KINDS`/`isTask` (audio, dialog, gap, tf, build), `chapterSrsKeys(chapter)` (intro-Wörter als `wordKey`, ohne Doppel), `chapterStars(chapter, results)` – **Regel:** `results = { [Schritt-Index]: richtig? }` eines Durchgangs; kein Fehler → 3, höchstens zwei → 2, sonst 1; eine Aufgabe ohne Ergebnis zählt als Fehler –, `isBuildCorrect(step, tiles)` (gelegter Text in NFC = `answer` oder eine `alsoAccept`-Reihenfolge), `canCheckBuild(step, n)` (Prüfen erst, wenn genau `answer.length` Stücke liegen), `chapterReading(text)` (Umschrift eines Satzbau-Stücks/einer Lücken-Option: intro-Wörter und Tokens der Erzähl-Zeilen, sonst `readingOf`, Stamm + Anhängsel, mehrere Wörter Teil für Teil, unbekannt → `''`), `journeySummary(progress)` → `{ chars, words, grammar, chapters }` (über `learnedItems`/`itemInfo`, Kapitel über `CHAPTERS`). Tests: `chapters.test.js` (inkl. jede echte Satzbau-/Lücken-Option hat eine `romanFits`-Umschrift). |
| `ne/components/BuildStep.jsx` | `BuildStep({ step, sound, onDone, nextLabel })`: Satzbau. Deutsche Bedeutung oben, Stücke (einmal gemischt, über den Index geführt – gleiche Stücke stören nicht) antippen = anhängen, gelegtes Stück antippen = zurücknehmen, „↶ Zurück“ nimmt das letzte; „Prüfen“ einmal über `isBuildCorrect`, erst freigegeben, wenn so viele Stücke liegen wie die Antwort hat (`canCheckBuild` – mit Ablenkern sähe man sonst nicht, wann der Satz vollständig ist); danach der Satz mit Umschrift (nach Schalter), „Auch richtig: …“ für `alsoAccept`, Anhören nur mit Ton; „Weiter“ ruft `onDone(richtig?)` genau einmal. Stücke mit Umschrift (`chapterReading`, nach Schalter), alle Knöpfe ≥ 44 px. |
| `ne/screens/chapter.jsx` | Eigene Datei (players.jsx wäre sonst > 1000 Zeilen); `LessonFrame`/`useFinishOnce`/`useOnce`/`LessonDone`/`stepLabel` aus `components/lesson.jsx`, Optionen über `Choice`. `ChapterPlayer({ chapter, alreadyDone, onComplete(sterne), onClose })`: Einleitung (Titel, Ort, Zusammenfassung, ohne Ton einmal `NoSoundBanner`) → Schritte → Abschluss (`LessonDone`: Sterne von 3, XP oder „schon abgeschlossen“, neue Wörter). **story:** deutscher Text, Nepali-Zeile als `TappableSentence` (Tipp-Hinweis an der ersten). **intro:** `NeText` groß, Bedeutung, Notiz, Anhören nur mit Ton. **audio:** Ton beim Zeigen geprüft (`useListenProbe`) – mit Ton einmal vorgelesen plus „Nichts gehört? Satz zeigen“, ohne Ton steht `say` sofort geschrieben da und die Frage heißt „Was steht da?“ (Leseaufgabe); deutsche Optionen. **dialog:** Zeile mit Umschrift (nach Schalter), Nepali-Optionen mit `optionsMeta.roman`; Übersetzung der Zeile und Bedeutung JEDER Option erst nach dem Antippen. **gap:** `GapDrill` mit `readOption = chapterReading`. **tf:** Satz (Übersetzung erst NACH der Antwort – sie verriete die Lösung), Aussage, „Stimmt“/„Stimmt nicht“. **build:** `BuildStep`. Jede Aufgabe einmal beantwortet, eigener Weiter-Knopf (Fußleiste dann aus), Ergebnis je Schritt-Index → `chapterStars`. `ChapterDiary({ onClose })`: Erzählung aller abgeschlossenen Kapitel am Stück, Nepali-Zeilen antippbar. `GoalScreen({ alreadyDone, onComplete, onClose })`: Schluss-Bildschirm „Annapurna-Blick erreicht“ mit `journeySummary` (Zeichen, Wörter, Grammatik-Themen, Kapitel), Abschluss über `useFinishOnce`. |
| `ne/data/dialogs.js` | `DIALOGS` (sechs Szenen, Array-Reihenfolge = Pfad-Reihenfolge nd1, nd3, nd4, nd5, nd2, nd6; Schema unten), `DIALOG_BY_ID`. Tokens entstehen beim Laden aus einem Lexikon in der Datei – ein fehlendes Wort bricht sofort ab. Nepali-Inhalt gegengelesen. Tests: `dialogs.test.js` (6 Szenen, 5–8 Züge, drei Optionen mit genau einer Antwort, `optionsMeta` vollständig, `romanFits`, Tokens ergeben Satz und Umschrift, Wortschatz nur aus Blöcken/Themen vor der Szene + Funktionswörter + `newPhrases`, auch in falschen Optionen). |
| `ne/lib/dialog.js` | Reine Szenen-Logik (Gegenstück zu `lib/dialog.js`): `knownWords(progress)` (bekannt laut Lernstand = `knownAfter(NE_PATH, isNodeDone)` aus `lib/known.js` – dieselbe Regel wie das Wort-Audit: Funktionswörter, Eigennamen, Wörter erledigter Blöcke samt Teilen, Formen/neue Wörter erledigter Themen, intro-Wörter erledigter Kapitel, `newPhrases` gespielter Szenen), `bookDialog(completeDialog, dialog, wasDone)` (Abschluss einer Szene buchen – eine Fassung für Reise und Üben: `XP_PER_DIALOG` und `{ scenes: 1 }` nur beim ersten Mal), `answerWords(dialog)` (antippbare Wörter der Antwortsätze), `dialogGate(dialog, progress)` → `{ open, missing }` – **Regel:** offen, wenn jedes Antwort-Wort bekannt ist (`isKnownWord`; die eigenen `newPhrases` zählen, das Aufwärmen lehrt sie) oder die Szene schon gespielt ist –, `sceneOpen(dialog, progress)` (Übersicht im Üben: gespielt, oder Station auf der Karte nicht `locked` UND `dialogGate` offen – nichts außer der Reihe, wie im Japanischen), `explainMissing(dialog, words)` → `{ dev, de, where }[]` (Bedeutung aus dem Token der Szene, `where` = Titel der Station, die das Wort zuerst lehrt – über `taughtWords`), `phrasesFromTurns(turns)` → `{ dev, roman, de, tokens }[]` (Antwortsätze, NFC, ohne Doppel, Spielreihenfolge), `warmupPhrases(dialog)` (erst `newPhrases` ohne Tokens, dann die Antwortsätze), `warmupOptions(list, i, rand, count = 3)` (richtige + andere Wendungen der Szene, nie gleicher Text, gleiche Bedeutung oder eine Wendung, deren Wörter ganz in der anderen stecken – कति भयो / „दिदी, कति भयो?“ wären sonst beide richtig), Aufwärm-Runde `startWarmup(n)`/`answerWarmup(state, ok)`/`warmupDone` (falsch → ans Ende, nie Sperre), `firstTryScore(results, n)`. Tests: `dialog.test.js`. |
| `ne/lib/known.js` | **Eine Regel für „schon gelernt“** – Audit (`scripts/audit-ne.mjs`) und Lernstand (`lib/dialog.js`) nutzen sie beide: `PROPER_NAMES` (आशा, माछापुच्छ्रे – antippbar, nie Lernwort), `baseKnown()` (Funktionswörter + Eigennamen, neue Menge), `wordParts(dev)` (NFC, an Leerzeichen getrennt), `introWords(step)` (intro-Schritt eines Kapitels), `taughtWords(node, course = COURSE)` (was eine Station lehrt: Wortblock-Wörter; Themen-Formen und -Wörter; Kapitel-intro-Wörter; `newPhrases` einer Szene – ohne Daten nichts), `makeCourse({ blocks, grammar, chapters, dialogs })`/`COURSE` (Nachschlage-Form, echter Kurs), `knownAfter(path, isDone, course)`. Tests: `known.test.js`. |
| `ne/screens/dialog.jsx` | `DialogPlay({ dialog, alreadyDone, onComplete, onClose })` im `LessonFrame`: Einleitung (Emoji, Titel, Ort, `sceneDe`, Rolle; ohne Ton einmal `NoSoundBanner`; bei `alreadyDone` „Direkt in die Szene“) → Aufwärmen: alle Sätze auf einen Blick (neue Wendungen zuerst, „NEU“; Antwortsätze als `TappableSentence`, Bedeutung, Anhören nur mit Ton) → je Wendung eine Abfrage „Wie sagst du das?“ (deutsche Bedeutung → drei Nepali-Wendungen, `warmupOptions`; falsch → kommt am Ende nochmal, „🔁 nochmal“) → Szene Zug für Zug (`TurnStep`: NPC-Zeile IMMER geschrieben als `TappableSentence`, Satz-Anhören nur mit Ton; leere NPC-Zeile = Regieanweisung `de` sofort sichtbar; Optionen gemischt, Umschrift nur mit Schalter; falsch → die Option rot mit IHRER Bedeutung und „passt hier nicht“, gesperrt, nochmal versuchen; richtig → Übersetzung der NPC-Zeile und Bedeutung aller Optionen, Antwort anhören nur mit Ton, Weiter) → Abschluss (Anzahl beim ersten Versuch richtig, `XP_PER_DIALOG` oder „schon abgeschlossen“, die Antwortsätze). Rahmen, Abschluss (`LessonDone`) und Optionen (`Choice`) aus den geteilten Bausteinen; Abschluss über `useFinishOnce`; vergibt selbst nichts. `DialogHub({ onClose })`: Szenen-Übersicht im Üben in Pfad-Reihenfolge – offen nach `sceneOpen`, sonst gesperrt mit bis zu drei fehlenden Wörtern samt Bedeutung und lehrender Station (`explainMissing`) bzw. „Kommt auf deiner Reise noch“; Abschluss bucht über `bookDialog` (wie die Reise) nur beim ersten Mal (`wasDone` beim Öffnen gemerkt). Ohne Ton ist alles spielbar – es gibt keine Hör-Aufgabe. |
| `ne/lib/path.js` | Reine Pfad-Logik: `isNodeDone(node, progress)` (Typ → Fortschritts-Feld, unbekannter Typ → `false`; das Ziel zählt über `'goal'` in `completedChapters`), `nodeMeta(node)` → `{ title, glyph }` oder `null` (Überschrift oder Station ohne heutige Daten; Wort-Station: Blocktitel und Thema-Emoji, `null` für einen Block, den `words.js` nicht kennt; Grammatik-Station: Titel und Zeichen des Themas; Kapitel: Kapiteltitel und 📖; Szene: Szenentitel und ihr Emoji (🚕, 🍛 …); Ziel (nur id `goal`): „Ziel: Annapurna-Blick“ und 🏔️ mit Emoji-Variante U+FE0F – ohne sie zeichnen manche Schriften den Berg schwarz), `nextOpenIndex(path, progress)` (erste nicht erledigte Station mit Daten, sonst `path.length` – eine Station ohne Daten ist weder erledigt noch offen und hält die dahinter nicht auf), `stationStates(path, progress)` → je Eintrag `'done' \| 'current' \| 'locked' \| null`, `wordsBefore(path, blocks, id)` (Wörter der Wort-Stationen vor dem Block, Pfad-Reihenfolge; Ablenker-Vorrat des Wort-Quiz). Tests: `path.test.js`. |
| `ne/lib/scriptQuiz.js` | Reine Logik der Schrift-Lektion und der Erkennen-Übungen: `buildScriptQuiz(chars, rand, optionCount = 3)` (je lesbares Zeichen eine Frage mit `optionCount` Optionen, dazu `optionChars[i]` = Zeichen zur Option `i` – so dient dieselbe Frage auch umgekehrt „Lesung → Zeichen“, eindeutig, weil die Lesungen verschieden sind; entdoppelt über `roman`, nie zwei gleich lautende Optionen; Halant/Danda mit Klammer-`roman` fehlen im Lese-Quiz; Ablenker zuerst aus der Lektion, dann gleiche Zeichenart, dann alle; Frage je Art: Lesung / Laut am क / Zahl), `notesForLesson(id)` (Laut-Hinweise, deren Paar ein Zeichen dieser Lektion enthält und deren anderes Zeichen hier oder früher gelernt wurde → dental/retroflex erst bei der त-Reihe), `isReadable`, `shuffle(arr, rand)` (Fisher-Yates). Liest alles aus `SCRIPT_DATA`, nichts fest verdrahtet. Tests: `scriptQuiz.test.js`. |
| `ne/lib/scene.jsx` | Kulissen der Karte als flache SVG-Formen, Bauweise wie `lib/scene.jsx` (ein Himmel-Verlauf, ferner/naher Rücken je Band mit weichen Nähten, Requisiten am Talrand): `buildBackdrop(bands)` mit Themen `tal` (Stupa, Gebetsfahnen, Ziegelhäuser), `huegel` (Terrassenfelder, Bauernhäuser, ferne Gipfel), `see` (See mit Booten, Schilf), `berge` (Himalaya-Gipfel, Chörten, Gebetsfahnen); dazu `startFlags`, `roadPath`, `STATE_PALETTE`. |
| `ne/components/TraceCanvas.jsx` | `TraceCanvas({ char })` (default): 220-px-Mal-Fläche, Zeichen blass dahinter (Schrift `NE`), Pointer-Events (Maus, Finger, Stift; nur der Zeiger, der den Strich begann, zählt – ein zweiter Finger setzt ihn weder fort noch beendet ihn; `setPointerCapture`, Zwischenpunkte über `getCoalescedEvents`), `devicePixelRatio`-scharf, `touch-action: none` plus nicht-passiver Touch-Listener gegen Seiten-Scrollen; Knopf „Löschen“ (44 px). |
| `ne/screens/players.jsx` | `ScriptLesson({ lesson, alreadyDone, onComplete, onClose })`: Einleitung → je Zeichen „zeigen“ (Art, groß `shown`, kombinierende Zeichen zusätzlich allein auf ◌, Umschrift, Anhören, Merkhilfe) und „nachmalen“ → passende Laut-Hinweise mit Hörvergleich der Paare → Quiz (drei Optionen, bei Fehler die Merkhilfe) → Abschluss mit `XP_PER_KANA` je Zeichen. Ton: `soundAvailable()` einmal je Lektion; ohne Ton kein Anhören-Knopf – der Hinweis steht einmal ausgeschrieben in der Einleitung, in den Schritten nur ein stummes 🔇 („kein Ton“); die Lektion ist still voll benutzbar. Ton-Bausteine (`useSound`, `usePlayback`, `useListenProbe`, `ListenButton`, `NoSoundMark`, `NoSoundBanner`) aus `components/sound.jsx`, Optionen über `Choice`, `KIND_LABEL`/`alone` aus `lib/learned.js` – keine eigenen Kopien. Die Umschrift steht in Schrift-Lektionen **immer** (unabhängig von `settings.showRoman`, der erst für Wörter und Sätze gilt) – die Lesung ist das Lernziel. „Lektion abschließen“: der erste Tipp sperrt (Ref) und ruft **sofort** `onComplete` (bucht); nur das Schließen (`onClose`) kommt nach ~350 ms, damit ein Doppeltipp nicht auf der TabBar landet. Unmount in der Spanne verliert nichts und bucht nichts doppelt. Vergibt selbst nichts. **Abschluss-Muster** und Rahmen (`useFinishOnce`, `LessonFrame`, `LessonDone`) kommen aus `components/lesson.jsx` – jede Lektionsart nutzt sie. `WordBlock({ block, alreadyDone, onComplete, onClose })`: Einleitung (Thema, Wörter, ohne Ton einmal `NoSoundBanner`) → je Wort `WordStep` (Devanagari groß über `NeText`, Umschrift nach `showRoman`, Bedeutung, Anhören nur mit Ton, Beispielsatz als `TappableSentence` mit Übersetzung) → Quiz `WordQuizStep` (Fragen aus `lib/wordQuiz.js`, beim Betreten einmal gebaut; Hörfragen nur bei `sound === true`; je Hörfrage prüft `useListenProbe` den Ton beim Zeigen neu – ohne Ton steht sofort die Bedeutung da und die Frage wird zu „Bedeutung → Nepali“, mit Ton (und schon während der Prüfung) „Nichts gehört? Bedeutung zeigen“, mit Ton dazu der gemeinsame `ListenButton` – nie die Umschrift, nie ein toter Knopf; Nepali-Optionen zweispaltig in Devanagari, Umschrift nur nach Schalter; Bedeutungs-Optionen einspaltig; nach der Antwort das ganze Wort) → Abschluss mit `XP_PER_WORD` je Wort. `GrammarLesson({ topic, alreadyDone, onComplete, onClose })`: Erklärung (`GrammarHead` + `GrammarExplain`: Abschnitte des `body`, die neuen Wörter des Themas als Liste; ohne Ton einmal `NoSoundBanner`) → Beispiele (`GrammarExamples`: je Satz `TappableSentence` mit Übersetzung, Anhören nur mit Ton) → alle Übungen als `GapDrill` (`GrammarDrillStep` über `lib/drillQueue.js`: falsch beim ersten Versuch → die Übung kommt EINMAL am Lektionsende wieder; gezählt wird „beim ersten Versuch richtig“) → Abschluss mit `XP_PER_GRAMMAR` (einmal je Thema, nicht je Übung). |
| `ne/components/GapDrill.jsx` | `GapDrill({ ex, onDone, sound, head, nextLabel })`: EIN Lückensatz – dieselbe Form in der Lektion und im Wiederholen. `q` mit sichtbarer Lücke (die `＿＿` der Daten werden als markierte Leerstelle gezeigt), Optionen gemischt (einmal je Erscheinen, `useState`; ein neuer `key` mischt neu) als `Choice`, Devanagari groß, Umschrift darunter nur mit `showRoman` (`readingOf` aus `lib/readings.js`). `nextLabel` darf eine Funktion `(richtig?) → Text` sein; `readOption` (Standard `readingOf`) liefert die Umschrift einer Option – Kapitel geben `chapterReading`. Exportiert auch `GAP` (`＿＿`). Nach dem Antippen: richtige Option grün, gewählte falsche rot, der gelöste Satz (Füllung grün) mit `roman` (nach Schalter) und `de`, der `hint`, Anhören des gelösten Satzes nur mit Ton; „Weiter“ ruft `onDone(richtig?)` genau einmal (Ref-Sperre). Ohne Ton voll lösbar. |
| `ne/components/grammar.jsx` | Geteilte Grammatik-Bausteine für Lektion und Bibliothek: `GrammarHead({ topic })` (Zeichen, Titel, Kurzbeschreibung), `GrammarExplain({ topic, sound })` (JEDER body-Abschnitt, wie geschrieben – nie wird Erklärtext ausgeblendet; die Liste „Neue Wörter“ aus `GRAMMAR_NEW_WORDS` mit Devanagari, Umschrift nach Schalter, Bedeutung, Anhören nur mit Ton kommt nur dazu, wenn der body keinen eigenen Abschnitt „Neue Wörter“/„Neues Wort“ hat – Regel `explainParts` in `lib/grammarText.js`), `GrammarExamples({ topic, sound, hint })`. |
| `ne/lib/grammarText.js` | `hasNewWordsSection(body)`, `explainParts(body, newWords)` → `{ sections: body (unverändert), list }` – die Regel oben als reine Funktion. Tests: `grammarText.test.js`. |
| `ne/lib/drillQueue.js` | Übungsfolge der Grammatik-Lektion, rein: `startDrill(n)`, `answerDrill(state, richtig?)`, `currentDrill`, `drillDone`; Zustand `{ list: { i, retry }[], pos, right, total }`. Falsch beim ersten Versuch → einmal hinten angehängt (nach allen ersten Durchgängen), kein dritter Versuch; `right` zählt nur erste Versuche. Tests: `drillQueue.test.js`. |
| `ne/lib/readings.js` | `readingOf(option)` → Umschrift einer Antwort-Option aus dem Kurs (Wörter und ihre Satz-Tokens, `GRAMMAR_NEW_WORDS`, Tokens der Grammatik-Beispiele, dazu `OPTION_READINGS` aus `data/grammar.js`; Stamm + Anhängsel zusammengesetzt, mehrere Wörter Teil für Teil; unbekannt → `''`), Tafel beim ersten Aufruf gebaut. Test: jede Option jeder Übung hat eine Umschrift, die `romanFits` besteht. |
| `ne/lib/grammarSrs.js` | Grammatik im Wiederholungsplan (Gegenstück zu `lib/grammarSrs.js`): `isGrammarKey(key)`, `topicForKey(key)` (→ Thema oder `null`), `GRAMMAR_QUALITY` (`right: 4`, `wrong: 1`), `pickDrill(topic, srsEntry, random, avoid)` – **Regel:** Index = `reps` des srs-Eintrags modulo Anzahl Übungen (aufeinanderfolgende Wiederholungen gehen reihum durchs Thema); nur ohne brauchbares `reps` entscheidet `random`; ist die gewählte Frage `avoid` (eben schon dran), die nächste reihum; Thema ohne Übungen → `null`. Tests: `grammarSrs.test.js`. |
| `ne/lib/functionWords.js` | **Eine Quelle** der Funktionswörter (rein, ohne Dateizugriff – Tests unter `src/ne/` dürfen nicht aus `scripts/` importieren): `FUNCTION_WORDS` (nach Gruppen), `FUNCTION_WORD_LIMIT` (30), `functionWordSet()` (frische NFC-Menge je Aufruf), `ATTACHED_SUFFIXES` (ans Wort geschriebene Nachstellungen: लाई बाट वटा सँग मा को ले), `isKnownWord(word, known)` (bekannt direkt oder als bekannter Stamm + bekanntes Anhängsel). Benutzt von `scripts/audit-ne.mjs`, `lib/readings.js` und `data/grammar.test.js`. Tests: `functionWords.test.js`. |
| `ne/lib/sequence.js` | `playSequence(texts, speakFn, isCancelled)`: Texte nacheinander sprechen, vor jedem `isCancelled()` prüfen, lehnt nie ab. Nötig, weil `stopSpeaking()` das laufende `speak` normal auflösen lässt – eine nackte `.then`-Kette spräche den nächsten Text trotzdem. Tests: `sequence.test.js`. |
| `ne/screens/reise.jsx` | Reise-Tab (default): Karte nach dem Muster von `screens/reise.jsx` – Stationen auf gewundenem Weg, Welt-Überschriften, Kulisse je Welt aus `theme` der Überschrift in `NE_PATH` (Tafel-Bereich am Ende: `berge`), „Weiter: …“-Knopf, Fortschrittsbalken, am Pfadende das Ziel 🏔 vor Himalaya-Kulisse. Stationen mit `nodeMeta` `null` fallen still weg. Beim Öffnen einer Station wird `wasDone` gemerkt (der Abschluss-Bildschirm kippt nicht, wenn `onComplete` schon gebucht hat). `onComplete` bucht nur, `onClose` schließt. Abschluss einer Schrift-Lektion: `scheduleNew(chars.map(nfc))` (idempotent, auch bei Wiederholung), beim ersten Mal `completeLesson(id, n × XP_PER_KANA, { kana: n })` – der Verlaufszähler heißt bewusst `kana`, damit Wochenrückblick & Co. Schriftzeichen mitzählen. Abschluss eines Wortblocks (`WordBlock`): `scheduleNew(words.map(w => wordKey(w.dev)))` (immer), beim ersten Mal `completeWordBlock(id, n × XP_PER_WORD, { words: n })`. Abschluss eines Grammatik-Themas (`GrammarLesson`): `scheduleNew([grammarKey(id)])` (immer), beim ersten Mal `completeGrammar(id, XP_PER_GRAMMAR, { grammar: 1 })`. Abschluss eines Kapitels (`ChapterPlayer`, `onComplete(sterne)`): `scheduleNew(chapterSrsKeys(chapter))` und `bumpChapterStars({ [id]: sterne })` immer (der beste Stand bleibt, eine Wiederholung kann ihn nur heben), beim ersten Mal `completeChapter(id, XP_PER_CHAPTER, { chapters: 1, words: n })`. Szene (`DialogPlay`): beim ersten Mal `completeDialog(id, XP_PER_DIALOG, { scenes: 1 })`; eingeplant wird nichts – Antwortsätze haben keinen Karten-Schlüssel (`learned.js` kennt Zeichen, `w:`-Wörter, `g:`-Themen), ihre Wörter sind über Wortblöcke und Themen schon im Plan. Ziel (`GoalScreen`): beim ersten Mal `completeChapter('goal', 0, {})` – kein XP, kein Zähler. Erledigte Kapitel zeigen ihre Sterne (`progress.chapterStars`, 3er-Skala) unter dem Namen; Antippen spielt sie erneut. Ab dem ersten Kapitel öffnet „📖 Deine Geschichte nachlesen“ das `ChapterDiary`. Unter dem Ziel läuft die Berg-Kulisse noch 60 px weiter (die frühere Tafel „Hier geht es bald weiter“ ist weg – der Pfad endet am Ziel). |
| `ne/lib/deva.js` | Reine Devanagari-Werkzeuge: `nfc` (jeder SRS-Karten-Schlüssel geht hier durch; Wörter tragen davor das Präfix `w:`), `aksharas` (Schreibsilben: Verbund über Halant + Matra + Zusatzzeichen; Leer-/Satzzeichen und Ziffern fallen weg), `romanSyllables` (Vokalkerne; nur `ai`/`au` ohne Längenstrich zählen einfach, `āu`/`jāū` sind zwei; ॐ und ऽ fallen in `aksharas` bewusst weg), `romanFits` (Umschrift plausibel: `aksharas − stumme ≤ Kerne ≤ aksharas`; stumm = Silbe ohne Matra und ohne eigenständigen Vokal). Tests: `deva.test.js`. |
| `ne/data/script.js` | `SCRIPT_DATA`, `SCRIPT_LESSONS` (14 Schrift-Lektionen `s1…s14`), `SCRIPT_NOTES` (Laut-Hinweise). Tests: `script.test.js`. |
| `ne/data/words.js` | `WORD_BLOCKS` (Wortblöcke `nw1…`, Schema unten), `learnedWords(completedWordBlocks)` (NFC-Text – noch ohne `w:` – der Wörter erledigter Blöcke, Blockreihenfolge; `learned.js` macht daraus die Schlüssel). Tests: `words.test.js`. |
| `ne/data/grammar.js` | `GRAMMAR` (zwölf Themen `ng1…ng12`, Schema unten), `GRAMMAR_ORDER` (Freischalt- = Pfad-Reihenfolge), `GRAMMAR_BY_ID`, `grammarKey(id)` (`'g:' + id`), `solved(ex)` (Lückensatz mit eingesetzter Lösung), `GRAMMAR_NEW_WORDS` (je Thema ≤ 3 neue Wörter `{ dev, roman, de }`), `GRAMMAR_FORMS` (je Thema die Formen, die es lehrt), `OPTION_READINGS` (Umschrift der wenigen Antwort-Optionen, die sonst nirgends im Kurs stehen). Tests: `grammar.test.js` (Funktionswörter und Anhängsel aus `lib/functionWords.js`). |
| `ne/components/text.jsx` | Nepali-Text für Wörter und Sätze (Gegenstück zu `TappableSentence`/`WordDetail` in `components/japanese.jsx`): `useShowRoman()` (Schalter aus `ProgressCtx`, Standard an), `NeText({ dev, roman, size, color, align })` (Devanagari, darunter die Umschrift nur mit `showRoman`), `TappableSentence({ dev, roman, tokens, size, sound, hint })` (Schreibgruppen aus `lib/sentence.js`, eine Gruppe bricht nie um; jedes Token mit `de` ist ein Knopf, 44 px hoch; **Tippflächen ≥ 44 × 44 px** ohne Verschieben des Texts: nach dem Rendern werden die Knöpfe gemessen (`useLayoutEffect`, `ResizeObserver`) und je Zeile mit `hitSegments` lückenlose, nicht überlappende Abschnitte ≥ 44 px verteilt – je Knopf eine unsichtbare, absolut gelegte Fläche (`data-hit`, z-index 1), an der Naht angeklebter Stücke geteilt. Gemessen wird nach dem Rendern, nach `document.fonts.ready` (Webfont kommt spät) und bei jeder Größenänderung der Zeile ODER eines Knopfs (`ResizeObserver` auf beide). Antippen öffnet einen Nachschlage-Kasten (`role="status"`, `aria-live="polite"`), der ÜBER dem Folgenden liegt (kein Springen) – unter dem Satz oder, wenn bis zum Rand des nächsten scrollenden/abschneidenden Vorfahren (Bibliotheks-Blatt, Lektionsinhalt) bzw. des Fensters kein Platz ist, darüber; passt er nirgends, wird er ins Bild gescrollt – und `t`, `r` – **immer**, der Schalter gilt nur für die stehende Zeile – und das `de` DES TOKENS zeigt, nie ein Nachschlagen in den Wortblöcken (`छ` ist im Satz meist „ist“); schließt bei Tipp außerhalb des Satzes (`pointerdown` im Capture, der Tipp wirkt trotzdem auf sein Ziel), bei Escape und beim Antippen eines anderen Stücks. `hint` zeigt „💡 Tippe …“ – nur `WordStep` beim ersten Wort setzt es. Satz- und Token-Anhören nur mit Ton). |
| `ne/lib/sentence.js` | `sentenceGroups(dev, tokens)` → Gruppen (Arrays der Original-Tokens), zwischen Gruppen ein Leerzeichen: die Tokens tragen keine Leerzeichen, also wird aus dem Satz `dev` zurückgewonnen, wo Nepali zusammenschreibt (तपाईं+लाई, छ+?). Verglichen wird in NFC. Passt der Satz nicht, wird jedes Wort-Token eine Gruppe, Satzzeichen bleiben am Token davor (kein Absturz). `hitSegments(spans, min = 44, lo, hi)`: Tippflächen einer Zeile – ausgehend von den natürlichen Grenzen (Lückenmitte bzw. Naht) per isotoner Regression (Pool Adjacent Violators) so wenig wie möglich verschoben, bis jede ≥ `min` ist; lückenlos, nie überlappend, in `[lo, hi]` zurückgeschoben, soweit Platz ist. Tests: `sentence.test.js` (inkl. aller echten Beispielsätze). |
| `ne/lib/wordQuiz.js` | `buildWordQuiz(block, { earlier, rand, sound, optionCount = 4 })` → je Wort (gemischt) `{ kind, word, options, correct }`; `kind` reihum `meaning` (Nepali → Bedeutung), `word` (Bedeutung → Nepali), mit Ton zusätzlich `listen` (nie die erste Frage, nie nur Hörfragen). Optionen sind ganze Wörter `{ dev, roman, de }` (jede trägt Devanagari); nie zwei mit gleichem `dev` oder gleicher Bedeutung (ein bedeutungsgleiches Wort ist also nie Ablenker); Ablenker zuerst aus dem Block, aufgefüllt aus `earlier` (in `WordBlock` = `wordsBefore(NE_PATH, WORD_BLOCKS, id)`, also Pfad-Reihenfolge). `QUIZ_KINDS`. Tests: `wordQuiz.test.js`. |
| `ne/lib/speechPick.js` | Reine Auswahl der Sprachausgabe (kein `window`/`fetch`): `pickSource({ text, manifest, hasDeviceVoice })` → `mp3` \| `device` \| `none` (Text vorher NFC), `deviceMode(voices)` (`voice` \| `lang-only` bei leerer Liste \| `none`), `pickVoice(voices)` (`ne-NP` vor anderem `ne*`, lokal vor Netz, nie Hindi/andere Sprache), `isNepaliLang`, `watchdogMs`. Tests: `speechPick.test.js`. |
| `ne/lib/speechCore.js` | `createSpeech(deps)`: die Zustandsmaschine der Sprachausgabe, alle Browser-Objekte (Manifest-Abruf, Stimmenliste, Audio, Utterance, `speechSynthesis`) kommen als Parameter – daher in Node mit Attrappen testbar (`speech.test.js`: MP3, Ersatz bei Audio-Fehler, Autoplay blockiert, Gerätestimme/`lang-only`/keine, Watchdog, Überlappung, Abbruch, Manifest-Fehler). Auf Stimmen wird höchstens einmal pro Seite gewartet (nur bei leerer Liste). `speak`/`soundAvailable` lehnen nie ab. |
| `ne/lib/speech.js` | Verdrahtet den Kern mit den echten Browser-Objekten (Manifest `audio-ne/manifest.json` mit 5-s-Timeout, `speechSynthesis`, `Audio`); Importe ohne Nebenwirkung. Drei Stufen: **Studio-MP3** → **Nepali-Gerätestimme** (`ne-NP`, Rate 0,85; Liste leer → trotzdem nur mit `lang='ne-NP'`, Android-Chrome, `deviceMode`; Liste ohne Nepali-Stimme → nie eine fremde) → **still**. Watchdog `max(4 s, 400 ms × Zeichen)`. Export: `speak`, `stopSpeaking`, `onSpeechState`, `canSpeak`, `soundAvailable()` (konservativ: Manifest mit Einträgen oder echte Nepali-Stimme, leere Liste = false; Hör-Aufgaben zeigen ohne Ton das Geschriebene). |
| `ne/importRules.js` | Regeln der Importregel unten als reine Funktion: `violations(files: { path, source }[])` → `{ path, specifier, reason }[]`, dazu `importsOf(source)` (kleiner Tokenizer: Kommentare fallen weg, Importtext in Zeichenketten zählt nicht) und `resolve`. Relative Pfade werden aufgelöst (auch das Verzeichnis `ne` selbst); aus `lib/claude.js` nur die erlaubten Namen; Pakete in `ne/` nur `react`, in Tests zusätzlich `vitest` und `node:*`; `import(…)` ohne festen String und `import.meta.glob` sind überall verboten. Bekannte Grenze: JSX-Text mit Apostroph liest sich bis Zeilenende wie ein String. |
| `ne/imports.test.js` | Prüft `violations` an kleinen Dateien im Speicher (jeder Umgehungsweg muss auffallen, erlaubte Fälle nicht) und wendet sie dann auf alle Dateien unter `src/` an. |

**Nepali-Audio (Azure Speech) – Stand: noch nicht erzeugt, wartet auf einen Azure-Key.**
Die Pipeline ist fertig und getestet, aber nie gelaufen; `public/audio-ne/` gibt es noch nicht.
Der Kurs muss ohne Ton voll benutzbar sein.

| Datei | Rolle |
|---|---|
| `scripts/lib/collect-ne.mjs` | `collectNeTexts(sources)` → `[Text, Rate][]`; reine Funktion auf Daten (`{ script, words, grammar, chapters, dialogs }`, fehlende Quellen erlaubt). Texte NFC, nur mit Devanagari (U+0900–U+097F), kein Text doppelt; Wort-Tempo `0.8` gewinnt über Satz-Tempo `1`. Bisher behandelt: `script` (gesprochen wird `say`), `words` (jedes Wort und jedes antippbare Token mit Wort-Tempo, jeder Beispielsatz mit Satz-Tempo; Satzzeichen-Tokens nie), `grammar` (`GRAMMAR`: jeder Beispielsatz und jeder GELÖSTE Lückensatz `solved(ex)` mit Satz-Tempo – die Lücke wird nie gesprochen –, jedes antippbare Token und jede Antwort-Option mit Wort-Tempo), `grammarNewWords` (`GRAMMAR_NEW_WORDS`, Wort-Tempo) und `chapters` (`CHAPTERS`, genau was der Kapitel-Spieler anhören lässt: intro-Wort und antippbare Erzähl-Tokens mit Wort-Tempo; Erzähl-Zeile, Hör-Satz, Gesprächs-Zeile und richtige Antwort, gelöste Lücke, Stimmt-das-Satz und fertiger Satzbau-Satz mit Satz-Tempo; Ablenker, Lücken-Optionen und Satzbau-Stücke nie) und `dialogs` (`DIALOGS`, was der Szenen-Spieler anhören lässt: NPC-Zeile und Antwortsatz mit Satz-Tempo, ihre antippbaren Tokens und die `newPhrases` mit Wort-Tempo; falsche Optionen nie). Tests: `collect-ne.test.mjs` (inkl. „Satz und Einzelwort zugleich → Wort-Tempo“). |
| `scripts/audit-ne.mjs` | Wort-Audit (`npm run audit:ne`, Gegenstück zu `audit-examples.mjs`): geht `NE_PATH` der Reihe nach durch und meldet jedes Wort, das dort noch nicht eingeführt ist, als `Station · Wort/Satz · Token`; Exit 1 bei Funden, sonst 0. **Regeln:** „Eingeführt“ = Wort-Eintrag dieses oder eines früheren Blocks in Pfad-Reihenfolge (ein Eintrag mit Leerzeichen führt jeden Teil ein; das Block-Ende zählt), `GRAMMAR_NEW_WORDS` und `GRAMMAR_FORMS` eines Themas ab dessen Station (auch für das Thema selbst), oder Funktionswort aus `src/ne/lib/functionWords.js` (EINE Quelle; hier nur weitergereicht – Postpositionen, Kopula, Pronomen samt Formen wie मैले, Fragewörter, र, einige Verbformen; kurz halten, Warnung über `FUNCTION_WORD_LIMIT` = 30; `-- --list-function-words` zeigt sie). Geprüft werden an Wort-Stationen die antippbaren Tokens der Beispielsätze, an Grammatik-Stationen die antippbaren Tokens der Beispiele und jedes Wort der gelösten Lückensätze (ohne Tokens; ein angehängtes Wort wie झोलामा zählt, wenn Stamm und Anhängsel eingeführt sind – `isKnownWord`). An Kapitel-Stationen Schritt für Schritt: ein intro-Wort gilt ab seinem Schritt (und danach im ganzen Pfad); geprüft werden die antippbaren Tokens der Erzähl-Zeilen und jedes Wort jedes anderen Nepali-Texts samt Ablenkern (Gesprächs-Optionen, jede Lücken-Option eingesetzt, jedes Satzbau-Stück). Eigennamen der Geschichte (`PROPER_NAMES`: आशा, माछापुच्छ्रे, aus `src/ne/lib/known.js`, hier weitergereicht) gelten als bekannt. Was eine Station lehrt, liefert `taughtWords` aus `src/ne/lib/known.js` – dieselbe Regel wie der Lernstand (`knownWords`, Freischaltung der Szenen im Üben). An Szenen-Stationen gelten erst die `newPhrases` der Szene (jeder Teil) als eingeführt; geprüft werden die antippbaren Tokens der NPC-Zeilen und Antwortsätze und jedes Wort jeder NPC-Zeile und jeder Option, auch der falschen. Stationen ohne Daten und das Ziel werden übersprungen. Kern `auditPath(path, blocks, known, grammar = { topics, newWords, forms }, chapters = [], dialogs = [])` rein; Tests: `scripts/audit-ne.test.mjs`. |
| `scripts/generate-audio-ne.mjs` | Gegenstück zu `generate-audio.mjs`; Stimme `ne-NP-HemkalaNeural`, Dateiname = SHA1(`Stimme\|Tempo\|Text`)[0..16] + `.mp3`, Ausgabe `public/audio-ne/`, Manifest `public/audio-ne/manifest.json` = `{ [Text]: Dateiname }`. Importiert die Datenmodule und reicht sie an `collectNeTexts`. |

Aufruf: `npm run audio:ne -- --dry-run` (zählen) · `--limit N` (Probelauf) · ohne Schalter
(alles Fehlende generieren; braucht `AZURE_SPEECH_KEY` und `AZURE_SPEECH_REGION` aus der
Umgebung oder `.env.local`, sonst Abbruch mit Exit 1 und Nennung der fehlenden Zeilen).
`--check` (Pre-Commit-Hook, läuft nach dem japanischen Check): **ohne Manifest** nur Hinweis
„Nepali-Audio noch nicht erzeugt (N Texte warten)“, Exit 0; **mit Manifest** streng – jeder
Text braucht einen Eintrag auf den aktuellen Hash und die Datei, sonst Exit 1 und der Hook
stößt `npm run audio:ne` an. Service Worker: eigene Routen für `/audio-ne/manifest.json`
(NetworkFirst, `yatra-audio-manifest`) und `/audio-ne/*.mp3` (CacheFirst, `yatra-audio`);
das Manifest ist aus dem Precache ausgenommen (siehe §7, self-contained `urlPattern`).

Schemata (`ne/data/script.js`):
```js
SCRIPT_DATA[char] = { roman, kind, tip, say, shown }
// kind: 'vowel' | 'consonant' | 'matra' | 'conjunct' | 'sign' | 'digit'
// roman: Kurs-Umschrift, spiegelt die Schreibung (ī/ū, sh); Konsonanten mit a ('ka'),
//        Matras/Zeichen mit ihrem Beitrag ('ā', 'ṃ'). NICHT eindeutig (श/ष 'sha', ं/ँ 'ṃ'):
//        ein Quiz darf nie zwei Optionen mit gleichem roman anbieten.
// tip:   eine Zeile Deutsch, Form ↔ Laut (was man hört, auch wo es von roman abweicht)
// shown: was die Karte zeigt – kombinierende Zeichen (Matras, ं ँ ः ्) an क ('का'), sonst das Zeichen
// say:   Text für die Sprachausgabe (derzeit = shown)
// Schlüssel sind NFC. 79 Einträge: 11 Vokale, 33 Konsonanten, 10 Matras, 10 Verbindungen
// (Halbformen, Reph र्म, Rakar प्र, रु/रू …), 5 Zusatzzeichen (inkl. Danda ।), 10 Ziffern.
SCRIPT_LESSONS[] = { id: 's1', title, sub, chars: [char, …] }
// s1–s2 Vokale · s3–s9 Konsonanten nach Lautgruppen · s10–s11 Matras (s10 mit रु रू) ·
// s12 Zusatzzeichen + Halant + erste Halbformen · s13 Verbindungen · s14 Ziffern ०–९;
// jedes Zeichen in genau einer Lektion, höchstens 7 (Ziffern 10); Halant vor allen Verbindungen
SCRIPT_NOTES[] = { id, title, text, pairs: [[char, char], …] }   // behaucht/unbehaucht, dental/retroflex
```

Schema `ne/data/words.js` (aus dem Kopfkommentar der Datei):
```js
//   Block  { id: 'nw1'…, theme: Emoji, title: Deutsch, words: Wort[] }
//   Wort   { dev, roman, de, ex: { dev, roman, de, tokens: { t, r, de }[] } }
//   dev   – Devanagari, NFC; zugleich SRS-Kartenschlüssel, daher über alle Blöcke eindeutig
//           (in learned.js mit Präfix: 'w:' + dev – Zeichen behalten den nackten Text)
//   roman – Umschrift nach dem Kurs-Schema (s. script.js): folgt der Schreibung, ā ī ū,
//           ṭ ḍ ṇ, ṃ für ं/ँ, c/ch, sh; व wie gesprochen; stummes End-a fällt weg, ein
//           gesprochenes bleibt (होइन „hoina“, छैन „chaina“, चाहिन्छ „cāhincha“)
//   tokens – der Satz in antippbaren Stücken: t = Stück genau wie im Satz (alle t zusammen
//           = Satz ohne Leerzeichen), r = dessen Umschrift, de = kurze Bedeutung. Ohne de
//           (Satzzeichen) nicht antippbar. Nachgestellte Wörter, die im Nepali mit dem Nomen
//           zusammengeschrieben werden (-मा, -को, -लाई, -बाट), sind eigene Tokens – so kann
//           man „in“/„von“ einzeln antippen.
// Ein Wort-Eintrag darf ein Leerzeichen enthalten (दाल भात); im Satz stehen seine Teile als
// eigene Tokens. Ein Token zeigt beim Antippen SEIN de – छ ist Wort („sechs“) und Kopula („ist“).
```

Schema `ne/data/grammar.js` (aus dem Kopfkommentar der Datei):
```js
//   Thema    { id: 'ng1'…, glyph, title, summary, body: { h?, text }[], examples: Beispiel[], exercises: Übung[] }
//   Beispiel { dev, roman, de, tokens: { t, r, de }[] }   // Token-Regeln wie in words.js
//   Übung    { q, a, options, hint, de, roman }
//            q – Nepali-Satz mit genau einer Lücke ＿＿ (steht sie am Wort, wird angehängt: म＿＿ → मलाई)
//            a – richtige Füllung; options ≥ 3, nur EINE ergibt einen richtigen Satz
//            hint – kurze deutsche Begründung; de/roman – Übersetzung/Umschrift des GELÖSTEN Satzes
// GRAMMAR_NEW_WORDS[id] = { dev, roman, de }[]  // ≤ 3, im body vorgestellt; ab diesem Thema eingeführt
// GRAMMAR_FORMS[id]     = string[]              // Formen, die das Thema lehrt; ab hier eingeführt
// Karten-Schlüssel je Thema: grammarKey(id) = 'g:' + id; geübt als EIN Lückensatz (lib/grammarSrs.js).
```

Schema `ne/data/chapters.js` (aus dem Kopfkommentar der Datei):
```js
//   Kapitel { id: 'nc1'…, title, place, summary (Deutsch), steps: Schritt[] }
//   story   { kind, de, dev?, roman?, tokens? }   // Nepali-Zeile nur komplett; Tokens wie words.js
//   intro   { kind, dev, roman, de, note? }       // neues Wort → CHAPTER_WORD, SRS (w: + dev)
//   audio   { kind, say, sayRoman, options, answer, de }   // options/answer Deutsch; ohne Ton Leseaufgabe
//   dialog  { kind, line, lineRoman, lineDe, options, answer, answerRoman, answerDe, optionsMeta }
//           // optionsMeta[option] = { roman, de } für jede Nepali-Option
//   gap     { kind, before, after, options, answer, de, roman }   // Satz = before + answer + after
//   tf      { kind, dev, roman, de, claimDe, answer }             // stimmt die deutsche Aussage?
//   build   { kind, tiles, answer, alsoAccept?, dev, de, roman }
//           // answer = Stücke in Reihenfolge (mit Leerzeichen = dev ohne Satzzeichen);
//           // tiles = answer + 1–2 Ablenker; alsoAccept = weitere richtige Reihenfolgen
//           // DERSELBEN Stücke (string[][]) – isBuildCorrect nimmt jede an
// Aufgaben = audio, dialog, gap, tf, build (lib/chapters.js isTask); Sterne je Durchgang
// über chapterStars, gespeichert der beste Stand in progress.chapterStars (1–3).
```

Schema `ne/data/dialogs.js` (aus dem Kopfkommentar der Datei):
```js
//   Szene { id: 'nd1'…, title, emoji, place, sceneDe, role, turns: Zug[], newPhrases?: { dev, roman, de }[] }
//         // title/place/sceneDe/role Deutsch; sceneDe = zwei Sätze; newPhrases ≤ 3 (vom Kurs bis dahin nicht gelehrt)
//   Zug   { npc, npcRoman, de, npcTokens, options, answer, answerRoman, answerDe, answerTokens, optionsMeta }
//         // npc === '' → du fängst an, de ist dann die Regieanweisung
//         // options: drei Nepali-Antworten, genau EINE (answer) passt höflich; optionsMeta[option] = { roman, de }
//         // npcTokens/answerTokens: antippbare Stücke wie words.js ({ t, r, de }, Satzzeichen nur { t })
// Fortschritt: completedDialogs (XP_PER_DIALOG beim ersten Mal); keine SRS-Karten.
```

Schema `ne/data/path.js`:
```js
NE_PATH = ({ world, sub, theme } | { type, id })[]
// world/sub: Welt-Überschrift (world Deutsch; Devanagari nur, wo die App den Namen schon
//            führt: काठमाडौं), theme: Kulisse 'tal' | 'huegel' | 'see' | 'berge'
// type: 'script' (s1…, abgehakt über completedLessons) · 'word' (nw1…, completedWordBlocks) ·
//       'grammar' (ng1…, completedGrammar) · 'chapter' (nc1…, completedChapters) ·
//       'dialog' (nd1…, completedDialogs) · 'goal' (genau eine, die letzte, id GOAL_ID; bucht sich einmal
//       als 'goal' in completedChapters – kein Kapitel, Zähler gehen über CHAPTERS)
// Neue Typen: in lib/path.js DONE_FIELD und nodeMeta ergänzen – bis dahin liefert nodeMeta null
// und die Karte lässt die Station still aus (kein Absturz, nextOpenIndex springt darüber,
// sie blockiert die Stationen dahinter nicht).
```
**Verbindliche Reihenfolge** (Controller-Entscheidung; jede Station darf nur benutzen, was vor
ihr liegt – plus Funktionswörter; `npm run audit:ne` prüft es):

| Welt (Kulisse) | Stationen |
|---|---|
| 1 काठमाडौं · Ankommen (`tal`) | s1–s5 |
| 2 Die Konsonanten (`tal`) | s6–s9 |
| 3 Zeichen verbinden (`tal`) | s10–s14 |
| 4 Erste Worte · Kathmandu, Ankunft (`tal`) | nw1 Begrüßen · ng1 Satzbau · ng2 हो · nw2 Zahlen 1–10 · ng3 छ · nc1 Ankunft am Flughafen |
| 5 Geld und Fragen · Thamel (`tal`) | nw3 Geld und Preise · ng4 Verneinung · ng5 Fragen · nc2 Taxi nach Thamel · nd1 Szene Taxi |
| 6 Essen · Kathmandu (`tal`) | nw4 Essen und Trinken · ng8 ‑लाई/चाहिन्छ · ng9 मन पर्छ · ng10 वटा/जना · nc3 Erstes Dal Bhat · nd3 Essen bestellen · nd4 Einkaufen und Handeln |
| 7 Unterwegs · Kathmandu-Tal (`huegel`) | nw5 Unterwegs · ng6 ‑मा/‑बाट · ng7 ‑को · ng11 Höfliche Bitte · nc4 Zur Stupa von Boudhanath · nd5 Nach dem Weg fragen |
| 8 Nach Pokhara · Hügelland und See (`see`) | nw6 Unterkunft und Zeit · ng12 Vergangenheit · nc5 Busfahrt nach Pokhara · nc6 Am Phewa-See · nd2 Unterkunft |
| 9 In die Berge · Himalaya (`berge`) | nw7 Berge und Wetter · nc7 Aufbruch zum Trek · nc8 Im Teehaus · nd6 Im Teehaus · nc9 Schlechtes Wetter, Hilfe holen · nc10 Sonnenaufgang am Aussichtspunkt · goal |

`GRAMMAR_ORDER` = ng1, ng2, ng3, ng4, ng5, ng8, ng9, ng10, ng6, ng7, ng11, ng12 (= Reihenfolge der
Grammatik-Stationen; `path.test.js` prüft es).
**Freischalt-Regel (wie die japanische Karte):** erledigt bleibt immer `done` (antippbar zum
Wiederholen, auch hinter der offenen Station); die erste nicht erledigte Station mit Daten ist
`current` (START); alle übrigen sind `locked`. Eine Station ist also offen, sobald alle Stationen
davor erledigt sind.
**Wenn ein übersprungener Stationstyp bekannt wird** (eine spätere Version bringt z. B. die
Kapitel-Daten): Ab dann zählen diese Stationen. Die erste noch nicht erledigte neue Station
wird `current`, auch wenn der Lernende schon weiter hinten war; nicht erledigte Stationen
dahinter sind `locked`, bis sie erledigt ist. Erledigte Stationen bleiben `done` und wiederholbar.
Ein einmaliger Rückschritt auf der Karte, nie eine Sackgasse – es gibt immer genau eine offene
Station, solange etwas fehlt (Kommentar in `ne/lib/path.js`). So kamen die Szenen dazu: wer schon hinter einer Szene stand, findet die erste nicht gespielte Szene als offene Station.
Noch ungeprüfte Nepali-Aussagen (Aussprache, Formbeschreibungen) stehen in
`docs/nepali-offene-pruefpunkte.md` – für die spätere Durchsicht durch eine Person, die Nepali kann.

**Karten-Schlüssel (SRS) im Nepali-Zweig:** Zeichen: der Text; Wörter: `w:` + Text;
Grammatik: `g:` + id – alles nach `nfc`. Einzige Stelle, die Wort-Schlüssel bildet bzw. liest:
`wordKey`/`itemInfo` in `ne/lib/learned.js`; Grammatik-Schlüssel bildet `grammarKey`
(`ne/data/grammar.js`), erkennt `isGrammarKey`/`topicForKey` (`ne/lib/grammarSrs.js`).

**Importregel:** `src/ne/**` darf nur den sprachneutralen Kern importieren: `theme.js`,
`useProgress.js`, `state/ProgressContext.js`, `AuthGate.jsx`, `LangGate.jsx`,
`components/ui.jsx`, `components/ueben.jsx`, `screens/adminUsers.jsx`, `lib/xp.js`,
`lib/progress.js`, `lib/apiKey.js`, `lib/lang.js` und aus `lib/claude.js` nur `chatTurn`,
`parseJson`, `hasApiKey`, `pingApiKey`. Japanische Dateien importieren nie aus `src/ne/`; nur
`LangGate.jsx` lädt `ne/NepaliApp.jsx` – lazy.

### `state/`
| Datei | Exporte | Zweck |
|---|---|---|
| `ProgressContext.js` | `ProgressCtx` | React-Context, über den **alle** Screens Fortschritt + Schreib-Funktionen lesen (`useContext(ProgressCtx)`). Befüllt in `TabiApp` und `ne/NepaliApp`. |
| `NavContext.js` | `NavCtx`, `navTarget` | Navigation für Abschluss-Bildschirme (`<NextStep>`): `go(aktion)` aus `TabiApp`; ohne Provider `go: null` (Tests, Nepali) → die Abschlüsse zeigen nur ihren Fertig-Knopf. `navTarget(aktion)` → `'ueben'` \| `'reise'` \| `null`. Nur Japanisch. |

### `hooks/`
| Datei | Exporte | Zweck |
|---|---|---|
| `useReview.js` | `useReview`, `createReviewGate`, `passReviewGate` | **„Nur fällige Karten bewegen den Plan“ an EINER Stelle** – die einzige Schreibstelle von `reviewCard` für alle Karteikarten-Übungen (`SRSQuiz`, `MixQuiz`/`MixStep`, `CardPractice`, Grammatik-Karten über `GrammarSrsCard`). `useReview(dueKeys)` (Array oder Funktion, einmal beim Start ausgewertet = Schnappschuss) → `{ rate(key, quality, { wasDue }?), moved }`; `reviewCard` nur, wenn die Karte beim Start fällig war (bzw. `wasDue`), und höchstens EINMAL je Übung (erste Bewertung). `SRSQuiz` reicht die Entscheidung seiner Sitzung (`lib/reviewSession.js: rateCard` → `review`) als `wasDue` herein – die Sitzungsregeln bleiben dort. XP vergeben die Übungen selbst. Tests: `useReview.test.jsx` (fällig/nicht fällig/zweite Bewertung, zusammen mit `reviewSession`) |

### `data/` — reine Inhaltsdaten (kein React, keine Logik)
> Hier wird **Inhalt** ergänzt (neues Kapitel, Wort, Grammatik …). Schemata s. §4.

| Datei | Exporte |
|---|---|
| `kana.js` | `KANA_DATA`, `HIRA_ROWS`, `KATA_ROWS`, `LESSONS` (die 20 Gojūon-Lektionen – nur sie liefern Einzel-Kana-Karten; je Lektion `words`: 4–6 Wörter `{ kana, de, emoji, near? }` aus schon bekannten Zeichen, k1 bewusst ohne – Zeichen-Quiz), `HX1` (Sonder-Lektion „Kleine Zeichen & Striche“: `kana: []`, keine Strichdaten, `cards` = Erklärkarten ゛ ゜ Yōon っ ー mit `examples`, dazu `words`), `EXTRA_LESSONS`, `KANA_LESSONS`, `KANA_LESSON_BY_ID` (Stations-Lookup inkl. hx1) |
| `phrases.js` | `PHRASES` (Reise-Floskeln-Liste). **Bleibt vorerst bestehen** (Audio-Skript und Nachschlagen in Mein Japanisch lesen sie); das Aufgehen in `sentences.js` (KONZEPT-UMBAU C) ist bewusst auf später verschoben – bis dahin verweisen Phrasen-Satzkarten per `source` hierher |
| `sentences.js` | `SENTENCES`, `SENTENCE_BY_ID` – Kernsätze der Satzkarten `s:<id>` (Stufe 7; seit Stufe 12 sind es 176 Sätze): handvergebene, **stabile** ID (nie umbenennen/löschen – Schnappschuss im Test), `jp` genau wie in der Quelle, `kana`, `de` aus der Quelle, `say` (nur Kapitel-Satzbau: der vertonte Kachel-Text), `tiles` (optional), `source` (`dialog`/turn, `chapter`/step, `phrase`/jp, `everyday` = eigener Alltagssatz ohne andere Quelle, wird direkt aus dieser Datei vertont), `furi` (optional, Schreibung mit Kanji und Lesung, nur Anzeige), `must` (Wort, das beim Sprechen vorkommen muss, z. B. die Zahl), `hearOnly` (Satz des Gegenübers: immer nur hören), `group` (`'preis'`: Sätze derselben Gruppe sind die ersten Ablenker beim Hören), `station` (Abschluss schaltet frei; `null` = nur Satzbuch). Jeder gesprochene Satz muss vertont sein (Test gegen Quelle und `public/audio/manifest.json`) |
| `words.js` | `WORD_BLOCKS`, `ALL_WORDS`, `WORD_BY_KANJI`, `learnedWordKanji()` |
| `kanjiOrigin.js` | `KANJI_ORIGIN` (Herkunft je Kanji) |
| `grammar.js` | `GRAMMAR`, `GRAMMAR_ORDER`/`GRAMMAR_SEQ` (seit Stufe 10 aus `PATH` abgeleitet: Reihenfolge der Grammatik-Stationen), `GRAMMAR_GLYPH` |
| `dialogs.js` | `DIALOGS`, `DIALOG_LEX`, `LEX_MAXLEN` (Rollenspiel + antippbares Lexikon), `DIALOG_FURI` (Lexikon-Wort → Schreibung mit Lesung, `えき` → `駅(えき)`). Die Szenen-Texte bleiben in Kana: Audio-Hash, Lexikon und Spracherkennung hängen daran; Kanji kommen erst bei der Anzeige dazu (`lib/dialog.js: lineFuri`) und stehen dann in JEDER Option, verraten also nichts. Tests: `dialogs.test.js` |
| `talks.js` | `TALKS`, `TALK_BY_ID`, `TALK_BY_SCENE` (freie KI-Gespräche, je eines pro Szene) |
| `chapters.js` | `STORY_TOKENS`, `CHAPTERS`, `CHAPTER_BY_ID`, `CHAPTER_WORD` |
| `stages.js` | `STAGES`, `STAGE_BY_ID`: Stammdaten der zehn Etappen `e1`–`e10` (Stufe 10) – `{ id, place, title, emoji, theme, canDo, canDoJp, canDoSentence, x, y }`. `canDoJp` ist immer das `jp` eines Kernsatzes (`canDoSentence` = ID in `sentences.js`), also schon vertont; `x`/`y` = Prozent auf der Übersichtskarte (stilisiert; Abstände geprüft in `lib/overview.test.js`). Tests: `stages.test.js` (Felder, Emoji, Satz liegt in der Etappe, Überschriften in `PATH` passen) |
| `path.js` | `PATH` (Reihenfolge der Reise-Stationen in zehn Etappen, siehe „Etappen der Reise“; Stationen aus `NO_ANCHOR` tragen `anchor: false`; seit Stufe 6 nach jeder Szene mit freiem Gespräch ein optionaler Talk-Knoten `{ type: 'talk', id: 't-<Szene>', optional: true }`; seit Stufe 11 am Ende jeder Etappe ihr Check `{ type: 'check', id: 'check-<Etappe>', optional: true }`) |

### `lib/` — reine Logik
| Datei | Exporte (Auswahl) | Abhängig von |
|---|---|---|
| `access.js` | `normalizeEmail`, `isValidEmail`, `isAdminEmail`, `accessState` (Admin/freigegeben/gesperrt/offline), `effectiveAccess`, `mayRecheck` (Pause zwischen automatischen Neuprüfungen) | – |
| `lang.js` | `LANGS`, `NE_PUBLIC`, `selectableLangs`, `progressPath`, `profilePath`, `initialLang`, `resolveLang` (Entscheidungstabelle von `useProfile`: Wahl > gelesener Stand > Geräte-Hinweis > laden) | – |
| `xp.js` | `XP_PER_KANA/CARD/WORD/GRAMMAR/CHAPTER/DIALOG` | – |
| `kanaStats.js` | `totalKanaCount`, `completedKanaList`, `completedKanaCount` (nur `LESSONS` – hx1 bringt keine Kana) | data/kana |
| `kanaQuiz.js` | **Kana über Wörter:** `wordChars(word)` (Grundzeichen nach NFD, ohne ゛゜/kleine Zeichen/ー; `needsHx`), `kanaLessonOrder(path)`, `knownAt(lessonId)` (bekannte Grundzeichen derselben Schrift bis hier, `hx` ab hx1), `readableAt(word, lessonId)`, `wordPool(lessonId)` (Wörter dieser und früherer Lektionen derselben Schrift), `lessonWordQuiz(lesson, rng)` → `[{ kind: 'hear' \| 'read', word, options }]` (jedes Wort einmal, abwechselnd, 3–4 Optionen ohne Doppelte), `WORD_QUIZ_OPTIONS`. Tests: `kanaQuiz.test.js` (auch der Datentest der Wortlisten) | data/kana, data/path |
| `weakKana.js` | `weakKanaInfo(progress)` → `{ learned, weak, share, isWeak }`: „wackelig“ = gelerntes, nicht stillgelegtes Kana ohne Plan-Eintrag oder Kenntnisstufe < 2; `isWeak` ab `WEAK_KANA_SHARE` (30 %) und mindestens `WEAK_KANA_MIN` (4) gelernten Kana – klappt im Üben-Tab die Werkzeuge auf. Tests: `weakKana.test.js` | **lib/kanaStats**, **lib/srs** |
| `situations.js` | `situationWorlds(progress, path)` → Welten mit ihren Szenen `{ id, node, state, playable, done, talk, talkOpen, talkDone }`; spielbar nach `stationStates`/`PLAYABLE_STATES` wie auf der Reise (nicht mehr nach `dialogGate` und DIALOGS-Reihenfolge). Tests: `situations.test.js` | data/path, data/dialogs, **lib/path**, **lib/talk** |
| `canDo.js` | `canDoList(progress, { path, today, settings })` (Kann-Liste: Etappen mit Erledigtem, `gestempelt`/`bereit` (Stempel wartet)/`unterwegs` nach `stageStamps`, `refresh` aus `freshEtappeStatus`, dazu `canDo`/`canDoJp`/`canDoSay` aus `data/stages.js`), `worldOfStation`, `worldOfKana` (Welt-Name für „kommt auf der Reise“). Tests: `canDo.test.js` | data/path, data/stages, data/kana, useProgress, **lib/path**, **lib/comeback**, **lib/stageCheck**, **lib/sentences** |
| `checkScore.js` | Wertung des Etappen-Checks, ohne Importe (auch `useProgress.js` nutzt sie): `stageCheckPassed(correct, total)` (ab 70 %, ganzzahlig gerechnet), `checkNeeded`, `checkPercent`, `checkPatch(prev, ergebnis, heute)` → `{ entry: { best, at, passed }, firstPass }` (`entry` = nur die Änderung bzw. `null`; best steigt nur, `passed` wird nur als `true` geschrieben – ein Gerät mit altem Stand löscht keinen Stempel; `at` = Tag des letzten bestandenen Durchgangs). Tests: `stageCheck.test.js` | – |
| `stageCheck.js` | **Etappen-Check und Stempel (Stufe 11):** `stageCheckDeck(stageId, { rng, speechSupported, progress })` (8–10 Aufgaben: Satzkarten der Etappe reihum Hören/Bauen/Sprechen, der Kann-Satz immer dabei; höchstens `CHECK_HEAR` = 3 reine Hörsätze; nie geübte `everyday`-Sätze nur, wenn sonst nichts da ist; zu wenige Sätze → Wort-Hörfragen; mit `progress` erledigte Stationen zuerst), `stageStamps`/`stageStamp(stageId, progress, settings)` → `none`/`ready`/`stamped`/`faded`, `isStamped`, `completeStages(progress)` (für `settings.stampedAtLaunch`), `stampOffer` (der EINE Stempel, den der Heute-Kopf anbietet: die Etappe direkt vor der nächsten Station; Vorab-Stationen aus der alten Ordnung zählen nicht als „weitergespielt“), `isEarlyStamp`/`EARLY_STAMP_NOTE` (Stempel von vor den Checks), `stageDistractors` (Ablenker aus der Etappe für kurze Sätze), `checkNodeOf`. Tests: `stageCheck.test.js`, `migration.test.js` | data/*, useProgress, **lib/path**, **lib/comeback**, **lib/sentences**, **lib/kanaQuiz**, **lib/checkScore** |
| `overview.js` | Daten der Etappen-Übersicht: `overviewStages(progress, settings, { path, starsOf })` → `{ stages, current }`, `detourStages` (Rückweg im Wiedereinstieg), `VIEW`, `stagePoint`, `legPath`. Tests: `overview.test.js` | data/path, data/stages, **lib/path**, **lib/sentences**, **lib/stageCheck** |
| `reorder.js` | `showReorderNote(progress, settings, cb, path)` – einmaliger Hinweis „Deine Reise wurde neu geordnet“ (Stufe 10): nur mit mindestens einer erledigten Station, vor `REORDER_SINCE` begonnen (frühester Tag in `xpByDate`), `settings.seenReorder` < `REORDER_VERSION`, nie neben dem Wiedereinstieg. Tests: `migration.test.js` | data/path, **lib/path** |
| `speech.js` | `speak` (gibt ein Versprechen zurück: löst auf, wenn zu Ende gesprochen), `stopSpeaking`, `onSpeechState`, `speakItem`, `speakTokens`, `itemReading`, `copyText` | data/words, data/chapters, **lib/apiKey**, **lib/ttsCloud** |
| `listen.js` | `SPEECH_INPUT_SUPPORTED`, `startListening`, `stopListening`, `normalizeJa`, `similarity`, `matchSpoken`. `KANJI_KANA` = handgepflegte Schreibungen plus alle aus `DIALOG_FURI` | data/dialogs, **lib/furi** (Web Speech API, ja-JP) |
| `apiKey.js` | `getApiKey`/`setApiKey` (Anthropic), `getTtsKey`/`setTtsKey`/`hasTtsKey` (Google TTS) | – (beide Keys nur in localStorage) |
| `claude.js` | `chatTurn`, `judgeAnswer`, `parseJson`, `pingApiKey`, `hasApiKey` | **lib/apiKey** |
| `ttsCloud.js` | `cloudAudioUrl`, `pingTtsKey` | **lib/apiKey** (Google Cloud TTS zur Laufzeit) |
| `talk.js` | `talkGate`, `talkForScene`, `grammarTalk` (ID `gt-<themaId>`), `grammarTalkId`/`isGrammarTalkId`, `grammarTalkReward(progress, topicId, reachedGoal)` (Abschluss + `XP_PER_TALK` nur beim ersten erreichten Ziel), `grammarTalkRating(progress, topicId, { reachedGoal, userTurns, now })` (→ `{ key: 'g:<id>', quality: 4 \| 2 }` oder `null`: nur mit eigenem Zug, nur für eine gelernte, schon eingeplante Karte; eine 4 nur auf eine fällige Karte), `sceneTalksDone` (gemeisterte Szenen-Gespräche ohne `gt-`), `learnedVocabList`, `buildTalkSystem`, `buildHintSystem`, `buildDebriefSystem`, `buildDebriefPrompt`, `transcriptText`, `OPENER_CUE`, `FALLBACK_CLOSING` | data/talks, data/dialogs, data/grammar, useProgress, **lib/dialog**, **lib/grammarSrs**, lib/xp |
| `learned.js` | `learnedItems` (alle SRS-Karten zu einem Fortschritt, seit Stufe 7 inkl. der EINGEPLANTEN Satzkarten `s:<id>`); **Stilllegung (Stufe 8):** `isRetiredKana(key, progress, support?)` (Kana-Karte Stufe ≥ `RETIRE_STAGE` (3) ODER Zeichen in ≥ `RETIRE_WORDS` (3) Wort-/Kapitelkarten mit Stufe ≥ 2, gezählt über die Lesung, ゛/゜ zum Grundzeichen; nie `CONFUSABLE_KANA` シツソンぬめるろわれね und nie bei offener Auffrischung nach „Nochmal“ – `lib/sentences.js: lapsedCard`), `kanaWordSupport(progress)`, `retiredKanaSet(progress)` – reiner Lese-Filter, srs bleibt unverändert. Tests: `learned.test.js`, `retiredKana.test.js` | data/words, data/chapters, data/kana, **lib/kanaStats**, **lib/srs**, **lib/chapters**, **lib/grammarSrs**, **lib/sentences** |
| `sentences.js` | **Satzkarten:** `sentenceKey`/`isSentenceKey`/`sentenceById`/`sentenceOfKey`, `sentenceSay`, `sentenceTiles` (eigene `tiles` → Kacheln des Kapitel-Satzbaus → `tokenize`), `sentenceInfo(key)` (für `srsItemInfo`), `sentencesForStation(id)`, `unlockedSentenceKeys(progress)` (Station erledigt laut `lib/path.js: isNodeDone`, in Pfad-Reihenfolge, ohne Dopplung mit übernommenen Wendungen), `sentencesToSchedule` (davon noch ungeplant – das plant `TabiApp` ein), `sentenceKeysInPlay` (eingeplante, bekannte, nicht doppelte – für `learnedItems`), `duplicatesExtraPhrase`, `sentenceFormat(card, { speechSupported, sentence })` (`hearOnly` immer `'listen'`; sonst reihum nach `reps`: 0 `'listen'`, 1 `'build'`, 2 `'speak'`; ohne Spracherkennung `'speak'` → `'build'`; nach „Nochmal“ (`lapsedCard`: `lapsed: true` oder untertägige Fälligkeit mit `T`, die nur sm2 nach einem Fehler schreibt) immer `'listen'` – sm2 setzt `reps` dann auf max(2, reps−1); mit `sentence`: Bauen bei `trivialBuild` (≤ 3 Kacheln, kein Ablenker) → `'speak'` bzw. `'listen'`), `listenChoices(s, { rng })` (4 deutsche Bedeutungen, Ablenker ohne Fast-Synonyme über `dialog.js: sameMeaning`), `spokenMatches(s, transcripts)` (Ähnlichkeit ≥ 0.6 und kein anderer Kernsatz anderer Bedeutung passt besser – gleichbedeutende laut `sameMeaning` zählen nicht dagegen; Kanji der Erkennung über `listen.js: normalizeJa`/`KANJI_KANA`, dort auch die Wörter der Kana-Reise-Sätze). Tests: `sentences.test.js` | data/sentences, data/chapters, data/path, **lib/path**, **lib/buildTiles**, **lib/dialog**, **lib/listen** |
| `buildTiles.js` | `tokenize(satz)` (Kacheln: an Satzzeichen trennen, Partikeln/です/か/ください hinten abtrennen), `distractorCandidates`, `distractorTiles(answer, { rng, max: 2 })` – Ablenker für ALLE Satzbau-Schritte: falsche Partikel (は/が→を nur bei です/あります/います ohne 好き/分かる/〜たい, を→に, に→で nur bei Existenz und nicht vor あります, へ→で, で→を nicht bei Bitten/Potential) bzw. Verbform (ます→ません/ました, ません→ます, ました→ます, ましょう→ました, です↔でした); nie eine Kachel der Lösung, nie は↔が/に↔へ, kein を→に bei 撮る, keine Verneinung vor か, kein でした vor か/ね/よ, feste Wendungen bleiben (Kana und Kanji, z. B. お願いします). 0–2 Ablenker: rund ein Viertel der Sätze hat keinen sicheren Kandidaten. Tests: `buildTiles.test.js` | – |
| `grammarSrs.js` | `grammarKey`, `isGrammarKey`, `topicForKey`, `grammarKeys`, `pickDrill` | data/grammar (Grammatik als SRS-Karte) |
| `srs.js` | `srsItemInfo` (Satzkarten `s:<id>` → `{ isSentence, reading = kana, sub = de, de, sentence }`, unbekannte ID leer statt undefined; bei Wörtern, Kapitel-Wörtern und Wendungen zusätzlich `de` = reine Bedeutung), `cardDirection(key, entry, { extraPhrases, salt })` (Abfragerichtung der Karteikarte: `'jp-de'` bzw. `'de-jp'` – Kana, Grammatik und Karten ohne Bedeutung immer `'jp-de'`, ebenso Karten mit japanischer Schrift in der Bedeutung (z. B. 半 „〜時半“, sonst verriete die Vorderseite die Antwort; `askableInGerman(info)`), Wörter unter Stufe 2 ebenfalls, ab Stufe 2 abwechselnd nach der Parität von `entry.reps`; Darstellungsvariante im selben Eintrag, kein neuer Schlüssel; Tests: `cardDirection.test.js`), `SRS_RATINGS`, `shuffled`, `feedbackColor`, `buildRounds`, `OPTIONS_PER_ROUND`, `SRS_STAGES`, `srsStageIndex` (gespeicherte Stufe), `currentStageIndex(entry, today)` (Stufe von heute: bei starker Überfälligkeit ein bis zwei niedriger – nur für Darstellung und Übungsform) | theme, data/kana, data/words, data/chapters, useProgress |
| `dialog.js` | `lexTokens`, `dialogRequirements`, `reiseVocab`, `tokenGrammarId`, `ROLE_GRAMMATICAL`, `phrasesFromTurns`, `dialogPhrases`, `dialogShakyWords`, `sceneMastered(correct, total)` (Szene gemeistert ab 2/3 beim ersten Versuch richtiger Züge; total 0 → true), `listenQuestion(scene, rng)` (Hörstufe: eine Frage nach der Bedeutung einer Antwort, 4 Optionen aus `answerDe`, Prompt ohne deutsche NPC-Zeile, Ablenker zuerst aus derselben Szene, sonst aus anderen, Fast-Synonyme und gleiche japanische Antwort verworfen; → `{ prompt, jp, npc, npcDe, options, answer, turnIndex }`), … | data/dialogs, data/words, data/chapters, useProgress |
| `chapters.js` | Kapitel-Ablauf mit Nochmal-Block: `chapterFlowStart`/`chapterFlowStep`/`chapterFlowAnswer`/`chapterFlowAdvance`/`chapterFlowIsLast`, `RETRY_MAX` (3) – falsch beantwortete (oder übersprungene) Schritte der ersten Runde kommen am Ende noch einmal, höchstens die ersten 3; `chapterSrsKeys`, `chapterStarsLive`, `chapterStarsShown`, `chapterStarsFaded` (mindestens die Hälfte der Wörter stark überfällig → Sterne blass), `shouldTypeSentence`, `computeAllChapterStars`, `weakChapterList` (erlebte Kapitel unter 2 ⭐, schwächstes zuerst – nutzt `lib/today.js` für „Festigen“) | data/chapters, **lib/srs** |
| `furi.js` | `parseFuri`, `furiText` (nur Schrift), `furiReading` (nur Lesung) – Schreibweise `駅(えき)`, auch mit Ziffern und Buchstaben (`680円(…)`, `IC(アイシー)`). Tests: `furi.test.js` | – |
| `furigana.jsx` | `renderFuri`, `furiPlain`, `HAS_JP` | **lib/furi** (enthält JSX → `.jsx`) |
| `scene.jsx` | `sceneTree`, `sceneTorii`, `verticalRidge`, `buildBackdrop(bands, W = 400)` (Kulisse 1:1 in der gemessenen Kartenbreite `W`, Rücken mit festem Randabstand), `SCENE_THEME_NAMES` (gültige `theme`-Werte: country, mountain, city, garden), `roadPath`, `STATE_PALETTE` (done, current, open, locked) | – (SVG-JSX → `.jsx`) |
| `path.js` | Reine Pfad-Logik der Karte (Gegenstück zu `ne/lib/path.js`): `isNodeDone` (Typ → completed*-Feld, `talk` → `completedTalks`; `check` → `progress.checks[eX].passed`; Ziel/unbekannt → `false`), `checkNodeId`/`checkStageId`, `nodeSize(node)` (Stufe 9: `'milestone'` Kapitel/Szene/Ziel · `'mid'` Wörter/Grammatik · `'small'` Kana/Talk), `pathNodeMeta` → `{ face, label, shortLabel, kind, size, emoji }` (`label` = voller Titel für Sheet und „Weiter: …“; `shortLabel` = Karten-Beschriftung: Grammatik `shortDe`, Talk „Frei sprechen“, hx1 „Kleine Zeichen“; `emoji` nur Meilensteine: Kapitel `emoji` → erstes Schritt-Bild, Szene `emoji` (Wiederholungs-Szenen `books` statt ⭐), Ziel `fuji`; Grammatik-Fläche `face` statt Symbol-Kanji, sonst `glyph`; Talk-Knoten: Gesicht 談, Gesprächstitel, Art „Gespräch frei“), `isRequiredStation` (Pflicht-Station), `requiredTally(path, progress, { end })` → `{ done, total }` (Zähler „Stationen erledigt“, Gipfel-/Reise-Abzeichen) und `isWaivedNode` (seit Stufe 10 für JEDE unerledigte Pflicht-Station VOR dem Stand, das frühere Feld `catchUp` entfällt: erlassen – bleibt `open`, zählt aber nicht gegen Ziel, Etappen-Stempel (`etappeProgress`) und Zähler, bis sie erledigt ist), `goalReached`/`goalTally` (Ziel und Abzeichen „Gipfel erreicht“: es zählt die Etappe des Ziels), `experiencedOrder` (erledigte Stationen in erlebter Reihenfolge, für den Wiedereinstieg), `mapStates(path, states)` (nur Karten-Optik: Talk-Knoten hinter gesperrter Szene → `locked`), `furthestDoneIndex`, `nextOpenIndex`, `stationStates` → je Eintrag `'done' \| 'current' \| 'open' \| 'locked' \| null` – **Regel:** erledigt bleibt `done`; unerledigte Pflicht-Station VOR dem am weitesten erledigten Knoten = `open` (nachholbar, sperrt nichts; Stand = `furthestDoneIndex`, ohne Szenen, Talks und `anchor: false`); `optional: true` = immer `open`; `check` = `locked`, bis seine Etappe fertig ist, dann `open`, bestanden `done`; `current` = erste unerledigte Pflicht-Station hinter dem Stand (sonst die erste Lücke); Ziel `done`, sobald seine Etappe erledigt oder erlassen ist. `PLAYABLE_STATES`, `layoutMap(path, states, { collapsed, fog })` → `{ laid (mit `size`, `R`, `fogged`), headers (mit `start`, `collapsed`), bands (mit theme), trackH }` – Höhe je Knoten `2R + GAP` nach `LAYOUT.SIZES` (R 36/26/15), eingeklappte Welt = eine Zeile `COLLAPSED_H` ohne Stationen – ein Ziel (Gipfel) bleibt darunter liegen (Bänder folgen, die Kulisse passt so immer), Stationen im Nebel als Punkte `FOG_R`/`FOG_GAP`; `collapsibleWorlds(path, states, progress)` – **Einklapp-Regel:** alle Pflicht-Stationen erledigt (Zählung wie `etappeProgress`), keine Pflicht-Station `current`/`open` darin (offene optionale Talks und der Etappen-Check hindern nicht), nie die Welt der aktuellen Station oder die direkt davor (ohne current: die letzten beiden); `fogStartIndex(laidStates, reveal = 3)` – **Nebel-Regel:** die nächsten 3 gesperrten nach current zeigen ihren Titel, ab dem 4. Nebel (Ziel nie im Nebel); `formatStars` („2,4“), `goalStars(path, starsOf)`, `etappeProgress(path, progress, starsOf)` (Fortschritt x/y und Sterne-Schnitt je Welt-Überschrift). Tests: `path.test.js`, `migration.test.js` (Fixtures `test/fixtures/progress-*.json`) | data/kana, data/words, data/grammar, data/chapters, data/dialogs, data/talks |
| `goalRecap.js` | `goalRecap(path, goalId, progress, starsOf)` → `{ worlds ({ world, sub }), chapters (mit Sternen), scenes, sentences, missing, reached }` für das `GoalSheet`: Abschnitt vom Reisebeginn bzw. vorigen Ziel bis zum Ziel; Sätze = `sentencesForStation` der erledigten Stationen; `missing` = unerledigte Pflicht-Stationen ohne erlassene; erreicht nennt `worlds` nur Etappen mit erlebtem Kapitel oder Szene. Tests: `goalRecap.test.js` | data/chapters, data/dialogs, **lib/sentences**, **lib/path** |
| `mix.js` | `MIX_LABEL`, `buildMixTasks` | **lib/srs** |
| `reviewPlan.js` | **Die eine Wiederholung:** `buildReviewDeck(progress, { limit, now, path, exclude })` → nur fällige Karten, höchstens `limit`, Reihenfolge Satzkarten `s:` > Wörter der zuletzt erlebten und der nächsten Welt/Etappe (`stageWordKeys`) > übrige Wörter und `extraPhrases` > Grammatik `g:` > Kana, davon höchstens `MAX_KANA` (3), solange genug andere Karten fällig sind (sonst füllen übrige Kana bis `limit` auf, `pickDeck`); innerhalb einer Klasse Stufe < Gefestigt vor Gefestigt, dann `overdueRatio` ((heute − due) / interval) absteigend. `rankDueCards` (alle fälligen in dieser Ordnung, ohne stillgelegte Kana – `lib/learned.js: retiredKanaSet`; damit gilt die Stilllegung für alle Decks und Fällig-Zähler), `cardClass`, `isDueAt`. Tagesumfang: `DAILY_SIZES` (klein/mittel/groß = 15/30/45), `dailySizeOf(settings)` (gespeichertes `settings.dailySize`, sonst aus `dailyGoal`: ≤ 120 klein, ≤ 250 mittel, sonst groß), `dailyLimit`, `reviewedToday` (Karten mit `srs[k].lr` = heute), `sessionLimit` (Rest des Tagesumfangs), `todayDeck(progress, settings)` (Startdeck: Rest des Tagesumfangs plus alle Wiederholungsversuche – fällige Karten mit `lr` = heute, also heute mit „Nochmal“ bewertet; sie verbrauchen den Umfang nicht erneut), `reviewSummary(progress, settings)` → `{ due, limit, doneToday, today }` (eine Zahl für alle Knöpfe, `today` = Länge von `todayDeck`), `nodeWordKeys(node)` (Wörter einer Station: Wortblock, Kapitel), `nodeCardKeys(node)` (Karteikarten einer Station für „Kurz üben“: Wörter plus die Zeichen einer Kana-Lektion, bei Szenen ihre Satzkarten, bei Kapiteln Wörter plus Satzkarten; Grammatik bewusst nicht – „Kurz üben“ eines Kapitels nimmt davon nur die schon eingeplanten Satzkarten und plant selbst nur die Wörter ein), `cardBlock(key)` (Lernblock für `presentationOrder`; Satzkarten: `station:<id>`), `cardCount(n)` („1 Karte“/„n Karten“), `moreCount(n)` („n weitere Karten“), `MORE_CARDS` (10). Wiedereinstieg: `effectiveDailyLimit` (Tagesumfang, in der Wiedereinstiegswoche halbiert – `sessionLimit`/`reviewSummary` rechnen damit), `comebackDeck(progress, { limit, stage })` (kurz: normale Priorität; ab Pause Sätze + Wörter der letzten Welten zuerst, bis sie ≥ `RECENT_SHARE` = 70 % füllen können, Kana hart ≤ `maxKana`), `comebackOpenDeck(progress, cb)` (die heute noch offenen Karten des Ablaufs – Kartenzahl UND Kana-Grenze über den ganzen Ablauf gezählt, `kanaReviewedToday`; eine Quelle für Reise und Üben-Tab), `recentWorldWordKeys` (plus „auffrischen“-Welten aus `freshEtappeStatus`), `worldWordKeys`, `backlogKeys` (zu verteilender Rückstand), `strongWorldDueKeys`. Tests: `reviewPlan.test.js` (Deckel, Reihenfolge, Fällig-Zahl sinkt genau um die bewerteten Karten) | data/kana, data/words, data/chapters, data/path, useProgress, **lib/learned**, **lib/grammarSrs**, **lib/srs**, **lib/chapters**, **lib/path**, **lib/comeback** |
| `reviewSession.js` | Sitzungsregeln (japanische Fassung von `ne/lib/reviewQueue.js`, bewusst kein geteilter Kern): `startSession(deck, dueKeys)`, `rateCard(state, quality)` → `{ state, review }`, `addCards(state, keys, dueKeys)` („10 weitere“), `currentCard`, `isFinished`; Zustand mit `queue`, `pending`, `rated`, `total`, `passed`, `lapses`, `repeats`. Tests: `reviewSession.test.js` | – |
| `progress.js` | `periodBuckets` (XP-Aggregation für Diagramme) | – |
| `comeback.js` | **Wiedereinstieg nach einer Pause:** `lastActiveBefore`/`gapDays` (letzter aktiver Tag VOR heute aus xpByDate + `lastActive`), `stageForGap` (0–3 normal, 4–13 `kurz`, 14–41 `pause`, ≥ 42 `lang`), `comebackState(progress, today)` → `{ stage, gap, at, startNeeded, pending, done, week, cards }` (Stufe stabil aus der Lücke vor `comebackAt`; Ablauf offen und Wiedereinstiegswoche `COMEBACK_WEEK_DAYS` = 5 Tage), `effectiveGoal`, `halved`, `minutesFor`, `COMEBACK_STEPS`/`comebackSteps`/`nextComebackStep` (test → recap → cards → scene → finish), `experiencedWorlds` (Welten mit Erledigtem, zuletzt erlebte am Ende), `recapBeats`, `lastMasteredScene`, `worldsOf`/`etappeKey` (Welt-Schlüssel für `etappeStatus`, bis Schritt 10 der Weltname), Kurz-Test `buildQuickTest` (je 4 Aufgaben aus den letzten 3 Welten: listen/build/scene), `scoreQuickTest` (< 50 % auffrischen, > 80 % sicher), `etappeStatusPatch`, `quickTestDone(progress, at)` (`etappeStatusAt` ≥ `comebackAt`), `freshEtappeStatus` (Status nur aus dem Kurz-Test der laufenden Rückkehr, nur dessen Welten), `refreshWorlds`, `comebackMemoSteps` (gespeicherte Schritte je `comebackAt`), `comebackSceneScaffold` (Szene im Ablauf nie schwerer), `seededRandom`. Tests: `comeback.test.js`, `comebackPlan.test.js` (230 Karten, 8 Wochen Pause) | data/path, data/chapters, data/dialogs, useProgress, **lib/path** |
| `stats.js` | Sanfte Kennzahlen statt Streak: `activeDays`, `totalActiveDays`, `activeDaysThisWeek` (letzte 7 Tage), `bestStreak` (längste je erreichte Serie, für die Serien-Abzeichen), `learningStats` (= `computeStats` + `activeWeek`, `activeTotal`, `bestStreak`), `markPauseWeeks` (Monatsblick: Woche ohne XP nach dem ersten Lerntag = „Pause“). Tests: `stats.test.js` | useProgress |
| `today.js` | **Heute-Kopf der Reise:** `nextAction(progress, settings, { now, path, aiReady })` → `{ kind, primary: { action, label, sub?, node?, chapterId?, talk?, stageId? }, secondary \| null, current, capped, due, today, limit, doneToday }` (reine Funktion, nur Lesen; `'check'` „Stempel abholen: <Titel>“ aus `stampOffer`: Zweitknopf neben „Weiter“ und wenn alles erledigt ist, Primär nur statt `'rest'`; bei Wiederholen/Rückkehr bleibt der Zweitknopf der Weg zur nächsten Station; Datum nur über `now`). Rangfolge: (1) `'comeback'`, solange der Willkommens-Ablauf offen ist (Zweitknopf „Weiter: …“); (2) `'review'` „Wiederholen (N Karten, ~M Min.)“, wenn `today > 0` und (`today ≥ REVIEW_FIRST` (15) oder `due > BACKLOG_FACTOR` (2) × Tagesumfang) – ersetzt die Kapitel-Bremse; (3) `'next'` „Weiter: <Station>“ (Zweitknopf „N wiederholen“). Höchstens `MAIN_PER_DAY` (1) NEUE Hauptstation (Kapitel/Szene) am Tag: gezählt über `mainStationsToday` = `history[heute].chapters + .scenes` (nur Erst-Abschlüsse; ein erstes freies Gespräch und eine Wiederholungs-Szene zählen als `scenes` mit). Ist sie erreicht und die nächste Station ein Kapitel oder eine neue Szene (`isMainStation`; Wiederholungs-Szenen dr1/dr2 werden nie zurückgehalten), empfiehlt der Kopf Wiederholen (`today > 0`), sonst `'practice'` „Festigen: <Kapitel>“ (`practiceChapter`: schwächstes Kapitel aus `weakChapterList` mit mindestens einer fälligen Karte – nur dann bewegt die Übung etwas), sonst `'rest'` „Für heute geschafft ✓“ – Zweitknopf immer „Trotzdem weiter: <Station>“ (`capped: true`); (4) `'talk'` „Frei sprechen: <Titel>“, wenn alles erledigt ist und `aiReady` (Gespräch zur zuletzt im Pfad gemeisterten Szene, `lastOpenTalk`); (5) `'done'` „Alles erledigt 🎉 – Wiederholen“ bzw. ohne Fälliges „Alles erledigt 🎉“. Optionale Talk-Knoten sind nie die nächste Station und nie Hauptstation; Grammatik-Gespräche buchen ohne Journal-Zähler. Regel: Gibt es eine nächste Station und ist der Primärknopf nicht `'next'`, führt der Zweitknopf dorthin – nie eine Sperre. Für Abschluss-Bildschirme `pickNextStep(act, { skip, prefer })`: der Primärknopf von `nextAction`, außer `skip` schließt ihn aus (das gerade Beendete, das nichts mehr bewirken würde – „Wiederholen“ am Ende der Wiederholung, dieselbe Kapitel-Übung, dasselbe Gespräch); dann rückt der Zweitknopf nach – außer an einem gedeckelten Tag (`capped`): „Trotzdem weiter“ wird nie zum Hauptknopf (dann `null`); `prefer: 'station'` nimmt zuerst die nächste Station (leere Übungen), nicht im Wiedereinstieg und nicht an einem gedeckelten Tag; `'comeback'` bekommt als Abschluss-Knopf das Label „Weiter mit dem Wiedereinstieg“ (`COMEBACK_STEP_LABEL`). Außerdem `currentStation`, `stationCardSummary(node, progress, { now })` → `{ keys, total, firm, due }` (Karteikarten einer Station und ihr Stand, für das StationSheet). Tests: `today.test.js` (jede Stufe, Grenzen 14/15 und 2× Deckel, Tagesregel, Zweitknopf, Reinheit) | data/path, useProgress, **lib/path**, **lib/reviewPlan**, **lib/comeback**, **lib/chapters**, **lib/talk**, **lib/srs** |

> Erlaubte `lib`-interne Kanten (einzige Querverweise innerhalb der Schicht):
> `chapters.js → srs.js`, `mix.js → srs.js`, `claude.js → apiKey.js`,
> `ttsCloud.js → apiKey.js`, `speech.js → {apiKey.js, ttsCloud.js}`,
> `talk.js → dialog.js`, `learned.js → {kanaStats.js, srs.js, chapters.js, grammarSrs.js, sentences.js}`,
> `srs.js → {grammarSrs.js, sentences.js}`, `reviewPlan.js → {learned.js, grammarSrs.js, srs.js, chapters.js, path.js, comeback.js, sentences.js}`,
> `sentences.js → {path.js, buildTiles.js, dialog.js, listen.js, furi.js}`, `listen.js → furi.js`, `furigana.jsx → furi.js`,
> `today.js → {path.js, reviewPlan.js, comeback.js, chapters.js, talk.js, srs.js, learned.js}`,
> `comeback.js → path.js`, `weakKana.js → {kanaStats.js, srs.js, learned.js}`, `kanaQuiz.js → (nur data)`,
> `situations.js → {path.js, talk.js}`, `canDo.js → {path.js, comeback.js, sentences.js}`, `reorder.js → path.js`.
> Sonst keine.

### `components/` — geteilte UI
| Datei | Exporte | Notiz |
|---|---|---|
| `ui.jsx` | `Card`, `Btn`, `Emoji`, `hasEmoji`, `TabBar`, `Stars`, `LibSheet`, `NextStep` | Generische Atome/Chrome; hängt nur an `theme` (bleibt sprachneutral, Nepali importiert es). `NextStep({ step, onGo, onClose, closeLabel, variant, fallback })`: Abschluss-Block „ALS NÄCHSTES“ – Primärknopf mit `step.label` (+ `sub`), `'rest'` als ruhiger Hinweis ohne Knopf, ohne Schritt `fallback`; darunter der Fertig-/Zurück-Knopf. Rein darstellend – was empfohlen wird, entscheidet `JourneyNext`. `TabBar({ active, setActive, tabs, font })`: ohne `tabs`/`font` die japanische Leiste `JA_TABS` (旅 Reise · 練習 Üben · 帳 Mein Japanisch, Schrift `JP`); Nepali reicht eigene Tabs und `NE` herein. |
| `avatar.jsx` | `Avatar` | Gezeichneter Gesprächspartner + Bühne fürs freie Gespräch (SVG, Stil von `lib/scene.jsx`). Stimmungen: `idle`/`speaking`/`listening`/`thinking`/`happy`. Dauer-Bewegung als CSS-Klassen in `index.css` (`tabi-mood-*`), Zufälliges (Blinzeln, Mundtakt) in React. |
| `kana.jsx` | `StrokeDisplay`, `DrawCanvas` | Strichanimation + Mal-Canvas. |
| `japanese.jsx` | `CardNote`, `KanjiOrigin`, `WordDetail`, `TappableSentence`, `TappableJp`, `StoryLine` | Antippbare JP-Texte + Wort-Detail. |
| `Flashcard.jsx` | `Flashcard`, `scriptSize` | **Die eine Karteikarte** für `SRSQuiz`, `MixStep` und `CardPractice` (früher drei Kopien): Darstellung, Aufdecken, vier Bewertungen (`SRS_RATINGS`) über `onRate`. Props `itemKey`, `direction` (`lib/srs.js: cardDirection`), `flipped`, `onFlip`, `onRate`, `extraPhrases`, `badge`. `'jp-de'`: vorn Schrift (Größe nach Länge) + 🔊, Rückseite Lesung und Bedeutung; `'de-jp'`: vorn nur die deutsche Bedeutung („Wie heißt das auf Japanisch?“), kein Japanisch und kein Ton – erst die Rückseite zeigt Schrift, Lesung und 🔊. Auf der Rückseite immer `KanjiOrigin` (wo es Herkunft gibt) und `CardNote`. Tests: `Flashcard.test.jsx` |
| `JourneyNext.jsx` | `JourneyNext` | `<NextStep>` für Japanisch: Schritt aus `nextAction` (über `pickNextStep` mit `skip`/`prefer`), ausgeführt über `NavCtx.go`. Ohne Provider nur `fallback`/Fertig. Eingesetzt an den Enden von `UebenDone`/`UebenEmpty` (Werkzeuge; leer → zuerst die nächste Station), `SRSQuiz` (ergänzt „Für heute geschafft“/„N weitere“, nie „Wiederholen“), `CardPractice` (nie dieselbe Kapitel-Übung) und `TalkPlay` (nie dasselbe Gespräch). Tests: `NextStep.test.jsx` |
| `ueben.jsx` | `UebenHead`, `UebenEmpty`, `UebenDone` | Übungs-Rahmen (Kopf/Leer/Fertig). `UebenHead` nimmt optional `closeSize` (px, Tippfläche des ✕ + `aria-label`); ohne Angabe Ausgabe wie bisher. `UebenEmpty`/`UebenDone` nehmen optional `next` (Knoten statt des einfachen Zurück-/Fertig-Knopfs, Japanisch: `<JourneyNext>`); ohne Angabe Ausgabe wie bisher (Nepali). |
| `BuildStep.jsx` | `BuildStep` | Satz-aus-Kacheln-Aufgabe. **Von Üben UND Reise geteilt.** Seit Stufe 7 mischt sie zur Laufzeit 0–2 Ablenker dazu (`lib/buildTiles.js`, Prop `distractors`, Standard an – Daten und Lösung unverändert, überzählige Kacheln bleiben liegen, das leere Feld weist dann darauf hin; „Prüfen“ ist hervorgehoben, sobald so viele Kacheln liegen wie die Lösung hat). `xp={false}`: XP vergibt der Aufrufer; `step.say`: vertonter Satz für 🔊 |
| `SentenceCard.jsx` | `SentenceCard` | **Satzkarte `s:<id>`** (über `Flashcard` für jeden s:-Schlüssel – Wiederholung, Gemischt, „Kurz üben“ ohne Sonderweg): Format aus `sentenceFormat` (Hören → 4 Bedeutungen; Bauen → `BuildStep` mit Ablenkern; Sprechen → Mikro wie `DialogPlay`, „Stattdessen bauen“, „Weiß ich nicht“), danach Rückseite (jp, kana, de, 🔊, `CardNote`) und Bewertung: gewusst → Schwer/Gut/Leicht (3/4/5), nicht gewusst → „Weiter“ = Nochmal (1). Prop `check` (Etappen-Check): ein Versuch, danach nur „Weiter“ (4/1), ohne `CardNote`; ein verstandener, aber falscher Sprech-Versuch lässt nur noch Bauen zu; `extraTiles` = Ablenker für kurze Sätze. Tests: `SentenceCard.test.jsx` |
| `reise/WelcomeBack.jsx` | `WelcomeBack`, `StoryRecap`, `QuickTest` | Wiedereinstieg auf der Reise (Logik in `lib/comeback.js`): Willkommens-Karte statt Tageskopf mit den Ablauf-Schritten, „Was bisher geschah“ (Vollbild mit Audio), Kurz-Test (nutzt `BuildStep`). Szene und Karten startet `reise.jsx` bzw. der Üben-Tab. |
| `reise/TodayBar.jsx` | `TodayBar`, `TodayInfo` | Heute-Kopf der Reise (Logik in `lib/today.js: nextAction`): einzeilig, `position: sticky; top: 0` im scrollenden Bereich von `TabiApp`, opak, `z-index` über der Karte; EIN Primärknopf (`'rest'`/`'comeback'` als ruhiger Hinweis ohne Knopf) und rechts ein kleiner Zweitknopf. Keine Fällig-Gesamtzahl außerhalb des Wiederholen-Labels. `TodayInfo` (scrollt mit): „📖 Deine Geschichte“, „🗺 Übersicht“, „x / y Stationen erledigt“, dünne Fortschrittslinie (die aktiven Tage der Woche stehen nur in Mein Japanisch → Statistik). Tests: `TodayBar.test.jsx` (jede `kind`-Variante) |
| `reise/StationSheet.jsx` | `StationSheet` | EIN Bottom-Sheet für jede erledigte Station (Talk-Knoten auch unerledigt: Ziel, „OPTIONAL · blockiert nichts“, Grund aus `talkGate` bzw. fehlender KI-Key statt Knopf, sonst „🗣 (Nochmal) frei sprechen“; Prop `aiReady`): Kopf (Art + Titel), Stand (Kapitel: Sterne, Sterne-Hinweis, „neue Wörter“-Hinweis; sonst „erledigt ✓“ plus Stand der Karteikarten aus `stationCardSummary`: Anzahl · gefestigt · fällig), „Kurz üben“ (nur mit Karten; Kapitel immer) und „Nochmal erleben“. Bestandener Etappen-Check: bestes Ergebnis, „Check wiederholen“ (verblasst: „Stempel auffrischen“). Tests: `StationSheet.test.jsx` |
| `reise/JourneyMap.jsx` | `JourneyMap` | **Die Reise-Karte** (Stufe 9, aus `screens/reise.jsx` gelöst; Props statt Kontext: `path`, `progress`, `aiReady`, Rückmeldungen `onStart`/`onSheet`/`onTalk`, `autoScroll`/`onAutoScrolled`, `expanded`/`onToggleWorld`). Zickzack-Spur mit Kulisse (Bänder aus `layoutMap`, in gemessener Breite, `xMidYMin slice`), Torii am Start, Fuji hinter dem Ziel (über dem Nebel). Drei Knotengrößen (`nodeSize`): Meilensteine mit Emoji (`Emoji`, Rückfall auf `face`), mittlere mit Zeichen + deutschem Kurzlabel, kleine Punkte; Beschriftung höchstens zwei Zeilen (Umbruch bei 130 px, sonst … in Zeile 2; kleine Punkte eine Zeile). Gesperrte Stationen: die nächsten 3 nach current gedimmt mit „🔒 Titel“, danach Nebel (Verlauf, `pointerEvents: none`, unter allen spielbaren Stationen; Überschriften bleiben blass lesbar). Welt-Überschrift mit „x/y“ (Pflicht-Stationen) und „⭐ 2,4“; erledigte Welten (`collapsibleWorlds`) als kompakte Zeile „✓ x/x · ⭐ · 🗣 n frei (offene freie Gespräche) · aufklappen ▾“, aufgeklappt mit „einklappen ▴“. Stempel (`stageStamps`): 印 in der Überschrift, bei `ready` in der eingeklappten Zeile ein eigener Knopf „印 Stempel abholen“; Check-Knoten als eckiges Siegel („STEMPEL ABHOLEN“ bzw. „STEMPEL BESTÄTIGEN“, wenn die Etappe schon gestempelt ist). `scrollToWorld`/`onScrolledToWorld`: einmal zu einer Etappe scrollen („Zur Etappe“). Antippen wie früher: erledigt → Sheet, Talk → Gespräch oder Sheet, sonst Start; das Ziel öffnet immer die Rückschau. Auto-Scroll beim Einhängen (nur wenn `autoScroll`) und „📍 Zu meiner Station“ (`IntersectionObserver`) zielen auf die current-Station – deren Welt ist nie eingeklappt. Pfad-Rechnungen per `useMemo` (`path`, `progress`, `expanded`), Kulisse eigenes `useMemo`. Tests: `JourneyMap.test.jsx` |
| `reise/JourneyOverview.jsx` | `JourneyOverview` | **Etappen-Übersicht (Stufe 11):** bildschirmfüllend über „🗺 Übersicht“. SVG (360 × 520, skaliert): stilisierte Küste, Route (gegangen durchgezogen, kommend gestrichelt), im Wiedereinstieg gepunkteter Rückweg; darüber zehn Stempel als HTML-Knöpfe mit `aria-label`, Pin „Du bist hier“. Unten das Feld der gewählten Etappe (Status, x/y, ⭐, Kann-Satz bzw. „Ziel: …“, Beispielsatz 🔊, „Zur Etappe“, ggf. „Stempel abholen“/„Stempel auffrischen“; rollt beim Öffnen zur gewählten Etappe). Bewusst keine eigene Detailspur (`StageTrail` im Konzept): Die Spur ist seit den Stufen 8/9 kompakt und bleibt die Standardansicht. Tests: `StageCheck.test.jsx` |
| `reise/StageCheck.jsx` | `StageCheck`, `WordHearTask`, `CheckPassed`, `CheckNotYet` | **Etappen-Check:** Einstieg → Aufgaben aus `stageCheckDeck` (je ein Versuch) → Ende mit Stempel, Kann-Satz und `JourneyNext` bzw. „Noch nicht ganz“ mit den falschen Sätzen, „Nochmal versuchen“ und „Falsche Sätze üben“ (`CardPractice` in `reise.jsx`, am Ende „Check nochmal versuchen“). Speichert einmal am Ende über `saveCheck`; kein SRS, keine XP je Aufgabe. Tests: `StageCheck.test.jsx` |
| `reise/Stamp.jsx` | `Stamp`, `stampLook`, `stampLines` | Runder Eki-Stempel (Hanko) mit Ortskanji, Zustandsfarbe und Fortschrittsring als SVG. |
| `reise/StoryJournal.jsx` | `StoryJournal` | „📖 Deine Geschichte“: alle erlebten Kapitel am Stück (Stufe 11 aus `screens/reise.jsx` gelöst). |
| `reise/ReorderSheet.jsx` | `ReorderSheet` | Einmaliges Erklär-Sheet nach der Neuordnung in Etappen (`SheetFrame`); ob es erscheint, entscheidet `lib/reorder.js`, `reise.jsx` speichert `settings.seenReorder`. |
| `reise/GoalSheet.jsx` | `GoalSheet` | Rückschau am Ziel (Gipfel) im Stil des `StationSheet` (`SheetFrame`/`SheetHead` von dort): Welten (gestempelte mit 印; deutscher Untertitel, Name klein dahinter), erledigte Kapitel mit Sternen, gemeisterte Szenen, „💬 N Sätze gelernt“ – gesperrt: „🔒 Noch N Stationen bis hierher“ mit den ersten fünf. Daten: `lib/goalRecap.js`. |
| `grammarDrill.jsx` | `GrammarDrill` | Lückensatz mit Auswahl – die Form, in der Grammatik im Wiederholungsplan auftaucht (bewusst keine Karteikarte: bei Grammatik zählt das Anwenden). |

### `screens/` — ein Vollbild je Tab (default-Export, lazy geladen)
| Datei | default | Lokale (nicht exportierte) Unterkomponenten |
|---|---|---|
| `reise.jsx` | `ReiseScreen` (Overlays und Abläufe; die Karte selbst ist `components/reise/JourneyMap.jsx` – `reise.jsx` hält nur die aufgeklappten Welten (`openWorlds`, nicht gespeichert, übersteht Overlays) und das Einmal-Flag für den Auto-Scroll; Ziel-Knoten öffnen das `GoalSheet`; `open`-Stationen mit Abzeichen „NEU“; Check-Knoten öffnen `StageCheck` als Overlay, „🗺 Übersicht“ die `JourneyOverview`; oben der klebende Heute-Kopf `TodayBar` mit der Aktion aus `lib/today.js: nextAction` (keine Kapitel-Bremse mehr: die current-Station ist immer direkt spielbar), nach einer Pause stattdessen `WelcomeBack` mit „Weiter: …“ als zurückgenommenem Zweitknopf; Ablauf-Schritte je Rückkehr in `comebackMemo` (plus `sessionStorage` als Sofort-Puffer), Szene über `DialogPlay` mit `preferSpeak`/`onFinish`/`scaffoldOverride`; erledigte Stationen öffnen `StationSheet`; „Frei sprechen“ startet `TalkPlay` als Overlay (auch als Anschluss an eine gemeisterte Szene über `onFreeTalk`, nur mit KI-Key); Talk-Knoten auf der Karte klein, gestrichelt, Abzeichen „OPTIONAL“ – Antippen startet `TalkPlay`, wenn `talkGate` offen und ein KI-Key da ist, sonst (und wenn erledigt) das `StationSheet` mit Grund bzw. „Nochmal frei sprechen“; der Zähler „Stationen erledigt“ zählt nur Pflicht-Stationen (`isRequiredStation`); schwebender Knopf „📍 Zu meiner Station“ per `IntersectionObserver` auf die current-Station (ohne IntersectionObserver kein Knopf); Auto-Scroll beim Öffnen – dank Lade-Tor in `TabiApp` erst mit echtem Lernstand. Einmalige Prop `initialAction` (+ `onConsumeInitial`) aus `NavCtx.go`: schließt alle Overlays und führt die Aktion aus wie der Klick im Heute-Kopf. `DialogPlay` mit `backLabel` „Zurück zur Reise →“ bzw. im Wiedereinstieg „Zurück zum Wiedereinstieg →“. **Alle Hooks stehen vor den frühen Overlay-returns** (Test in `reise.test.jsx`) | `ChoiceStep` (meldet `onSolved(ok)`), `IntroStep`, `TraceStep`, `ChapterPlayer` (exportiert; Ablauf über `lib/chapters.js: chapterFlow*` – Nochmal-Block mit Hinweis „🔁 Nochmal (i/n)“ vor dem Abschluss; Sterne und Abschluss-XP unverändert), `CardPractice` („Kurz üben“: Kartenliste + Titel, Kapitel-Sonderfälle Einführung neuer Wörter und `scheduleNew`; Karte = `Flashcard` samt Merkhilfe; nur fällige Karten bewegen den Plan über `useReview` mit Schnappschuss beim Start; Ende mit `<JourneyNext>`), `StoryJournal` |
| `ueben.jsx` | `UebenScreen` (`initialMode` `'review'` = die eine Wiederholung, `'srs'` als alter Name; `onJourney` für „Weiter auf der Reise“ (Rückfall, wenn `<JourneyNext>` keinen Schritt hat); kommt ein `initialMode` bei schon offenem Tab, schließt er Szene/Gespräch und startet die Übung frisch). Menü in drei Gruppen: **Wiederholen** (EIN Knopf mit `reviewSummary(...).today`, sonst „Für heute geschafft“ + „N weitere“ → `'reviewMore'`; keine Fällig-Gesamtzahl), **Situationen** (Szenen nach Welt aus `lib/situations.js`, je drei Stufen: „👂 Hören“ → `DialogPlay mode='listen'` (Ende „Jetzt die Szene spielen“ → Skript), „▶ Skript“ → `DialogPlay` und „Frei sprechen“ → `TalkPlay` (erst nach gemeisterter Szene, davor „🔒 Frei“; nur mit KI-Key, sonst 🔑-Hinweis); gesperrte Szenen ohne Knopf „kommt auf der Reise“; „Grammatik sprechen“ als eigener Eintrag; Abschluss wie auf der Reise: `completeDialog`/`completeTalk` samt XP nur beim ersten Mal), **Werkzeuge** (eingeklappt, Aufklapp-Zustand nur lokal; automatisch offen bei `weakKanaInfo(...).isWeak`): Satzbau, Schrift auffrischen (Erkennen, Hören, Tippen), freies Training (Gemischt, Fleiß). **Alle Hooks vor den frühen returns** (Test in `ueben.test.jsx`) | `SRSQuiz` (Modus `'due'` = Deck aus `lib/reviewPlan.js` mit Ende „Für heute geschafft“ + „10 weitere“; `initialMode` `'comeback'` = Auffrischungs-Karten des Wiedereinstiegs aus `comebackOpenDeck`, Ende „Weiter zum Wiedereinstieg“; Modus `'free'` = Fleiß; Regeln aus `lib/reviewSession.js`, gerechnet auf einer Ref gegen Doppeltipps; Karte = `Flashcard`, Schreiben über `useReview` mit `wasDue` aus der Sitzung; Ende mit `<JourneyNext>`), `GrammarSrsCard` (bewusst keine Flashcard: Lückensatz mit automatischer Auswertung, Bewertung 4/1 über denselben `useReview`-Weg), `PracticeQuiz`/`TypeQuiz`/`SentenceQuiz` (Enden über `UebenEmpty`/`UebenDone` mit `next`), `MixQuiz` (freies Training, kein Wiederholen-Einstieg mehr; `useReview` mit Schnappschuss der fälligen Karten), `MixStep` (Karteikarte = `Flashcard`), `GrammarTalkHub` (✓ je Thema mit `gt-<id>` in `completedTalks`; Ziel erreicht → `completeTalk('gt-<id>', XP_PER_TALK, {})` nur beim ersten Mal über `grammarTalkReward`; Ergebnis → `reviewCard` laut `grammarTalkRating`), `ReviewGroup`, `SituationsGroup`, `SceneRow`, `ToolsGroup` |
| `meinjapanisch.jsx` | `MeinJapanischScreen` (ersetzt die früheren `lernen.jsx` und `fortschritt.jsx`, beide gelöscht): oben „Was du schon kannst“ (`lib/canDo.js: canDoList` – je Etappe x/y und gestempelt/Stempel wartet/unterwegs; Kann-Satz mit antippbarem Beispielsatz erst gestempelt, unterwegs Titel und „Ziel: …“, „auffrischen“), darunter Umschalter **Satzbuch** (Standard: Wendungen aus `extraPhrases`, Merkhilfen aus `srs[key].note`, die Reise-Sätze `PHRASES` mit Suche; alles abspielbar, leere Teile ausgeblendet) · **Nachschlagen** (Wörter, Grammatik, Schrift mit Suche bzw. Kana-Tafel; je Eintrag „✓ gelernt“ oder „kommt auf der Reise · <Welt>“) · **Statistik** (EINE Karte: Level, XP gesamt, aktive Tage diese Woche, Lerntage gesamt, Tagesziel heute (`effectiveGoal`), Level-Balken, XP-Verlauf mit Pausenwochen, Wochen-Rückblick, Karten nach Kenntnisstand, Fertigkeiten; darunter die Abzeichen, Serien-Abzeichen an `bestStreak`). Kein Wiederholen-Knopf, kein Zurücksetzen. Nur lesen. Tests: `meinjapanisch.test.jsx` | `CanDo`, `Satzbuch`, `MyPhrases`, `MyNotes`, `PhraseList`, `Nachschlagen`, `WordLibrary`, `GrammarLibrary`, `KanaLibrary`, `Statistik` |
| `settings.jsx` | `SettingsScreen` in drei Gruppen: **Lernen** (Tagesumfang klein/mittel/groß → `saveSettings({ dailySize })`, Antwortmöglichkeiten, Szenen-Optionen; unter „Mehr“ das XP-Tagesziel), **Gespräch & KI** (`talkScaffold`, `talkGuide`, API-Keys Anthropic und Google-TTS), **Konto** (Sprache, „Angemeldet als“, Abmelden über `useAuth().logout`, „Fortschritt zurücksetzen“ mit Sicherheitsabfrage → `reset()`, `AdminUsers` nur für Admins). `standardReview`, `roundSize`, `freeSize` werden nicht mehr angeboten (bleiben gespeichert und intern gültig). Exportiert zusätzlich `DailySizePicker` (hooklos, für den Test). Tests: `settings.test.jsx` | `NumberSetting`, `KeySetting`, `ChoiceRow`, `GroupHead`, `SubHead` |
| `adminUsers.jsx` | `AdminUsers` (Abschnitt „Nutzer verwalten“, nur für Admins in den Einstellungen) | – |
| `players.jsx` | *(keine)* — exportiert `LessonPlayer`, `BlockCourse`, `GrammarLesson`, `DialogPlay` (für Tests auch `KanaIntroStep`, `SmallMarksCard`, `WordQuizStep`) | lokal: `QuizStep` (Rückfall Zeichen → Romaji, wenn eine Lektion keine Wörter hat), `BlockQuiz`, `GrammarExercise`. `LessonPlayer` (Stufe 8): Einleitung → je Zeichen `KanaIntroStep` (groß, Lesung, 🔊, Merkhilfe; Strichfolge und Nachzeichnen nur aufgeklappt unter „✍️ Zeichen genauer ansehen“) bzw. bei hx1 je Phänomen `SmallMarksCard` (Beispiele „🔊 lesbar“ / „👂 zum Hören“ nach `readableAt`) → `WordQuizStep` (`lib/kanaQuiz.js: lessonWordQuiz`) → Abschluss; Schrittzahl = Zeichen/Karten + 3. `reise.jsx` startet Kana-Stationen über `KANA_LESSON_BY_ID`, XP für hx1 nach Wortzahl. Lektions-Overlays der Pfad-Stationen (`reise.jsx`); `DialogPlay` nutzen zusätzlich die „Situationen“ in `ueben.jsx` (dort `backLabel` „Zurück zum Üben →“); `DialogPlay` ist ein Wrapper: `mode='listen'` → `DialogListen` (Hörstufe: Szene Zug für Zug abspielen, Text verdeckt mit „Text zeigen“, dann eine Frage aus `listenQuestion`; bucht keinen Abschluss; optional `onScript`), sonst `DialogRun` (Skript). `onComplete` nur ohne `alreadyDone` UND mit ≥ 2/3 (`sceneMastered`); darunter „Fast!“ (genau ein Treffer fehlt) bzw. „Noch nicht ganz – X von Y richtig“ mit „Nochmal, diesmal mit Hilfe“ (frische Runde mit Hilfe-Stufe `voll`, Aufwärmen vorweg; lief die Runde schon mit `voll`: „Nochmal versuchen“) und Rücksprung; ein von der KI abgelehnter freier Versuch zählt den Zug nicht mehr als „erster Versuch richtig“; optionale Props `preferSpeak` (Sprechen bevorzugen, Rückfall auf Antippen) , `onFinish({ mastered })` (Ende jeder Runde erreicht, unabhängig vom Ergebnis und auch bei `alreadyDone` – der Wiedereinstieg geht so immer weiter), `scaffoldOverride` (feste Hilfe-Stufe statt `HARDER_SCAFFOLD`, Wiedereinstieg) und `backLabel` (Rücksprungtext am Ende nach Ort; Standard „Zurück zum Pfad →“). |
| `talk.jsx` | `TalkPlay` | Freies KI-Gespräch (Zustandsmaschine + Avatar-Bühne + Nachbesprechung). Optional `onResult({ reachedGoal, userTurns })` am Ende (Grammatik sprechen); Zug-XP und Bonus bucht es wie bisher. Ende: `<JourneyNext>` (nächster Schritt, nie dasselbe Gespräch) + „Fertig →“. Wird wie `players.jsx` von den „Situationen“ in `ueben.jsx` eingebunden — dieselbe dokumentierte Ausnahme (Overlay-Screen, kein Tab). |

---

## 3. Datenfluss & zentrale Mechaniken

- **Fortschritt:** `useProgress(uid, lang)` in `TabiApp` lädt live aus Firestore und
  liefert Schreib-Funktionen. Beides geht via `ProgressCtx` an alle Screens.
  Datenmodell: `users/{uid}` = japanischer Lernstand (unverändert, nie migriert),
  `users/{uid}/langs/ne` = Nepali-Lernstand, `users/{uid}/meta/profile` = `{ lang }`
  (zuletzt gewählte Sprache; gelesen/geschrieben von `useProfile`).
  Beim Wechsel von Nutzer oder Sprache liefert der Hook sofort `DEFAULT_PROGRESS` mit
  `loading: true`; Schreib-Funktionen, die aus `progress` rechnen, schreiben nicht,
  solange kein echter Snapshot für die aktuelle Sprache vorliegt.
  Geschrieben wird immer per `setDoc(..., {merge:true})` (geräteübergreifend).
  Echte Schreibfehler landen in `saveError` und zeigen ein Banner in `TabiApp`.
- **SRS (Spaced Repetition):** Algorithmus `sm2` in `useProgress.js`; Anzeige-Stufen
  (`SRS_STAGES`) und Kartendaten (`srsItemInfo`) in `lib/srs.js`. Karten-Schlüssel =
  das japanische Zeichen/Wort. Eintrag: `{ ease, interval, reps, due, lr?, lapsed?, note? }`.
  `lr` = Tag der letzten Bewertung (fehlt bei alten Karten, dann gilt `due − interval`:
  `elapsedDays`); `lapsed` = zuletzt vergessen, das nächste Bestehen bringt höchstens
  `LAPSE_PASS_MAX` = 7 Tage und schreibt `false` (nicht weglassen – gespeichert wird per Merge).
  Das Verteilen nach einer Pause (`duePatch`) schreibt beides mit, bevor es `due` ersetzt.
- **Reise = roter Faden:** `data/path.js` (`PATH`) ordnet Kana-, Wort-, Grammatik-
  und Kapitel-Stationen. `ReiseScreen` rendert die Karte und öffnet je Station das
  passende Overlay aus `screens/players.jsx` bzw. den Kapitel-`ChapterPlayer`.
- **Etappen der Reise (Stufe 10):** zehn Alltagssituationen, Stammdaten in `data/stages.js`,
  Stationen in `data/path.js`: e1 成田 Ankommen · e2 新宿 Hotel & Tokyo · e3 食堂 Essen gehen ·
  e4 駅 Unterwegs · e5 浅草 Sehenswürdiges · e6 コンビニ Zahlen & Einkaufen · e7 富士 Ausflug zum
  Fuji (c3–c6, Ziel `fuji` am Ende) · e8 友達 Mit Yuki · e9 祭り Sommerfest · e10 空港 Abschied.
  Die Etappen-ID ist auch der Schlüssel in `etappeStatus` (`lib/comeback.js: etappeKey`).
  Stufe 12 hat ergänzt: Schilder `wb11` (e4) und `wb12` (e5), Szenen `d10`/`d11` (e8) und `d12`
  (e9, vor c28) je mit freiem Gespräch. Für Bestandsnutzer sind sie nachholbar (`open`).
- **Etappen-Check und Stempel (Stufe 11):** Jede Etappe endet mit einem optionalen Knoten
  `check-eX`: `locked`, solange Pflicht-Stationen der Etappe fehlen (erlassene zählen nicht),
  dann `open`, bestanden `done` – nie `current`, er blockiert also nie. Den früher
  vorgesehenen Zustand `waived` gibt es nicht mehr: Wer an einer Etappe vorbei ist, dem sind
  ihre Lücken ohnehin erlassen, ihr Check ist von selbst `open`. Gestempelt
  (`lib/stageCheck.js: stageStamps`) ist eine Etappe, wenn der Check bestanden ist
  (`progress.checks[eX].passed`) ODER sie schon fertig war, als die Checks eingeführt wurden:
  `TabiApp` schreibt dafür einmalig `settings.stampedAtLaunch` (`initSetting` rechnet mit dem
  Server-Stand, damit kein Gerät mit altem Cache Stempel unterschlägt). Solange das Feld
  fehlt, gelten fertige Etappen als gestempelt. „Verblasst“ heißt: Der Kurz-Test der laufenden
  Rückkehr sagt „auffrischen“ und der Check ist seither nicht wieder bestanden.
- **Umordnen ohne Rückschritt:** Geschrieben wird nichts, alles ist abgeleitet. (1) Jede
  unerledigte Pflicht-Station vor dem Stand ist nachholbar und zählt gegen nichts
  (`isWaivedNode`). (2) Stationen, die vor Stufe 10 VOR c7 lagen und jetzt anders
  verteilt sind (c2–c6, Schrift, Basis-Grammatik), bestimmen den Stand nicht (`anchor: false`, `NO_ANCHOR` in `data/path.js`) –
  sonst spränge jemand, der auf dem Gipfel war und c7 vor sich hatte, direkt zu Yuki. (3) Das
  Ziel hängt nur an seiner eigenen Etappe (`goalReached`). (4) „Zuletzt erlebt“ (Rückblick,
  Kurz-Test, Auffrisch-Deck) folgt `experiencedOrder`: der Fuji aus der alten Ordnung zählt
  dort vor Tokyo, nicht danach. `lib/migration.test.js` prüft das für
  jeden einzelnen Stand der alten Ordnung (`test/fixtures/path-order-before-stages.json`).
- **Themen-Hintergrund:** Das `theme` steht an der Überschrift in `PATH` (= `STAGES.theme`);
  `layoutMap` macht daraus Bänder, `lib/scene.jsx` (`buildBackdrop(bands)`) zeichnet je Band
  eigenen Himmel/Rücken/Dekor.
- **Szenen-Freischaltung:** überall nach dem Pfadzustand (`lib/path.js: stationStates`/
  `PLAYABLE_STATES`) – auf der Reise wie im Üben-Tab (`lib/situations.js`). Eine eigene
  Vokabel-/Grammatik-Sperre gibt es nicht mehr; `lib/dialog.js: dialogRequirements`
  leitet den Grammatik-Bedarf aus den Antwortsätzen ab, und `data/path.test.js`
  sichert damit, dass diese Grammatik im Pfad VOR der Szene liegt.
- **Fehler haben Folgen (Stufe 6):** Im Kapitel kommen falsch beantwortete Schritte am
  Ende als „Nochmal“-Block (höchstens 3, `lib/chapters.js: chapterFlow*`). Eine Szene
  gilt erst ab 2/3 beim ersten Versuch richtiger Antworten als gemeistert
  (`sceneMastered`) – erst dann `completeDialog` und damit `talkGate`. Gespeicherte
  Abschlüsse bleiben gültig. Szenen-Stufen: Hören (`listenQuestion`, bucht nichts) →
  Skript → Frei; das freie Gespräch steht zusätzlich als optionaler Talk-Knoten auf
  der Reise (blockiert nie, `migration.test.js` sichert Bestandsnutzer ab).
- **Freies Gespräch** (`screens/talk.jsx`, Didaktik: `DIDAKTIK.md` „Gesprächs-Treppe"):
  Zu jeder Szene gibt es ein KI-gespieltes Gegenstück (`data/talks.js`). Es öffnet
  erst, wenn die Szene gemeistert ist (`lib/talk.js: talkGate`) und ein eigener
  Anthropic-Key hinterlegt ist. Ablauf als Zustandsmaschine
  `intro → speaking → listening → thinking → … → ending → debrief`; das Mikrofon
  öffnet von selbst, weil `speak()` erst auflöst, wenn der Satz zu Ende ist.
  Der System-Prompt begrenzt den Gesprächspartner auf den gelernten Wortschatz
  (`learnedVocabList`) und wird pro Gespräch **einmal** gebaut – sonst greift das
  Prompt-Caching nicht. Harte Grenzen: `talk.maxTurns` (Zug-Deckel, danach höfliche
  Verabschiedung) und `max_tokens` je Zug. Ohne Key/Netz bleibt alles beim Alten.
  **Achtung Zustands-Falle:** Die async-Abläufe lesen den Verlauf über `turnsRef`,
  nicht über den `turns`-State – dessen Wert ist in der Render-Schließung veraltet,
  und die Nachbesprechung bekäme ein unvollständiges Protokoll.
- **Aufwärmen vor der Szene** (`SceneWarmup` in `screens/players.jsx`): Zwischen
  Intro und Szene liegt eine Phase, die die Antwortsätze zeigt (hören, Wörter
  antippen) und danach einmal abfragt. Sie ist zugleich die Festigungs-Bremse –
  in die Szene kommt nur, wer jeden Satz erkannt hat; Falsches wandert ans Ende
  der Warteschlange statt zu blockieren. Die Sätze kommen aus
  `lib/dialog.js: phrasesFromTurns(turns)` – bewusst aus den WIRKLICH gespielten
  Zügen, weil Wiederholungs-Knoten ihre Züge beim Start zusammenwürfeln.
- **Sanfter erster Durchgang eines freien Gesprächs:** `buildTalkSystem` kennt
  zwei Schalter. Beim ersten Mal (`!alreadyDone`) läuft das Gespräch geradlinig
  (`withComplication: false`) und der Partner legt jedem Zug Antwort-Vorschläge
  bei (`guided`, steuerbar über `settings.talkGuide`). Die Vorschläge stecken in
  DERSELBEN Antwort statt in einem zweiten Aufruf – sonst würde jeder Zug doppelt
  kosten und länger dauern.
- **Grammatik im Gespräch** (zwei Richtungen): `grammarTalk(topic)` baut aus einem
  Grammatik-Thema ein Small-Talk-Gespräch, dessen System-Prompt die Struktur
  immer wieder provoziert (Üben-Tab → „Grammatik sprechen"). Seit Stufe 6 wird es
  gespeichert: `gt-<themaId>` in `completedTalks` (Bonus nur beim ersten Mal, ohne
  Tages-Journal-Zähler) und als Bewertung 4/2 der Karte `g:<themaId>`. Umgekehrt bekommt
  die Nachbesprechung die gelernten Themen mit und darf jede Korrektur einem
  davon zuordnen (`grammatik`-Feld) – die App zeigt dann die Regel dahinter.
  Erfundene IDs werden verworfen, statt eine falsche Regel anzuzeigen.
- **Gesprächs-Wendungen im SRS:** Die Nachbesprechung bietet 1–2 Wendungen zum
  Übernehmen an (`useProgress: addPhrase` → `progress.extraPhrases` + sofort
  eingeplante SRS-Karte). Alle Stapel/Zähler ziehen ihre Item-Liste aus
  `lib/learned.js: learnedItems` – eine Quelle, damit „fällig" überall gleich zählt.
- **Satzkarten** (Stufe 7, `data/sentences.js`, `lib/sentences.js`): Mit dem Abschluss
  ihrer Station (Szene, Kapitel) werden Kernsätze zu SRS-Karten `s:<id>`. `TabiApp` plant
  sie in einem EIGENEN `scheduleNew`-Aufruf ein (`sentencesToSchedule`; eigene Staffel
  `NEW_PER_DAY` = 8 pro Tag ab morgen, Kern `useProgress: scheduleNewPatch`) – Bestands-
  nutzer mit vielen erledigten Stationen bekommen keinen Fällig-Berg; geschrieben wird nur
  bei wirklich ungeplanten Schlüsseln. Erst eingeplante Satzkarten stehen in
  `learnedItems`. Ist derselbe Satz schon als übernommene Wendung (`extraPhrases` mit
  eigener Karte) im Plan, gibt es keine Satzkarte dazu. In der Wiederholung haben sie die
  höchste Klasse (`'sentence'`); abgefragt werden sie über `components/SentenceCard.jsx`.
- **Die eine Wiederholung:** Jeder Wiederholen-Knopf (Heute-Kopf der Reise und der
  Wiederholen-Knopf im Üben-Tab) ruft `TabiApp: startReview`
  → Üben-Tab mit `initialMode: 'review'` → `SRSQuiz` im Modus `'due'`. Das Deck baut
  `lib/reviewPlan.js: todayDeck`, gedeckelt auf den Rest des Tagesumfangs
  (`sessionLimit`) plus heute vergessene, wieder fällige Karten; angezeigt wird überall `reviewSummary(...).today`.
  `settings.standardReview` wird nicht mehr gelesen (bleibt gespeichert). `reviewCard`
  schreibt zusätzlich `lr` (Tag der letzten Bewertung) – daran zählt der Tagesumfang,
  und zwar bei jeder Bewertung einer fälligen Karte, egal wo (auch `CardPractice`,
  `MixQuiz`, Fleiß). Die Fertig-Karte im Üben-Menü startet mit „N weitere“ den Modus
  `'reviewMore'` (dieselbe Sitzung, bei leerem Tagesdeck gleich mit `MORE_CARDS` Nachschub).
- **Wiedereinstieg** (Didaktik: `DIDAKTIK.md`): `TabiApp` prüft bei jedem neuen
  Snapshot `lib/comeback.js: comebackState(...).startNeeded` und ruft dann
  `startComeback` (schreibt `comebackAt` = heute, einmal). Solange `pending`, zeigt
  die Reise `components/reise/WelcomeBack.jsx` statt des Tageskopfs; der nächste
  Schritt kommt aus `nextComebackStep`. Die Karten laufen im Üben-Tab
  (`startReview('comeback')` → `SRSQuiz comeback`) und gelten als erledigt, sobald
  `reviewPlan.comebackOpenDeck` leer ist (Kartenzahl der Stufe und Kana-Grenze über den
  Ablauf gezählt, per `lr`); der Kurz-Test über `etappeStatusAt` (übersteht einen
  Neustart), Rückblick/Szene über `markComebackStep` in `comebackMemo` (ebenfalls neustartfest).
  Die Ablauf-Daten rechnet die Reise in einem `useMemo`. „Fertig“ ruft
  `finishComeback(backlogKeys(progress))`. Halber Tagesumfang/halbes XP-Ziel in der
  Wiedereinstiegswoche über `effectiveDailyLimit`/`effectiveGoal`.
- **Kapitel-Sterne:** `lib/chapters.js` berechnet Sterne aus dem SRS-Stand der
  Kapitel-Vokabeln; Höchststand wird via `bumpChapterStars` (useProgress) gehalten. Sind die
  Wörter lange überfällig, bleiben die Sterne stehen, werden aber blass gezeichnet
  (`chapterStarsFaded`, `<Stars faded>` auf Karte, Stations-Sheet und Gipfel-Rückschau).

---

## 4. Audio & Sprache

### Sprachausgabe: Studio-MP3s zuerst, System-TTS als Fallback
`speak(text)` in `lib/speech.js` schaut zuerst in `public/audio/manifest.json`
(Text → MP3-Dateiname) und spielt das vorgenerierte Studio-Audio (Google Cloud
TTS, Stimme `ja-JP-Neural2-B`). Nur wenn kein Eintrag/keine Datei existiert,
springt die System-TTS ein (ja-JP-Stimme; Desktop ohne ja-Stimme spricht bewusst
nicht und zeigt einen Installations-Hinweis).

**Service-Worker-Strategie (Juli 2026 gehärtet):** `audio/manifest.json` ist
bewusst **NICHT im Precache** (`globIgnores`), sondern `NetworkFirst` – ein
precachtes Manifest wäre an den SW-Stand des Geräts gepinnt und zeigte nach
einer Audio-Regenerierung auf gelöschte Dateinamen → 404 → System-TTS für jedes
Wort (so passiert bei der Raten-Umstellung). Die MP3s selbst sind `CacheFirst`
(einmal gehört = offline verfügbar). Details/Fallstricke: `vite.config.js`.

Transformations-Helfer, damit TTS nie raten muss:
- `itemReading(item)` löst Wort-/Kapitel-Kanji zur geprüften Kana-Lesung auf
  (verhindert Fehllesungen mehrdeutiger Kanji wie 上/月).
- `speakTokens(tokens)` baut Sätze aus Token-Lesungen (nur reine Kana-Lesungen;
  Romaji-Anzeigelesungen wie は→„wa" bleiben außen vor).
- `BuildStep.sayTile` spricht Partikel-Sonderlesungen (は→わ, へ→え).

### Generierung: `npm run audio` (`scripts/generate-audio.mjs`)
Sammelt in `collectTexts()` **jeden** Text, den die App über `speak()` ausgeben
kann – mit exakt denselben Transformationen wie die Sprechstellen. Neue
Sprechstellen mit neuen Text-Transformationen ⇒ im Collector nachziehen!
Seit Stufe 8 auch die Wörter der Kana-Lektionen (`words`, Zitierform) und die
Beispielwörter der hx1-Erklärkarten (`cards[].examples`).
Dateiname = SHA1-Hash aus `Stimme|Rate|Text` ⇒ inkrementell (vorhandene Dateien
werden übersprungen), Stimm-/Raten-Wechsel invalidiert automatisch.
`--check` (offline, im Pre-Commit-Hook `.githooks/pre-commit`) erzwingt, dass
Texte und Audio nie auseinanderlaufen. Key: `GOOGLE_TTS_API_KEY` in `.env.local`.

**Zwei Sprechraten (wichtig):** Zitierformen (einzelne Wörter, Kana,
Satzbau-Kacheln, Kapitel-Vokabeln) werden mit Rate **0.8** generiert, Sätze mit
**1**. Grund: Bei Normaltempo entstimmlicht die (korrekte, natürliche)
Tokyo-Aussprache i/u zwischen stimmlosen Konsonanten – ひと klang wie „Sto",
した wie „schta". Bei 0.8 spricht Neural2 den Vokal wieder hörbar; in Sätzen
bleibt die natürliche Entstimmlichung absichtlich erhalten. (Empirisch geprüft
per Autokorrelations-Messung der ersten Mora; Details im Kopfkommentar des
Skripts. Einzelfälle wie ひとつ entstimmlichen selbst bei 0.7 – das ist dann
schlicht die richtige Aussprache.)

### Drei Wege zur Stimme – und warum freie Sätze anders laufen
`speak(text)` probiert der Reihe nach:
1. **Studio-MP3** aus dem Manifest (feste Texte, s. o.),
2. **Google Cloud TTS zur Laufzeit** (`lib/ttsCloud.js`) – nur wenn ein eigener
   Google-Key hinterlegt ist; gleiche Stimme und Rate wie die MP3s, Ergebnis
   landet im Cache `tabi-audio-dyn` (zweites Hören ist gratis und offline),
3. **System-TTS** als Auffangnetz.

**Freie Gespräche sind bewusst NICHT im Audio-Collector.** Ihre Sätze entstehen
erst zur Laufzeit; ein einzelner fester Text darin (`FALLBACK_CLOSING` in
`lib/talk.js`) bliebe sonst der einzige mit Studio-MP3 und würde mitten im
Gespräch die Stimme wechseln. Innerhalb eines Gesprächs kommt darum **immer**
dieselbe Quelle zum Zug (Cloud-Stimme mit Key, sonst System-TTS). Deshalb
schlägt `npm run audio --check` hier auch nicht an – das ist Absicht, kein Loch.

`speak()` gibt ein **Versprechen** zurück, das auflöst, wenn der Satz zu Ende
gesprochen ist *oder* feststeht, dass er nicht gesprochen werden kann (keine
Stimme, Autoplay blockiert, Datei kaputt). Darauf baut der Mikro-Autostart im
freien Gespräch. Es darf nie eines hängen bleiben, sonst wartet das Gespräch
ewig – jeder Fehlerpfad ruft `finish(seq)`. `onSpeechState` meldet zusätzlich
'start'/'end' für die Mundbewegung des Avatars.

### Spracheingabe & KI (Rollenspiel + freies Gespräch)
- `lib/listen.js`: Web Speech API (`ja-JP`). `matchSpoken` normalisiert
  (Kanji→Kana-Map, Katakana→Hiragana) und vergleicht per Bigramm-Ähnlichkeit;
  Treffer nur bei klarem Abstand zur zweitbesten Option – sonst `null`.
  Im freien Gespräch gibt es keine Optionen: dort zählt der erkannte Text roh.
- `lib/claude.js` + `lib/apiKey.js`: BYOK, Anthropic `claude-haiku-4-5` (schnell –
  im Gespräch zählt die Antwortzeit), Key nur in `localStorage`, nie in Firestore.
  `chatTurn` führt Mehrzug-Gespräche (komplette Historie, System-Prompt mit
  `cache_control` → ab dem zweiten Zug kostet er ein Zehntel). `judgeAnswer`
  bewertet frei gesprochene Antworten in den Szenen sinngemäß und liefert dabei
  eine natürlichere Formulierung (`better`) – der eigentliche Lernwert.
  `parseJson` ist die Sollbruchstelle: Modell-JSON kommt oft in Code-Zäunen oder
  mit Vorrede; was nicht sicher lesbar ist, ergibt `null` und der Aufrufer weicht
  auf sein Standardverhalten aus. Ohne Key/Netz bleibt überall alles wie bisher.

---

## 5. Inhalte ergänzen (Schemata)

Jeder Datentyp lebt in genau einer `data/`-Datei. Neue Inhalte = dort eintragen.
`scripts/audit-examples.mjs` prüft Beispielsätze auf Vorwärts-Referenzen.

- **Kana-Lektion:** automatisch aus `HIRA_ROWS`/`KATA_ROWS` (Gojūon-Zeilen) gebaut.
- **Wort-Block** (`data/words.js` → `WORD_BLOCKS`): `{ id, theme(Emoji), title, words:[{ kanji, kana, romaji, de, ex:{ jp, kana, de, tokens:[{t,r,de,b}] } }] }`. Token ohne `de` (z. B. `。`) ist nicht antippbar.
- **Grammatik** (`data/grammar.js` → `GRAMMAR`): Ein neues Thema braucht ZWEI Stellen – den Eintrag selbst und eine Station in `data/path.js`; ohne die wird es nie gelehrt (`GRAMMAR_ORDER` leitet sich daraus ab). Mindestens vier `exercises` (per Test erzwungen), sonst wiederholt die SRS-Karte immer dasselbe. Beispiele brauchen `tokens` mit Kana-Lesung – daraus baut `npm run audio` die Sprachausgabe. `{ id, glyph, shortDe, face?, title, summary, body:[{h?,text}], examples:[{jp,kana,de,tokens}], exercises:[{q,a,options,hint}] }` (`shortDe` = deutsches Kurzlabel der Karte, ≤ 22 Zeichen, per Test; `face` = echtes Zeichen des Musters für den Karten-Knoten, wo `glyph` nur ein Symbol-Kanji ist). Reihenfolge der Freischaltung: `GRAMMAR_ORDER`.
- **Kapitel** (`data/chapters.js` → `CHAPTERS`): `{ id, title, emoji, steps:[…] }` (`emoji` = Name aus `components/ui.jsx: EMOJI` für den Meilenstein auf der Karte; `data/mapMeta.test.js` prüft, dass es ihn gibt – ebenso für Szenen). Step-`kind`: `story`, `intro` (neues Wort: `jp/reading/de`), `pic`/`pic_choice`/`audio`, `sign`, `trace`, `dialog`, `gap`, `tf`, `build`.
- **Kanji-Herkunft** (`data/kanjiOrigin.js`): je neuem Kanji `{ type, radical?, parts?:[{c,de}], note }`.
- **Dialog/Rollenspiel** (`data/dialogs.js` → `DIALOGS` + Lexikon `DIALOG_LEX`): Jeder Zug ist `{ npc, de, options, answer, answerDe, who?, emoji? }` (`who`/`emoji` nur, wenn in einer Szene mehrere sprechen, wie in d12). Neue Wörter brauchen einen Eintrag in `DIALOG_LEX` und, wenn sie mit Kanji erscheinen sollen, in `DIALOG_FURI`. `answerDe` ist die deutsche Bedeutung der ANTWORT (nicht der NPC-Zeile) – ohne sie kann das Aufwärmen nicht abfragen; ein Test erzwingt, dass sie überall steht. Deutsche Felder werden nie gesprochen, brauchen also kein Audio.
- **Freies Gespräch** (`data/talks.js` → `TALKS`): `{ id, sceneId, title, emoji, goalDe, persona, place, role, complication, goalCheck, maxTurns }`. `place`/`role` müssen in `components/avatar.jsx` (`PLACES`/`ROLES`) existieren; `sceneId` muss eine Szene aus `DIALOGS` sein (per Test geprüft). `complication` ist die geheime Wendung – sie wird der lernenden Person nie vorab gezeigt. Kein Audio nötig (alles zur Laufzeit erzeugt, s. §4).
- **Pfad-Station** (`data/path.js` → `PATH`): `{ world, sub, theme, etappe }` (Überschrift, passend zu `data/stages.js`; `theme` = Kulisse aus `SCENE_THEME_NAMES`, Pflicht) oder `{ type:'kana'|'word'|'grammar'|'chapter'|'dialog'|'goal'|'talk'|'check', id, optional? }`. Letzter Knoten jeder Etappe ist ihr Check (`check-<Etappe>`). IDs nie umbenennen/löschen (Lernstand); `data/path.test.js` prüft den ID-Schnappschuss, dass jeder Inhalt genau einmal vorkommt, jede Welt ein `theme` hat und die von einer Szene verlangte Grammatik (`dialogRequirements`) vor der Szene liegt, ebenso die eines Kapitels (Tabelle `NEEDS` im Test), und nie mehr als zwei Grammatik-Stationen aufeinander folgen. Umsortieren ist sicher: was vor den Stand rückt, wird `open` und zählt gegen nichts (`lib/path.js`); rückt etwas nach HINTEN, gehört es in `NO_ANCHOR`.
- **Satzkarte** (`data/sentences.js` → `SENTENCES`): `{ id, jp, kana, de, say?, tiles?, furi?, must?, hearOnly?, group?, source, station }` – nur ANHÄNGEN, die neue ID auch in `SHIPPED_IDS` (`data/sentences.test.js`) eintragen, nie eine ID ändern oder löschen. `jp` muss wörtlich aus der Quelle stammen und schon vertont sein (sonst schlägt der Test bzw. der Audio-Check an); neue Sätze mit neuem Text entweder in der Quelle anlegen oder als `source: { type: 'everyday' }`, danach `npm run audio` laufen lassen. Das Deutsch muss die Zeit festlegen („Wir sind zwei Personen.“ statt „Zwei Personen.“), weil でした sonst eine zweite richtige Lösung wäre.

Beim Einführen neuer Wörter/Kanji ggf. `KANJI_ORIGIN` und – falls in Story-Sätzen
verwendet – `STORY_TOKENS`/`DIALOG_LEX` ergänzen, damit Wörter antippbar bleiben.
**Nach jeder Inhalts-Änderung mit Sprechstellen: `npm run audio`** (s. §4) und
`public/audio` mit committen – der Pre-Commit-Hook prüft das.

---

## 6. Performance & Build

- **Code-Splitting:** Die fünf Screens werden in `TabiApp.jsx` per `React.lazy`
  geladen → jeder Tab ist ein eigener Chunk (kleiner Erst-Download). `players.jsx`
  hängt an `reise`.
- **Vendor-Chunks** (`vite.config.js` → `build.rollupOptions.output.manualChunks`):
  `firebase` und `react` jeweils in eigenen, langlebig cachebaren Chunks.
- **PWA:** `vite-plugin-pwa` (autoUpdate). `base` = `/Clausis-tabi/` für GitHub Pages.
- **Deployment:** Push auf `main` → GitHub Actions (`.github/workflows/deploy.yml`)
  läuft `npm install` (bewusst statt `npm ci` – package-lock.json kann hier
  mangels Node/npm nicht lokal neu generiert werden und gerät nach
  Dependency-Änderungen leicht außer Sync), `npm test` (blockierend), `npm run
  audit` (informativ, blockiert nicht), `npm run build` und veröffentlicht
  `dist/` nach GitHub Pages.
- **Tests:** Vitest (`vitest.config.js`, eigene schlanke Konfiguration getrennt von
  `vite.config.js`). Reine Logik-Tests neben der getesteten Datei (`*.test.js`),
  z. B. `useProgress.test.js` (SM-2-Algorithmus), `lib/srs.test.js`,
  `lib/talk.test.js` (Gesprächs-Gating + Prompt-Bau), `lib/claude.test.js`
  (JSON-Parser), `lib/learned.test.js`. Lokal mit `npm test`; läuft außerdem
  blockierend in der Deploy-Pipeline. Test-Umgebung ist `node` – Module, die beim
  Import `window`/`navigator` anfassen (z. B. `lib/speech.js`), dürfen darum nicht
  in Tests gezogen werden.

---

## 7. Konventionen

- **JSX nur in `.jsx`.** Dateien mit JSX (auch in `lib/`: `furigana.jsx`, `scene.jsx`)
  enden auf `.jsx`; reine Logik/Daten auf `.js`. (`<` als Vergleich ist in `.js` ok.)
- **Kein `import React`** nötig (automatische JSX-Runtime). Hooks einzeln importieren.
- **Farben/Font** immer über `theme.js` (`C`, `JP`), nicht inline wiederholen.
- **Kommentare deutsch**, dicht und erklärend (warum, nicht nur was) – wie im Bestand.
- **Workbox-`urlPattern`-Funktionen sind self-contained.** Sie werden als String
  in die generierte `sw.js` serialisiert – Variablen aus `vite.config.js` (z. B.
  `BASE`) existieren im Worker nicht und führen zu einem stillen `ReferenceError`
  (Route greift nie). Nur `url`/`request`-Parameter und `self.*` verwenden; nach
  Änderungen im `dist/sw.js` gegenprüfen.

### Lokales Verifizieren
Auf dem Windows-Rechner (`C:\clausis-tabi`) sind Node/npm vorhanden: vor dem Push
`npm test`, `npm run audit`, ggf. `npm run build` und bei Inhalts-Änderungen
`npm run audio` laufen lassen. **Nur in Umgebungen ohne Node/npm** (z. B. reine
Browser-Sessions) stattdessen statisch prüfen:
1. Import/Export-Konsistenz: jedes relative `import {X}` zeigt auf eine Datei, die `X`
   exportiert (default-/lazy-Importe → default-Export vorhanden).
2. Kein Symbol „benutzt aber nicht importiert"; keine doppelten Top-Level-Deklarationen.
3. Jeder React-Hook importiert; kein JSX-Tag in `.js`; jeder `<Komponente>`-Tag
   importiert oder lokal definiert.
Endgültige Bestätigung liefert dann CI beim Push (`npm test` + `npm run build`).
