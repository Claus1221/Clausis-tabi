import { describe, it, expect, vi } from 'vitest'

// speech.js greift beim Import auf navigator/window zu – im Node-Testlauf nicht vorhanden.
vi.mock('../../lib/speech.js', () => ({
  speak: () => {}, speakItem: () => {}, speakTokens: () => {}, copyText: async () => {}, itemReading: t => t,
}))
import { renderToString } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { StageCheck, CheckPassed, CheckNotYet, WordHearTask } from './StageCheck.jsx'
import { JourneyOverview } from './JourneyOverview.jsx'
import { JourneyMap } from './JourneyMap.jsx'
import { StationSheet } from './StationSheet.jsx'
import { stampLines } from './Stamp.jsx'
import { SentenceCard } from '../SentenceCard.jsx'
import { ProgressCtx } from '../../state/ProgressContext.js'
import { NavCtx } from '../../state/NavContext.js'
import { getSettings, localDate } from '../../useProgress.js'
import { STAGES, STAGE_BY_ID } from '../../data/stages.js'
import { PATH } from '../../data/path.js'
import { stageCheckDeck } from '../../lib/stageCheck.js'
import { seededRandom } from '../../lib/comeback.js'
import c20 from '../../../test/fixtures/progress-c20.json'
import beginner from '../../../test/fixtures/progress-beginner.json'

const noop = async () => {}
const quiet = { ...c20, srs: {}, xpByDate: {} }
const html = (el, progress = quiet) => renderToString(
  <ProgressCtx.Provider value={{ progress, settings: getSettings(progress), awardXp: noop, saveNote: noop, saveCheck: noop }}>
    <NavCtx.Provider value={{ go: () => {} }}>{el}</NavCtx.Provider>
  </ProgressCtx.Provider>,
).replace(/<!-- -->/g, '')
const withLaunch = (p, ...ids) => ({ ...p, settings: { ...(p.settings || {}), stampedAtLaunch: ids } })

describe('StageCheck', () => {
  it('Einstieg: Anzahl, Grenze, freiwillig', () => {
    const h = html(<StageCheck stageId="e3" onClose={() => {}} />, withLaunch(quiet))
    expect(h).toContain('10 kurze Aufgaben')
    expect(h).toContain('Ab 7 richtigen bekommst du den Stempel')
    expect(html(<StageCheck stageId="e3" onClose={() => {}} />, withLaunch(quiet, 'e3'))).toContain('deinen Stempel behältst du in jedem Fall')
  })
  it('Stempel von vor den Checks wird erklärt; bestanden: nicht mehr', () => {
    const p = withLaunch(quiet, 'e3')
    expect(html(<StageCheck stageId="e3" onClose={() => {}} />, p)).toContain('schon vor den Etappen-Checks geschafft')
    expect(html(<StageCheck stageId="e3" onClose={() => {}} />, { ...p, checks: { e3: { best: 90, at: '2026-12-01', passed: true } } })).not.toContain('schon vor den')
  })
  it('verblasster Stempel: Check, Übersicht, Karte und Sheet nennen den Weg zum frischen', () => {
    const today = localDate()
    const p = withLaunch({ ...quiet, xpByDate: { '2020-01-01': 50 }, comebackAt: today, etappeStatus: { e7: 'auffrischen' }, etappeStatusAt: today, etappeStatusKeys: ['e7'] }, 'e7')
    expect(html(<StageCheck stageId="e7" onClose={() => {}} />, p)).toContain('ist dein verblasster Stempel wieder frisch')
    const h = html(<JourneyOverview path={PATH} progress={p} settings={getSettings(p)} initialStage="e7" onClose={() => {}} />, p)
    expect(h).toContain('印 Stempel auffrischen')
    expect(h).toContain('macht ihn wieder frisch')
    expect(html(<JourneyMap path={PATH} progress={p} settings={getSettings(p)} />, p)).toContain('STEMPEL AUFFRISCHEN')
    const passed = { ...p, checks: { e7: { best: 80, at: '2020-01-01', passed: true } } }
    const sheet = html(<StationSheet node={{ type: 'check', id: 'check-e7', optional: true }} progress={passed} />, passed)
    expect(sheet).toContain('Stempel verblasst')
    expect(sheet).toContain('Stempel auffrischen')
  })
  it('unbekannte Etappe: kein Absturz', () => {
    expect(html(<StageCheck stageId="e99" onClose={() => {}} />)).toContain('noch keinen Check')
  })
  it('Ende bestanden: Stempel mit Ort, Ergebnis, XP einmalig, Kann-Satz, nächster Schritt', () => {
    const stage = STAGE_BY_ID.e3
    const h = html(<CheckPassed stage={stage} correct={8} total={10} firstPass onClose={() => {}} />)
    expect(h).toContain('hanko-in')
    expect(h).toContain('Geschafft – 8 von 10')
    expect(h).toContain('+40 XP')
    expect(h).toContain(stage.canDo)
    expect(h).toContain(stage.canDoJp)
    expect(h).toContain('data-testid="next-step"')
    expect(html(<CheckPassed stage={stage} correct={8} total={10} onClose={() => {}} />)).not.toContain('XP')
  })
  it('Ende noch nicht: falsche Sätze mit 🔊, Nochmal, Üben; ohne falschen Satz kein Üben-Knopf', () => {
    const stage = STAGE_BY_ID.e1
    const deck = stageCheckDeck('e1', { rng: seededRandom(1) })
    const h = html(<CheckNotYet stage={stage} correct={0} total={8} wrong={deck} onRetry={() => {}} onPractice={() => {}} onClose={() => {}} />)
    expect(h).toContain('Noch nicht ganz – 0 von 8 richtig')
    expect(h).toContain('ドイツからです。')
    expect(h.match(/🔊/g)).toHaveLength(8)
    expect(h).toContain('Nochmal versuchen')
    expect(h).toContain('Falsche Sätze üben')
    expect(h).not.toContain('undefined')
    expect(html(<CheckNotYet stage={stage} correct={5} total={8} wrong={deck.filter(t => t.kind === 'word')} onPractice={() => {}} />)).not.toContain('Falsche Sätze üben')
  })
  it('Aufgaben: Wort-Hörfrage zeigt das Wort nicht vorab; Satzkarte im Prüf-Modus', () => {
    const word = stageCheckDeck('e1', { rng: seededRandom(1) }).find(t => t.kind === 'word')
    const h = html(<WordHearTask task={word} onDone={() => {}} />)
    expect(h).toContain(word.word.de)
    expect(h).not.toContain(word.word.kana)
    const short = html(<SentenceCard sentenceKey="s:bitte-helfen" format="build" check extraTiles={['けいさつ', '飲んで']} onRate={() => {}} />)
    for (const t of ['たすけて', 'ください', 'けいさつ', '飲んで']) expect(short).toContain(`>${t}<`)
    expect(html(<SentenceCard sentenceKey="s:taxi-hotel" format="speak" speechSupported check onRate={() => {}} />)).toContain('Stattdessen bauen')
  })
  it('schreibt nur saveCheck – kein Wiederholungsplan, keine XP je Aufgabe; Hooks vor jeder Bedingung', () => {
    const src = readFileSync(new URL('./StageCheck.jsx', import.meta.url), 'utf-8')
    expect(src).not.toMatch(/reviewCard|scheduleNew|awardXp|useReview/)
    const body = src.slice(src.indexOf('export function StageCheck('))
    expect(body.slice(body.indexOf('let content'))).not.toMatch(/\buse[A-Z]\w*\(/)
  })
})

describe('JourneyOverview', () => {
  const view = (p, props) => html(<JourneyOverview path={PATH} progress={p} settings={getSettings(p)} onClose={() => {}} {...props} />, p)
  it('zehn Stempel als beschriftete Knöpfe, Pin, Route gegangen/kommend', () => {
    const h = view(quiet)
    for (const s of STAGES) expect(h).toContain(`data-stage="${s.id}"`)
    expect(h.match(/aria-label="Etappe \d+: /g)).toHaveLength(10)
    expect(h).toContain('Du bist hier')
    expect(h.match(/data-leg="done"/g)).toHaveLength(7)
    expect(h.match(/data-leg="ahead"/g)).toHaveLength(2)
    expect(h).toContain('Ziel: Ich kann von mir erzählen')
    expect(h).toContain('10/12')
    expect(h).not.toContain('data-detour')
  })
  it('gestempelt: Kann-Satz als Aussage; ready: „Stempel abholen“', () => {
    expect(view(quiet, { initialStage: 'e3' })).toContain('>Ich kann im Restaurant bestellen')
    expect(view(quiet, { initialStage: 'e3' })).not.toContain('Stempel abholen')
    const h = view(withLaunch(quiet, 'e1'), { initialStage: 'e3' })
    expect(h).toContain('data-look="ready"')
    expect(h).toContain('印 Stempel abholen')
    expect(h).toContain('Ziel: Ich kann im Restaurant')
  })
  it('Rückkehr: gepunkteter Rückweg über die letzten zwei Etappen', () => {
    const h = view(quiet, { comeback: true })
    expect(h).toContain('data-detour="e7"')
    expect(h).toContain('data-detour="e6"')
    expect(h).toContain('Kurz zurück, dann weiter')
  })
  it('Anfänger und leerer Lernstand rendern', () => {
    expect(view(beginner)).toContain('data-look="current"')
    expect(view({})).toContain('0/10')
  })
  it('Ortsname im Stempel: untereinander bzw. 2 × 2', () => {
    expect(stampLines('成田')).toEqual(['成', '田'])
    expect(stampLines('駅')).toEqual(['駅'])
    expect(stampLines('コンビニ')).toEqual(['コン', 'ビニ'])
  })
})

describe('Karte und Sheet', () => {
  const map = p => html(<JourneyMap path={PATH} progress={p} settings={getSettings(p)} />, p)
  it('eingeklappte Etappe mit offenem Check: eigener Knopf „Stempel abholen“; sonst 印', () => {
    const h = map(withLaunch(quiet, 'e1', 'e2'))
    for (const id of ['e3', 'e6']) expect(h).toContain(`data-stamp-ready="${PATH.findIndex(n => n.etappe === id)}"`)
    expect(h.match(/data-stamp-ready=/g)).toHaveLength(2)
    expect(h).toContain('data-stamp="stamped"')
    expect(map(quiet)).not.toContain('data-stamp-ready')
  })
  it('Check-Knoten: freiwillig bei vorhandenem Stempel, sonst „abholen“', () => {
    expect(map(quiet)).toContain('FREIWILLIG')
    expect(map(quiet)).not.toContain('STEMPEL ABHOLEN')
    expect(map(withLaunch(quiet))).toContain('STEMPEL ABHOLEN')
  })
  it('bestandener Check: Sheet mit bestem Ergebnis', () => {
    const p = { ...quiet, checks: { e1: { best: 88, at: '2026-12-15', passed: true } } }
    const h = html(<StationSheet node={{ type: 'check', id: 'check-e1', optional: true }} progress={p} />, p)
    expect(h).toContain('bestes Ergebnis 88 %')
    expect(h).toContain('Check wiederholen')
  })
})
