import { useContext, useState } from 'react'
import { C, JP } from '../theme.js'
import { ProgressCtx } from '../state/ProgressContext.js'
import { SPEECH_INPUT_SUPPORTED } from '../lib/listen.js'
import { getApiKey, setApiKey, getTtsKey, setTtsKey } from '../lib/apiKey.js'
import { pingApiKey } from '../lib/claude.js'
import { pingTtsKey } from '../lib/ttsCloud.js'
import { Card, Btn } from '../components/ui.jsx'
import { useAuth } from '../AuthGate.jsx'
import { useLang } from '../LangGate.jsx'
import { LANGS } from '../lib/lang.js'
import { DAILY_SIZES, dailySizeOf } from '../lib/reviewPlan.js'
import AdminUsers from './adminUsers.jsx'

// ─── Einstellungen ───────────────────────────────────────────────────────────

// Zahlen-Einsteller (− Wert +) für einen Parameter.
function NumberSetting({ label, hint, value, min, max, step, suffix, onChange }) {
  const StepBtn = ({ dir, disabled }) => (
    <button onClick={() => onChange(Math.min(max, Math.max(min, value + dir * step)))} disabled={disabled}
      style={{
        width: 34, height: 34, borderRadius: 9, border: `1.5px solid ${C.washiDark}`,
        background: disabled ? C.washi : '#fff', color: disabled ? C.washiDark : C.indigo,
        fontSize: 20, fontWeight: 700, lineHeight: 1, cursor: disabled ? 'default' : 'pointer',
      }}>{dir < 0 ? '−' : '+'}</button>
  )
  return (
    <Card style={{ marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <div>
        <div style={{ fontWeight: 600, fontSize: 14, color: C.sumi }}>{label}</div>
        {hint && <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>{hint}</div>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <StepBtn dir={-1} disabled={value <= min} />
        <span style={{ minWidth: 48, textAlign: 'center', fontWeight: 700, fontSize: 16, color: C.indigo }}>{value}{suffix || ''}</span>
        <StepBtn dir={1} disabled={value >= max} />
      </div>
    </Card>
  )
}

// Ein gerätelokal gespeicherter API-Key (Eingabe, Testen, Entfernen). Wird für
// zwei unabhängige Dienste genutzt (Anthropic, Google TTS) – daher als eine
// Komponente mit hineingereichten Lese-/Schreib-/Prüf-Funktionen.
//
// Zwei Dinge, die hier absichtlich so sind:
//  • Geprüft wird immer der GESPEICHERTE Key – genau der, den die App später
//    benutzt. Das Eingabefeld ist ein Passwort-Feld und kann vom Passwort-
//    Manager mit etwas anderem befüllt worden sein; ein Test darauf hätte
//    „ungültig" gemeldet, obwohl der hinterlegte Key funktioniert.
//  • Schlägt der Test fehl, wird die Meldung des Dienstes gezeigt statt eines
//    pauschalen „ungültig". Bei Google steht dort z. B., dass die API im
//    Projekt nicht aktiviert oder der Key auf andere Referrer beschränkt ist –
//    ohne diesen Text sucht man endlos am falschen Ende.
function KeySetting({ intro, placeholder, read, write, ping, okHint }) {
  const [value, setValue] = useState(() => read())
  const [status, setStatus] = useState(read() ? 'saved' : 'empty')
  const [error, setError] = useState('')

  const saved = read()
  const unsaved = value.trim() !== (saved || '')

  const save = () => { write(value.trim()); setError(''); setStatus(value.trim() ? 'saved' : 'empty') }
  const clear = () => { write(''); setValue(''); setError(''); setStatus('empty') }
  const test = async () => {
    if (!saved || status === 'testing') return
    setStatus('testing'); setError('')
    const res = await ping(saved)
    setStatus(res?.ok ? 'ok' : 'invalid')
    setError(res?.ok ? '' : (res?.message || ''))
  }

  return (
    <Card style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 10, lineHeight: 1.5 }}>{intro}</div>
      <input
        type="password" value={value} onChange={e => { setValue(e.target.value); setError(''); setStatus('empty') }}
        placeholder={placeholder} autoCapitalize="none" autoCorrect="off" spellCheck={false}
        autoComplete="off" data-lpignore="true" data-1p-ignore=""
        style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', fontSize: 14, borderRadius: 8, border: `1.5px solid ${C.washiDark}`, marginBottom: 8 }} />
      <div style={{ display: 'flex', gap: 8 }}>
        <Btn onClick={save} style={{ flex: 1 }}>Speichern</Btn>
        <Btn onClick={test} variant="ghost" style={{ flex: 1, opacity: saved ? 1 : 0.5 }}>
          {status === 'testing' ? 'Prüfe …' : 'Testen'}
        </Btn>
        {saved && <Btn onClick={clear} variant="ghost" style={{ flex: 1 }}>Entfernen</Btn>}
      </div>
      {unsaved && value.trim() && (
        <div style={{ fontSize: 12, color: C.textMuted, marginTop: 8 }}>Erst speichern – getestet wird immer der gespeicherte Key.</div>
      )}
      {status === 'ok' && <div style={{ fontSize: 12, color: C.matcha, marginTop: 8 }}>✓ {okHint || 'Key funktioniert.'}</div>}
      {status === 'invalid' && (
        <div style={{ fontSize: 12, color: C.shu, marginTop: 8, lineHeight: 1.5 }}>
          ✗ {error || 'Key ungültig oder keine Verbindung.'}
        </div>
      )}
      {status === 'saved' && <div style={{ fontSize: 12, color: C.textMuted, marginTop: 8 }}>Gespeichert (nur auf diesem Gerät).</div>}
    </Card>
  )
}


// Gruppen-Überschrift (Lernen · Gespräch & KI · Konto).
function GroupHead({ children, first }) {
  return (
    <h3 style={{ fontSize: 13, fontWeight: 700, color: C.indigo, letterSpacing: 0.5, margin: first ? '0 0 10px' : '26px 0 10px', paddingBottom: 6, borderBottom: `1px solid ${C.washiDark}` }}>
      {children}
    </h3>
  )
}
// Kleine Abschnitts-Zeile innerhalb einer Gruppe.
function SubHead({ children }) {
  return <div style={{ fontSize: 11, fontWeight: 700, color: C.textMuted, letterSpacing: 0.5, margin: '4px 0 8px' }}>{children}</div>
}

// Eine Reihe gleichrangiger Auswahl-Knöpfe ([wert, beschriftung]) – die Form aller
// Umschalter dieser Seite.
function ChoiceRow({ options, value, onPick, fontSize = 14 }) {
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      {options.map(([val, lbl]) => {
        const on = value === val
        return (
          <button key={String(val)} onClick={() => onPick(val)} aria-pressed={on}
            style={{
              flex: 1, padding: '12px 6px', borderRadius: 10, cursor: 'pointer', fontSize, fontWeight: 600,
              border: `2px solid ${on ? C.indigo : C.washiDark}`,
              background: on ? `${C.indigo}12` : '#fff', color: on ? C.indigo : C.sumi,
            }}>{lbl}</button>
        )
      })}
    </div>
  )
}

// Tagesumfang der Wiederholung (settings.dailySize, lib/reviewPlan.js). Ersetzt die
// Zahlenfelder Tagesziel/Rundengröße/Fleiß-Größe als sichtbare Einstellung: alle
// Wiederholen-Knöpfe starten dieselbe Sitzung, gedeckelt auf diesen Umfang.
// Speichert über saveSettings({ dailySize }) – eine Einstellung, kein Lernstand.
// Ohne Hooks – damit der Test die Knöpfe direkt aufrufen kann.
export function DailySizePicker({ settings, saveSettings }) {
  const cur = dailySizeOf(settings)
  return (
    <div data-testid="daily-size" style={{ display: 'flex', gap: 8 }}>
      {[['klein', 'Klein'], ['mittel', 'Mittel'], ['gross', 'Groß']].map(([id, lbl]) => {
        const on = cur === id
        return (
          <button key={id} data-size={id} onClick={() => saveSettings({ dailySize: id })} aria-pressed={on}
            style={{
              flex: 1, padding: '10px 8px', minHeight: 44, borderRadius: 10, cursor: 'pointer', fontSize: 14, fontWeight: 600,
              border: `2px solid ${on ? C.indigo : C.washiDark}`,
              background: on ? `${C.indigo}12` : '#fff', color: on ? C.indigo : C.sumi,
            }}>
            {lbl}
            <span style={{ display: 'block', fontSize: 11, fontWeight: 400, color: C.textMuted, marginTop: 2 }}>{DAILY_SIZES[id]} Karten</span>
          </button>
        )
      })}
    </div>
  )
}

// Drei Gruppen: Lernen · Gespräch & KI · Konto. Abmelden (früher im Header) und
// „Fortschritt zurücksetzen“ (früher im Fortschritt-Tab) stehen unter Konto.
// settings.standardReview, roundSize und freeSize werden nicht mehr angeboten, bleiben
// aber gespeichert und intern gültig (SETTINGS_DEFAULTS in useProgress.js).
export default function SettingsScreen({ onClose }) {
  const { settings, saveSettings, reset } = useContext(ProgressCtx)
  const set = (patch) => saveSettings(patch)
  const { user, logout, isAdmin } = useAuth()
  const { lang, setLang, langs } = useLang()
  const otherLangs = langs.filter(id => id !== lang)
  const [more, setMore] = useState(false) // Tagesziel (XP) unter Lernen aufgeklappt?

  // Unverändert aus dem früheren Fortschritt-Tab: Sicherheitsabfrage, dann reset()
  // (useProgress: volles Überschreiben, Einstellungen bleiben).
  const handleReset = () => {
    if (window.confirm('Wirklich den gesamten Fortschritt auf 0 zurücksetzen? Das kann nicht rückgängig gemacht werden.')) reset()
  }

  return (
    <div style={{ padding: '16px 16px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
        <button onClick={onClose} aria-label="Zurück" style={{ background: 'none', border: 'none', fontSize: 20, color: C.textMuted, cursor: 'pointer', lineHeight: 1 }}>←</button>
        <h2 style={{ fontSize: 20, fontFamily: JP, color: C.indigo, margin: 0 }}>Einstellungen</h2>
      </div>

      {/* ── Lernen ── */}
      <GroupHead first>Lernen</GroupHead>
      <SubHead>TAGESUMFANG DER WIEDERHOLUNG</SubHead>
      <Card style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 10 }}>
          Wie viele fällige Karten „Wiederholen“ am Tag bringt. Die wichtigsten kommen zuerst, der Rest wartet bis morgen.
        </div>
        <DailySizePicker settings={settings} saveSettings={saveSettings} />
      </Card>
      {/* Tagesziel XP wird weiter gelesen (Statistik in „Mein Japanisch“, und solange
          kein dailySize gewählt ist, leitet lib/reviewPlan.js den Umfang daraus ab).
          Eingeklappt direkt unter dem Tagesumfang, zu dem es inhaltlich gehört. */}
      <button onClick={() => setMore(m => !m)} aria-expanded={more}
        style={{ background: 'none', border: 'none', color: C.indigo, fontSize: 13, fontWeight: 600, cursor: 'pointer', padding: '4px 0', marginBottom: 8 }}>
        {more ? '▾ Tagesziel (XP) ausblenden' : '▸ Tagesziel (XP) ändern'}
      </button>
      {more && (
        <NumberSetting label="Tagesziel" hint="XP, die du pro Tag schaffen möchtest" suffix=" XP"
          value={settings.dailyGoal} min={50} max={600} step={50} onChange={v => set({ dailyGoal: v })} />
      )}

      <NumberSetting label="Antwortmöglichkeiten" hint="Optionen bei Erkennen/Hören — mehr = weniger Raten"
        value={settings.options} min={4} max={8} step={1} onChange={v => set({ options: v })} />

      <SubHead>GESPRÄCHS-SZENEN</SubHead>
      <Card style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 10 }}>
          Wie die Ansage deines Gegenübers in Szenen erscheint:
        </div>
        <ChoiceRow options={[[false, '📖 Text sichtbar'], [true, '🎧 Nur Audio']]}
          value={settings.audioOnlyDialogs} onPick={v => set({ audioOnlyDialogs: v })} />
        <div style={{ fontSize: 12, color: C.textMuted, marginTop: 10 }}>
          „Nur Audio" zeigt den Text der Ansage erst, nachdem du geantwortet hast (oder wenn du ihn dir extra einblendest) – echtes Hörverstehen wie bei einer echten Durchsage oder einem Gespräch.
        </div>
      </Card>
      <Card style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 10 }}>
          Wie du in Szenen antwortest:
        </div>
        <ChoiceRow options={[[false, '👆 Antippen'], [true, '🎤 Sprechen']]}
          value={settings.speakDialogs} onPick={v => set({ speakDialogs: v })} />
        <div style={{ fontSize: 12, color: C.textMuted, marginTop: 10 }}>
          {SPEECH_INPUT_SUPPORTED
            ? '„Sprechen" prüft deine Antwort per Spracherkennung – du sagst sie laut, statt sie anzutippen. Antippen bleibt zusätzlich immer möglich. Die Erkennung braucht Internet und Mikrofon-Erlaubnis.'
            : 'Spracherkennung ist auf diesem Gerät/Browser nicht verfügbar (am besten Chrome auf Android nutzen) – es gilt dann automatisch Antippen.'}
        </div>
      </Card>


      {/* ── Gespräch & KI ── */}
      <GroupHead>Gespräch & KI</GroupHead>
      <SubHead>FREIES GESPRÄCH</SubHead>
      <Card style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 10 }}>
          Wie viel Text im freien KI-Gespräch mitläuft:
        </div>
        <ChoiceRow fontSize={13} options={[['gestuetzt', '📖 Gestützt'], ['hoerend', '🎧 Hörend'], ['immersiv', '🇯🇵 Immersiv']]}
          value={settings.talkScaffold || 'hoerend'} onPick={v => set({ talkScaffold: v })} />
        <div style={{ fontSize: 12, color: C.textMuted, marginTop: 10, lineHeight: 1.5 }}>
          <b>Gestützt</b>: die japanische Zeile steht sofort da. <b>Hörend</b>: erst zuhören, Text auf Wunsch
          einblenden. <b>Immersiv</b>: zusätzlich ohne deutsche Übersetzung. Nachhören und der Hilfe-Knopf
          gehen in allen Stufen.
        </div>
      </Card>

      <Card style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 10 }}>
          Antwort-Vorschläge während des Gesprächs:
        </div>
        <ChoiceRow fontSize={13} options={[['auto', '🌱 Am Anfang'], ['immer', '🧷 Immer'], ['aus', '🚀 Nie']]}
          value={settings.talkGuide || 'auto'} onPick={v => set({ talkGuide: v })} />
        <div style={{ fontSize: 12, color: C.textMuted, marginTop: 10, lineHeight: 1.5 }}>
          „Am Anfang" ist das Sicherheitsnetz, das sich von selbst löst: Beim <b>ersten</b> Durchgang
          einer Situation stehen zu jedem Zug ein bis zwei mögliche Antworten da, und es kommt nichts
          Unerwartetes. Ab dem zweiten Mal sprichst du ohne Netz – und die Situation hat eine Wendung,
          die du nicht kennst.
        </div>
      </Card>

      {/* KI-Bewertung freier Antworten */}
      <SubHead>KI-GESPRÄCHSPARTNER (EIGENER API-KEY)</SubHead>
      <KeySetting
        read={getApiKey} write={setApiKey} ping={pingApiKey} placeholder="sk-ant-…"
        intro={'Mit einem eigenen Anthropic-API-Key schaltest du die freien Gespräche frei: Dein Gegenüber '
          + 'wird dann live erzeugt, reagiert wirklich auf das, was du sagst, und bespricht das Gespräch mit dir nach. '
          + 'Außerdem werden gesprochene Antworten in den Szenen sinngemäß gewertet, statt nur wortgleich. '
          + 'Der Key bleibt ausschließlich auf diesem Gerät gespeichert und wird nirgends synchronisiert. '
          + 'Ohne Key funktioniert alles wie bisher.'} />

      {/* Studio-Stimme für frei erzeugte Sätze */}
      <SubHead>STUDIO-STIMME IM GESPRÄCH (OPTIONAL)</SubHead>
      <KeySetting
        read={getTtsKey} write={setTtsKey} ping={pingTtsKey} placeholder="Google-Cloud-API-Key"
        okHint="Stimme erreichbar."
        intro={'Die Sätze im freien Gespräch entstehen erst beim Sprechen – für sie gibt es keine vorproduzierten '
          + 'Aufnahmen, deshalb liest sie sonst die Geräte-Stimme vor. Mit einem eigenen Google-Cloud-Key '
          + '(Text-to-Speech aktiviert) klingen auch sie nach derselben Studio-Stimme wie der Rest der App. '
          + 'Der Gratis-Rahmen von Google reicht dafür bei täglichem Üben locker aus.'} />

      {/* ── Konto ── */}
      <GroupHead>Konto</GroupHead>

      {/* Sprache – nur wer mehr als eine Sprache wählen darf, sieht die Karte.
          Der Lernstand liegt je Sprache getrennt; Wechseln verliert nichts. */}
      {otherLangs.length > 0 && (
        <Card style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 14, color: C.sumi, marginBottom: 10 }}>
            Du lernst gerade: {LANGS[lang].name} ({LANGS[lang].app})
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {otherLangs.map(id => (
              <Btn key={id} onClick={() => setLang(id)} variant="ghost" style={{ flex: 1 }}>
                Zu {LANGS[id].name} wechseln
              </Btn>
            ))}
          </div>
          <div style={{ fontSize: 12, color: C.textMuted, marginTop: 10 }}>
            Dein Lernstand bleibt für jede Sprache erhalten.
          </div>
        </Card>
      )}

      <Card style={{ marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12, color: C.textMuted }}>Angemeldet als</div>
          <div style={{ fontSize: 14, color: C.sumi, overflowWrap: 'anywhere' }}>{user?.email || '–'}</div>
        </div>
        {/* Ohne Nutzer (lokaler Dev-Modus) gibt es nichts abzumelden. */}
        {user && <Btn onClick={logout} variant="ghost" style={{ padding: '10px 16px', fontSize: 14, flexShrink: 0 }}>Abmelden</Btn>}
      </Card>

      <Card style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 10, lineHeight: 1.5 }}>
          Setzt den japanischen Lernstand komplett auf 0. Deine Einstellungen bleiben.
        </div>
        <button onClick={handleReset}
          style={{ background: 'none', border: `1px solid ${C.washiDark}`, borderRadius: 8, padding: '8px 16px', fontSize: 12, color: C.textMuted, cursor: 'pointer' }}>
          Fortschritt zurücksetzen
        </button>
      </Card>

      {/* Freigabeliste – nur Admin; für andere startet auch kein Listener */}
      {isAdmin && <AdminUsers />}

      <p style={{ fontSize: 12, color: C.textMuted, marginTop: 16, lineHeight: 1.5 }}>
        Änderungen werden sofort gespeichert und gelten beim nächsten Start einer Übung.
      </p>

      {/* Versionsanzeige — hilft zu erkennen, ob die neueste Version geladen ist. */}
      <div style={{ marginTop: 24, paddingTop: 16, borderTop: `1px solid ${C.washiDark}`, textAlign: 'center' }}>
        <div style={{ fontSize: 12, color: C.textMuted, fontWeight: 600 }}>
          Tabi v{__APP_VERSION__} · {__BUILD_HASH__}
        </div>
        <div style={{ fontSize: 11, color: C.textMuted, marginTop: 2 }}>
          Build: {__BUILD_TIME__.slice(0, 16).replace('T', ' ')} UTC
        </div>
      </div>
    </div>
  )
}
