import { useState, useEffect, lazy, Suspense } from 'react'
import { useAuth } from './AuthGate.jsx'
import { useProgress, getSettings, localDate } from './useProgress.js'
import { ProgressCtx } from './state/ProgressContext.js'
import { NavCtx, navTarget } from './state/NavContext.js'
import { C, JP } from './theme.js'
import { TabBar } from './components/ui.jsx'
import { completedKanaList } from './lib/kanaStats.js'
import { learnedWordKanji } from './data/words.js'
import { comebackState } from './lib/comeback.js'
import { sentencesToSchedule } from './lib/sentences.js'
import { completeStages } from './lib/stageCheck.js'

// Die drei Tab-Screens und die Einstellungen werden lazy geladen → jeder ist ein
// eigener Code-Chunk (kleinerer Erst-Download, schnellerer Start). Aufbau-Doku:
// ARCHITECTURE.md. Tabs: 旅 Reise · 練習 Üben · 帳 Mein Japanisch (components/ui.jsx: JA_TABS).
const ReiseScreen = lazy(() => import('./screens/reise.jsx'))
const UebenScreen = lazy(() => import('./screens/ueben.jsx'))
const MeinJapanischScreen = lazy(() => import('./screens/meinjapanisch.jsx'))
const SettingsScreen = lazy(() => import('./screens/settings.jsx'))

function ScreenFallback() {
  return <div style={{ padding: 40, textAlign: 'center', color: C.textMuted, fontSize: 13 }}>Lädt…</div>
}

export default function TabiApp() {
  const [tab, setTab] = useState('reise')
  const [prevTab, setPrevTab] = useState('reise')   // Rücksprung aus den Einstellungen
  const [uebenMode, setUebenMode] = useState(null)  // gewünschter Übungsmodus beim Tab-Wechsel
  const [reiseAction, setReiseAction] = useState(null) // einmalige Aktion für die Reise (NextStep)
  const { user, recheckAccess } = useAuth()
  const { progress, loading, saveError, awardXp, completeLesson, completeWordBlock, completeGrammar, completeChapter, completeDialog, completeTalk, addPhrase, reviewCard, scheduleNew, saveNote, saveSettings, bumpChapterStars, startComeback, finishComeback, saveQuickTest, markComebackStep, saveCheck, initSetting, reset } = useProgress(user?.uid, 'ja', { onDenied: recheckAccess })
  const settings = getSettings(progress)

  // Neu gelernte Kana/Wörter in den Wiederholungsplan einplanen (und bereits
  // gelernte, aber noch ungeplante migrieren). Hält die „fällig"-Zahl sinnvoll.
  useEffect(() => {
    const learned = [
      ...completedKanaList(progress.completedLessons || []),
      ...learnedWordKanji(progress.completedWordBlocks || []),
    ]
    scheduleNew(learned)
  }, [progress.completedLessons, progress.completedWordBlocks, progress.srs])

  // Satzkarten (s:<id>, lib/sentences.js) der erledigten Szenen und Kapitel einplanen –
  // in einem EIGENEN scheduleNew-Aufruf, damit sie ihre eigene Staffel bekommen (8 pro
  // Tag ab morgen, useProgress: scheduleNew). Wer schon viele Stationen erledigt hat,
  // bekommt so keinen Fällig-Berg. Geschrieben wird nur, wenn es wirklich ungeplante
  // Schlüssel gibt; danach ändert sich progress.srs, der Effekt läuft noch einmal und
  // findet nichts mehr (keine Schreib-Schleife).
  useEffect(() => {
    const fresh = sentencesToSchedule(progress)
    if (fresh.length) scheduleNew(fresh)
  }, [progress.completedDialogs, progress.completedChapters, progress.extraPhrases, progress.srs])

  // Rückkehr nach ≥ 4 Tagen Pause erkennen und den Tag merken (lib/comeback.js).
  // startComeback schreibt erst, wenn ein echter Snapshot da ist, und nur einmal am Tag.
  useEffect(() => {
    if (comebackState(progress, localDate()).startNeeded) startComeback()
  }, [progress.xpByDate, progress.lastActive, progress.comebackAt])

  // Einmalig beim ersten Start mit Etappen-Checks (Stufe 11): Etappen, die schon fertig
  // sind, behalten ihren Stempel ohne Check (settings.stampedAtLaunch, lib/stageCheck.js).
  // initSetting schreibt nur, wenn das Feld fehlt und der Server-Stand bekannt ist.
  useEffect(() => {
    if (!loading && progress.settings?.stampedAtLaunch === undefined) initSetting('stampedAtLaunch', completeStages)
  }, [loading, progress]) // eslint-disable-line

  // Die eine Wiederholung lebt an einem Ort (Üben). Jeder Wiederholen-Knopf der
  // App (Heute-Kopf der Reise, Üben) startet dieselbe gedeckelte, priorisierte
  // Sitzung (lib/reviewPlan.js). settings.standardReview wird nicht mehr gelesen.
  // mode 'comeback' = die Auffrischungs-Karten des Willkommens-Ablaufs.
  const startReview = (mode = 'review') => { setUebenMode(mode); setTab('ueben') }

  // Nächster Schritt aus einem Abschluss-Bildschirm (<NextStep>, components/JourneyNext.jsx):
  // führt eine Aktion aus lib/today.js: nextAction aus – an EINER Stelle für alle Abschlüsse.
  //   'review'                              → Üben-Tab, die eine Wiederholung
  //   'comeback' · 'next' · 'practice' · 'talk' · 'check' → Reise-Tab; ReiseScreen führt sie dort aus
  //                                           wie den Klick im Heute-Kopf (initialAction)
  //   'rest'                                → nichts (kein Ziel; Regel: state/NavContext.js)
  // Ein offenes Vollbild-Overlay schließt sich dabei: beim Tab-Wechsel durch das Neu-
  // Einhängen des Screens, im selben Tab durch den Effekt von initialAction/initialMode.
  const go = a => {
    const target = navTarget(a)
    if (target === 'ueben') startReview()
    else if (target === 'reise') { setReiseAction(a); setTab('reise') }
  }

  // Einstellungen öffnen/schließen (merkt sich den vorherigen Tab für den Rücksprung).
  const openSettings = () => { setPrevTab(tab); setTab('einstellungen') }

  const screens = {
    reise: <ReiseScreen onReview={() => startReview()} onComebackCards={() => startReview('comeback')}
      initialAction={reiseAction} onConsumeInitial={() => setReiseAction(null)} />,
    ueben: <UebenScreen initialMode={uebenMode} onConsumeInitial={() => setUebenMode(null)} onJourney={() => setTab('reise')} />,
    meinjapanisch: <MeinJapanischScreen />,
    einstellungen: <SettingsScreen onClose={() => setTab(prevTab)} />,
  }

  return (
    <ProgressCtx.Provider value={{ progress, settings, loading, awardXp, completeLesson, completeWordBlock, completeGrammar, completeChapter, completeDialog, completeTalk, addPhrase, reviewCard, scheduleNew, saveNote, saveSettings, bumpChapterStars, startComeback, finishComeback, saveQuickTest, markComebackStep, saveCheck, reset }}>
    <NavCtx.Provider value={{ go }}>
    <div className="app-shell" style={{
      maxWidth: 480, margin: '0 auto', height: '100vh',
      display: 'flex', flexDirection: 'column', position: 'relative',
    }}>
      {/* Header — Tagebuch-Titelkopf mit Hanko-Siegel */}
      <div style={{
        padding: '13px 16px 11px',
        background: 'rgba(252,250,245,0.88)',
        backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
        borderBottom: `1px solid ${C.washiDark}`,
        boxShadow: '0 8px 20px -18px rgba(33,31,27,0.55)',
        display: 'flex', alignItems: 'center', gap: 11,
        flexShrink: 0, position: 'relative', zIndex: 10,
      }}>
        <div className="hanko-in" style={{
          width: 34, height: 34, background: C.shu, borderRadius: 9,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 19, fontFamily: JP, color: '#fff', fontWeight: 600, lineHeight: 1,
          boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.22), inset 0 -2px 5px rgba(120,20,10,0.32), 0 2px 6px rgba(218,74,56,0.34)',
        }}>旅</div>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, fontFamily: JP, color: C.sumi, lineHeight: 1, letterSpacing: 0.4 }}>Tabi</div>
          <div style={{ fontSize: 10, color: C.textMuted, lineHeight: 1.3, marginTop: 3, letterSpacing: 0.3 }}>旅 · Japanisch für Reisende</div>
        </div>
        {/* Rechts nur noch ⚙: Level steht in „Mein Japanisch → Statistik“, Abmelden
            unter Einstellungen → Konto. 40 px Tippfläche (der Kopf wächst nur um 6 px). */}
        <button onClick={openSettings} title="Einstellungen" aria-label="Einstellungen"
          style={{
            marginLeft: 'auto',
            background: tab === 'einstellungen' ? `${C.indigo}12` : 'none',
            border: `1px solid ${C.washiDark}`, borderRadius: 999,
            width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 18, color: tab === 'einstellungen' ? C.indigo : C.textMuted, cursor: 'pointer', lineHeight: 1,
          }}>
          ⚙
        </button>
      </div>

      {/* Speicherfehler-Banner: echte Schreibfehler (nicht bloß offline, das fängt
          der lokale Cache ab) sichtbar machen statt Fortschritt still zu verlieren. */}
      {saveError && (
        <div style={{
          padding: '8px 16px', background: `${C.shu}14`, borderBottom: `1px solid ${C.shu}40`,
          fontSize: 12, color: C.shu, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <span>⚠ Speichern fehlgeschlagen – Fortschritt wird lokal gehalten, bitte Verbindung prüfen.</span>
        </div>
      )}

      {/* Scrollable content. Lade-Tor wie in NepaliApp: solange der Lernstand noch
          nicht da ist (`loading` aus useProgress), steht statt des Screens der Platzhalter –
          kein Screen rechnet mit dem leeren Standard, und das Auto-Scroll der Reise zur
          nächsten Station läuft erst mit dem echten Lernstand. Kopfzeile und TabBar bleiben. */}
      <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 80 }}>
        {loading ? <ScreenFallback /> : (
          <div key={tab} className="screen-enter">
            <Suspense fallback={<ScreenFallback />}>
              {screens[tab]}
            </Suspense>
          </div>
        )}
      </div>

      <TabBar active={tab} setActive={setTab} />
    </div>
    </NavCtx.Provider>
    </ProgressCtx.Provider>
  )
}
