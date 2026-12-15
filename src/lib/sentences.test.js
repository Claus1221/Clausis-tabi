import { describe, it, expect } from 'vitest'
import {
  sentenceKey, isSentenceKey, sentenceById, sentenceOfKey, sentenceInfo, sentenceSay, sentencesForStation,
  unlockedSentenceKeys, sentencesToSchedule, sentenceKeysInPlay, sentenceFormat, listenChoices, spokenMatches,
  trivialBuild,
} from './sentences.js'
import { SENTENCES } from '../data/sentences.js'
import { PATH } from '../data/path.js'
import { sameMeaning } from './dialog.js'
import { learnedItems } from './learned.js'
import { srsItemInfo, cardDirection } from './srs.js'
import { cardClass, cardBlock, rankDueCards, presentationOrder, nodeCardKeys } from './reviewPlan.js'
import { scheduleNewPatch, NEW_PER_DAY, addDays, localDate, sm2 } from '../useProgress.js'

// Stufe 7: Satzkarten als SRS-Kern – reine Logik.
const seeded = (seed = 1) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
const ALL_DIALOGS = PATH.filter(n => n.type === 'dialog').map(n => n.id)
const ALL_CHAPTERS = PATH.filter(n => n.type === 'chapter').map(n => n.id)
const ALL_OF = type => PATH.filter(n => n.type === type).map(n => n.id)
const veteran = (extra = {}) => ({ completedDialogs: ALL_DIALOGS, completedChapters: ALL_CHAPTERS, completedGrammar: ALL_OF('grammar'), completedWordBlocks: ALL_OF('word'), srs: {}, ...extra })
const future = { ease: 2.5, interval: 0, reps: 0, due: '2999-01-01' }
const past = { ease: 2.5, interval: 3, reps: 1, due: '2000-01-01' }

describe('Schlüssel und Nachschlagen', () => {
  it('s:<id> hin und zurück', () => {
    expect(sentenceKey('taxi-hotel')).toBe('s:taxi-hotel')
    expect(isSentenceKey('s:taxi-hotel')).toBe(true)
    expect(isSentenceKey('山')).toBe(false)
    expect(isSentenceKey(undefined)).toBe(false)
    expect(sentenceById('taxi-hotel').jp).toBe('ホテルまで おねがいします。')
    expect(sentenceOfKey('s:taxi-hotel').id).toBe('taxi-hotel')
    expect(sentenceOfKey('s:gibt-es-nicht')).toBeNull()
    expect(sentenceOfKey('taxi-hotel')).toBeNull()
  })
  it('sentenceInfo: Anzeige-Infos ohne Lücken; Kapitel-Satzbau spricht den vertonten Text', () => {
    const i = sentenceInfo('s:das-ist-ein-berg')
    expect(i).toMatchObject({ jp: 'これは山です。', kana: 'これは やまです。', de: 'Das ist ein Berg.', say: 'これはやまです', station: 'c3' })
    expect(i.tiles).toEqual(['これ', 'は', '山', 'です'])
    expect(sentenceInfo('s:taxi-hotel').say).toBe('ホテルまで おねがいします。')
    expect(sentenceInfo('s:unbekannt')).toBeNull()
    expect(sentenceSay(null)).toBe('')
  })
  it('sentencesForStation', () => {
    expect(sentencesForStation('d4').map(s => s.id)).toEqual(expect.arrayContaining(['restaurant-menue', 'restaurant-wasser', 'restaurant-rechnung']))
    expect(sentencesForStation('g1')).toEqual([])
  })
})

describe('Freischalten und Einplanen', () => {
  it('nichts erledigt → keine Satzkarten', () => {
    expect(unlockedSentenceKeys({})).toEqual([])
    expect(unlockedSentenceKeys(undefined)).toEqual([])
  })
  it('Szene über completedDialogs, Kapitel über completedChapters – in Pfad-Reihenfolge', () => {
    const keys = unlockedSentenceKeys({ completedDialogs: ['d1'], completedChapters: ['c3'] })
    const c3 = sentencesForStation('c3').map(s => sentenceKey(s.id))
    const d1 = sentencesForStation('d1').map(s => sentenceKey(s.id))
    expect(keys).toEqual([...d1, ...c3])    // d1 (e1) steht im Pfad vor c3 (e7)
  })
  it('alle Stationen erledigt → alle Sätze mit Station', () => {
    expect(unlockedSentenceKeys(veteran())).toHaveLength(SENTENCES.filter(s => s.station).length)
  })
  it('keine Dopplung mit einer schon eingeplanten übernommenen Wendung (auch ohne Leerzeichen/Satzzeichen)', () => {
    const base = { completedDialogs: ['d4'] }
    const menu = 's:restaurant-menue'
    expect(unlockedSentenceKeys(base)).toContain(menu)
    // Wendung mit eigener Karte im Plan → Satzkarte entfällt
    const dup = { ...base, extraPhrases: { 'メニューをください': { kana: 'めにゅーをください', de: 'Die Karte bitte' } }, srs: { 'メニューをください': future } }
    expect(unlockedSentenceKeys(dup)).not.toContain(menu)
    expect(sentencesToSchedule(dup)).not.toContain(menu)
    // nur gemerkt, aber (noch) keine Karte → Satzkarte bleibt
    const noCard = { ...base, extraPhrases: { 'メニューを ください。': { kana: '', de: '' } }, srs: {} }
    expect(unlockedSentenceKeys(noCard)).toContain(menu)
    // schon eingeplante Satzkarte, später dieselbe Wendung übernommen → nicht doppelt im Umlauf
    const both = { ...dup, srs: { ...dup.srs, [menu]: future } }
    expect(sentenceKeysInPlay(both)).not.toContain(menu)
    expect(learnedItems(both).filter(k => k === menu || k === 'メニューをください')).toEqual(['メニューをください'])
  })
  it('sentencesToSchedule: nur noch nicht eingeplante (Notiz ohne Fälligkeit zählt als ungeplant)', () => {
    const p = { completedDialogs: ['d2'], srs: { 's:taxi-hotel': future, 's:preis-was-kostet': { note: 'Merk!' } } }
    const keys = sentencesToSchedule(p)
    expect(keys).not.toContain('s:taxi-hotel')
    expect(keys).toContain('s:preis-was-kostet')
  })
  it('Bestandsnutzer: eigene Staffel, höchstens 8 pro Tag ab morgen, kein Fällig-Berg, idempotent', () => {
    const p = veteran()
    const fresh = sentencesToSchedule(p)
    expect(fresh.length).toBeGreaterThan(NEW_PER_DAY * 5)
    const patch = scheduleNewPatch(p.srs, fresh)
    const perDay = {}
    for (const e of Object.values(patch)) perDay[e.due] = (perDay[e.due] || 0) + 1
    expect(Math.max(...Object.values(perDay))).toBeLessThanOrEqual(NEW_PER_DAY)
    expect(Object.keys(perDay).sort()[0]).toBe(addDays(1))
    expect(perDay[localDate()]).toBeUndefined()
    // Reihenfolge: früheste Station zuerst
    expect(patch[fresh[0]].due).toBe(addDays(1))
    const after = { ...p, srs: { ...p.srs, ...patch } }
    // heute nichts fällig → keine Satzkarte in der Wiederholung
    expect(rankDueCards(after).filter(c => c.cls === 'sentence')).toEqual([])
    // eingeplant = im Umlauf
    expect(learnedItems(after).filter(isSentenceKey)).toHaveLength(fresh.length)
    // zweiter Lauf: nichts mehr zu tun (keine Schreib-Schleife)
    expect(sentencesToSchedule(after)).toEqual([])
    expect(scheduleNewPatch(after.srs, fresh)).toEqual({})
  })
  it('Satzkarten im Umlauf: nur eingeplante, nur bekannte IDs', () => {
    const p = { srs: { 's:taxi-hotel': future, 's:weg-damit': future, 's:hotel-checkin': { note: 'x' }, '山': future } }
    expect(sentenceKeysInPlay(p)).toEqual(['s:taxi-hotel'])
    expect(learnedItems({ completedDialogs: ['d2'] }).filter(isSentenceKey)).toEqual([])   // freigeschaltet, aber nicht eingeplant
  })
})

describe('Abfrage-Format', () => {
  it('reihum nach reps: Hören → Bauen → Sprechen', () => {
    const f = reps => sentenceFormat({ reps }, { speechSupported: true })
    expect([0, 1, 2, 3, 4, 5].map(f)).toEqual(['listen', 'build', 'speak', 'listen', 'build', 'speak'])
  })
  it('ohne Spracherkennung wird Sprechen zu Bauen', () => {
    const f = reps => sentenceFormat({ reps }, { speechSupported: false })
    expect([0, 1, 2, 5].map(f)).toEqual(['listen', 'build', 'build', 'build'])
    expect(sentenceFormat({ reps: 2 })).toBe('build')   // Standard: keine Spracherkennung
  })
  it('neue Karte / kaputte Werte → Hören', () => {
    expect(sentenceFormat(undefined)).toBe('listen')
    expect(sentenceFormat({ reps: 'x' })).toBe('listen')
    expect(sentenceFormat({ reps: -3 })).toBe('listen')
  })
  it('nach „Nochmal“ wieder Hören – nicht das schwerste Format', () => {
    for (const reps of [0, 1, 2, 3, 4, 5]) {
      const lapsed = sm2({ ease: 2.5, interval: 6, reps, due: '2000-01-01' }, 1)
      expect(sentenceFormat(lapsed, { speechSupported: true }), `reps ${reps}`).toBe('listen')
      expect(sentenceFormat(sm2(lapsed, 1), { speechSupported: true })).toBe('listen')   // auch wiederholt
    }
    // nach dem nächsten Erfolg (Tages-Fälligkeit) geht die Reihe normal weiter
    const ok = sm2(sm2({ reps: 0 }, 1), 4)
    expect(ok.due).not.toContain('T')
    expect(sentenceFormat(ok, { speechSupported: true })).toBe(['listen', 'build', 'speak'][ok.reps % 3])
  })
  it('Bauen nur, wo es etwas abfragt: kurze Sätze ohne Ablenker → Sprechen bzw. Hören', () => {
    const s = sentenceById('taxi-hotel')   // ホテル|まで|おねがいします
    expect(trivialBuild(s)).toBe(true)
    expect(sentenceFormat({ reps: 1 }, { speechSupported: true, sentence: s })).toBe('speak')
    expect(sentenceFormat({ reps: 1 }, { speechSupported: false, sentence: s })).toBe('listen')
    expect(sentenceFormat({ reps: 2 }, { speechSupported: false, sentence: s })).toBe('listen')
    const real = sentenceById('katze-sieht-fisch')
    expect(trivialBuild(real)).toBe(false)
    expect(sentenceFormat({ reps: 1 }, { speechSupported: true, sentence: real })).toBe('build')
  })
})

describe('Hören: vier Bedeutungen', () => {
  it('enthält die richtige, vier verschiedene, keine Fast-Synonyme', () => {
    for (const s of SENTENCES) {
      const c = listenChoices(s, { rng: seeded(11) })
      expect(c, s.id).toHaveLength(4)
      expect(c, s.id).toContain(s.de)
      for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) {
        expect(sameMeaning(c[i], c[j]), `${s.id}: „${c[i]}“ ~ „${c[j]}“`).toBe(false)
      }
    }
  })
  it('„Ja, bitte.“ nie neben „Ja, bitte sehr.“', () => {
    for (let seed = 1; seed < 40; seed++) expect(listenChoices(sentenceById('laden-ja-bitte'), { rng: seeded(seed) })).not.toContain('Ja, bitte sehr.')
  })
  it('deterministisch mit demselben rng', () => {
    const s = sentenceById('cafe-kaffee')
    expect(listenChoices(s, { rng: seeded(5) })).toEqual(listenChoices(s, { rng: seeded(5) }))
  })
})

describe('Sprechen: Abgleich', () => {
  it('genau gesagt oder in üblicher Schreibung (Kanji) erkannt → richtig', () => {
    expect(spokenMatches(sentenceById('taxi-hotel'), ['ホテルまでおねがいします'])).toBe(true)
    expect(spokenMatches(sentenceById('taxi-hotel'), ['ホテルまでお願いします'])).toBe(true)
    expect(spokenMatches(sentenceById('hund-rennt'), ['犬が走ります'])).toBe(true)
    expect(spokenMatches(sentenceById('hund-rennt'), ['いぬがはしります'])).toBe(true)
  })
  it('jeder Satz in typischer Erkennung (Kanji, ohne Satzzeichen) → richtig', () => {
    // Die Spracherkennung (ja-JP) schreibt üblich mit Kanji – auch wo der Satz nur in Kana vorliegt.
    const HEARD = {
      'restaurant-wasser': 'お水をください', 'restaurant-rechnung': 'お会計お願いします', 'cafe-das-ist-alles': 'はい以上です',
      'weg-bahnhof': 'すみません駅はどこですか', 'zug-tokyo': '東京までお願いします', 'zug-einfach': '片道でお願いします',
      'hilfe-verlaufen': '道に迷いました', 'hilfe-hotel-finden': 'ホテルが分かりません', 'hilfe-danke': 'ありがとうございます助かります',
      'noch-einmal-bitte': 'もう一度お願いします', 'langsamer-bitte': 'ゆっくりお願いします', 'englisch-sprechen': '英語が話せますか',
      'taxi-rufen': 'タクシーを呼んでください', 'hier-anhalten': 'ここで止めてください', 'flughafen-bitte': '空港までお願いします',
      'empfehlung': 'おすすめは何ですか', 'kein-fleisch': '肉は食べません', 'in-der-naehe': '近いですか',
      'auf-der-karte': 'これは地図にありますか', 'fahrkarte-bitte': '切符をください', 'welches-gleis': '何番線ですか',
      'das-ist-teuer': '高いです', 'karte-zahlen': 'カードで払えますか', 'nur-schauen': '見ているだけです',
      'tuete-bitte': '袋をください', 'bitte-helfen': '助けてください', 'krankenhaus-wo': '病院はどこですか',
      'polizei-rufen': '警察を呼んでください', 'mir-ist-schlecht': '気分が悪いです', 'etwas-japanisch': '日本語が少し分かります',
      'wie-auf-japanisch': 'これは日本語で何ですか', 'tee-bitte': 'お茶お願いします', 'aepfel-bitte': 'リンゴをください',
    }
    const plain = t => t.replace(/[\s　。、？！?!]/g, '')
    for (const s of SENTENCES) {
      const heard = HEARD[s.id] || plain(s.jp)
      expect(spokenMatches(s, [heard]), `${s.id}: ${heard}`).toBe(true)
    }
  })
  it('gleichbedeutender Kernsatz → trotzdem richtig', () => {
    expect(spokenMatches(sentenceById('preis-was-kostet'), ['これはいくらですか'])).toBe(true)
    expect(spokenMatches(sentenceById('laden-ja-bitte'), ['はいお願いします'])).toBe(true)
  })
  it('ein ANDERER Kernsatz → falsch, auch wenn er ähnlich klingt', () => {
    expect(spokenMatches(sentenceById('restaurant-menue'), ['コーヒーをください'])).toBe(false)
    expect(spokenMatches(sentenceById('zug-tokyo'), ['ホテルまでお願いします'])).toBe(false)
  })
  it('nichts / Unsinn → falsch', () => {
    expect(spokenMatches(sentenceById('taxi-hotel'), [])).toBe(false)
    expect(spokenMatches(sentenceById('taxi-hotel'), [''])).toBe(false)
    expect(spokenMatches(sentenceById('taxi-hotel'), ['さようなら'])).toBe(false)
    expect(spokenMatches(null, ['x'])).toBe(false)
  })
})

describe('s:-Schlüssel überall bekannt (kein „undefined“, kein Absturz)', () => {
  it('srsItemInfo: Satzkarte mit Lesung und Bedeutung; unbekannte ID leer statt undefined', () => {
    const info = srsItemInfo('s:restaurant-wasser', {})
    expect(info).toMatchObject({ isSentence: true, isWord: false, reading: 'おみずを ください。', sub: 'Wasser, bitte.', de: 'Wasser, bitte.' })
    expect(info.sentence.jp).toBe('おみずを ください。')
    const none = srsItemInfo('s:weg-damit')
    expect(none).toMatchObject({ isSentence: true, reading: '', sub: '' })
    expect(JSON.stringify(none)).not.toContain('undefined')
  })
  it('cardDirection bleibt jp-de (die Satzkarte hat eigene Formate)', () => {
    expect(cardDirection('s:taxi-hotel', { reps: 5, interval: 40 })).toBe('jp-de')
  })
  it('reviewPlan: Klasse sentence, Block = Station, Szenen-Station hat ihre Satzkarten', () => {
    expect(cardClass('s:taxi-hotel')).toBe('sentence')
    expect(cardBlock('s:taxi-hotel')).toBe('station:d2')
    expect(cardBlock('s:das-ist-ein-berg')).toBe('station:c3')
    expect(cardBlock('s:weg-damit')).toBe('key:s:weg-damit')
    expect(nodeCardKeys({ type: 'dialog', id: 'd2' })).toEqual(sentencesForStation('d2').map(s => sentenceKey(s.id)))
    // Kapitel: Wörter und dazu die Satzkarten derselben Station (wie cardBlock)
    const c3 = nodeCardKeys({ type: 'chapter', id: 'c3' })
    expect(c3).toContain('s:das-ist-ein-berg')
    expect(c3.filter(isSentenceKey)).toEqual(sentencesForStation('c3').map(s => sentenceKey(s.id)))
    expect(c3.filter(k => !isSentenceKey(k)).length).toBeGreaterThan(0)
  })
  it('fällige Satzkarten stehen in der Rangliste vor fälligen Wörtern', () => {
    const p = { completedWordBlocks: ['wb1'], srs: { 's:taxi-hotel': past, 's:hotel-checkin': past } }
    const ranked = rankDueCards(p)
    expect(ranked.slice(0, 2).map(c => c.cls)).toEqual(['sentence', 'sentence'])
    expect(ranked.length).toBeGreaterThan(2)
  })
  it('presentationOrder: Sätze derselben Station nicht direkt hintereinander, wenn es anders geht', () => {
    const keys = ['s:taxi-hotel', 's:preis-was-kostet', 's:hotel-checkin', 's:hotel-bitte-sehr', '山', '川']
    for (let seed = 1; seed < 20; seed++) {
      const out = presentationOrder(keys, { rng: seeded(seed) })
      expect([...out].sort()).toEqual([...keys].sort())
      for (let i = 1; i < out.length; i++) expect(cardBlock(out[i]) === cardBlock(out[i - 1]) && cardBlock(out[i]).startsWith('station:'), out.join(' ')).toBe(false)
    }
  })
})

describe('Sätze des Gegenübers und Preise (Stufe 12)', () => {
  it('hearOnly: immer Hören, egal wie oft schon wiederholt', () => {
    for (const s of SENTENCES.filter(x => x.hearOnly)) for (let reps = 0; reps < 6; reps++) {
      expect(sentenceFormat({ reps }, { speechSupported: true, sentence: s }), s.id).toBe('listen')
    }
  })
  it('Preise: Ablenker sind andere Preise', () => {
    const prices = SENTENCES.filter(s => s.group === 'preis')
    expect(prices.length).toBeGreaterThanOrEqual(4)
    for (const s of prices) {
      const choices = listenChoices(s, { rng: seeded(3) })
      expect(choices.length, s.id).toBeGreaterThanOrEqual(3)
      for (const c of choices) expect(prices.map(p => p.de), s.id).toContain(c.de ?? c)
    }
  })
})

describe('Personenzahl gesprochen (Stufe 12)', () => {
  const says = (id, t) => spokenMatches(sentenceById(id), [t])
  it('nur die richtige Zahl zählt, in jeder Schreibung', () => {
    for (const t of ['2人です', '二人です', 'ふたりです', '２人です']) { expect(says('zwei-personen', t), t).toBe(true); expect(says('eine-person', t), t).toBe(false) }
    for (const t of ['1人です', '一人です', 'ひとりです']) { expect(says('eine-person', t), t).toBe(true); expect(says('zwei-personen', t), t).toBe(false) }
    for (const t of ['3人です', '四人です']) { expect(says('zwei-personen', t), t).toBe(false); expect(says('eine-person', t), t).toBe(false) }
  })
})

describe('Zahl und Rückfall (Stufe 13)', () => {
  const says = (id, t) => spokenMatches(sentenceById(id), [t])
  it('falsche Zahl ist falsch, auch wenn der Rest stimmt', () => {
    for (const t of ['これを2つください', 'これを二つください', 'これをふたつください']) expect(says('zwei-davon', t), t).toBe(true)
    for (const t of ['これを一つください', 'これを1つください', 'これを3つください', 'これをみっつください']) expect(says('zwei-davon', t), t).toBe(false)
    for (const t of ['9時に会いましょう', '九時に会いましょう', '9:00に会いましょう']) expect(says('treffen-um-neun', t), t).toBe(true)
    for (const t of ['8時に会いましょう', '10時に会いましょう', '19時に会いましょう', '十九時に会いましょう', 'じゅうくじに会いましょう']) expect(says('treffen-um-neun', t), t).toBe(false)
    for (const t of ['じゃあ焼きそばを一つください', 'じゃあ焼きそばを1つください']) expect(says('yakisoba-bitte', t), t).toBe(true)
    expect(says('yakisoba-bitte', 'じゃあ焼きそばを2つください')).toBe(false)
    for (const t of ['11人です', '十一人です']) expect(says('eine-person', t), t).toBe(false)
    for (const t of ['12人です', '十二人です']) expect(says('zwei-personen', t), t).toBe(false)
  })
  it('die Frage des Arztes gilt nicht als Antwort', () => {
    expect(says('hier-tut-es-weh', 'どこが痛いですか')).toBe(false)
    expect(says('hier-tut-es-weh', 'ここが痛いです')).toBe(true)
  })
  it('jeder Satz, den man selbst sagt, wird in Kana und mit Kanji erkannt', () => {
    for (const s of SENTENCES.filter(x => !x.hearOnly)) for (const t of [s.jp, s.kana]) expect(spokenMatches(s, [t]), `${s.id}: ${t}`).toBe(true)
  })
  it('vergessene Karte bleibt beim Hören, auch nachdem die Fälligkeit verteilt wurde', () => {
    expect(sentenceFormat({ reps: 5, lapsed: true, due: '2026-12-20' }, { speechSupported: true })).toBe('listen')
    expect(sentenceFormat({ reps: 5, lapsed: false, due: '2026-12-20' }, { speechSupported: true })).toBe('speak')
  })
})
