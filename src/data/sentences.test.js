import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { SENTENCES, SENTENCE_BY_ID } from './sentences.js'
import { DIALOGS } from './dialogs.js'
import { CHAPTER_BY_ID, CHAPTER_WORD } from './chapters.js'
import { PHRASES } from './phrases.js'
import { WORD_BY_KANJI } from './words.js'
import { PATH } from './path.js'
import { sentenceSay, sentenceTiles } from '../lib/sentences.js'

// Stufe 7: die Kernsätze der Satzkarten (s:<id>). Der Lernstand hängt an der ID –
// deshalb Schnappschuss, Format und Eindeutigkeit; und weil KEIN neuer japanischer Text
// entstehen darf, muss jeder gesprochene Satz in seiner Quelle stehen und vertont sein.

// Jede ID, die je ausgeliefert wurde. Neue IDs hier ANHÄNGEN – nie eine entfernen:
// sonst verwaist der Lernstand der Karte.
const SHIPPED_IDS = [
  'gruss-name', 'gruss-herkunft', 'taxi-hotel', 'preis-was-kostet', 'hotel-checkin', 'hotel-bitte-sehr',
  'restaurant-menue', 'restaurant-wasser', 'restaurant-rechnung', 'cafe-kaffee', 'cafe-heiss', 'cafe-das-ist-alles',
  'weg-bahnhof', 'zug-tokyo', 'zug-einfach', 'laden-was-kostet-das', 'laden-das-nehme-ich', 'laden-ja-bitte',
  'hilfe-verlaufen', 'hilfe-hotel-finden', 'hilfe-danke', 'tee-bitte', 'ja-ich-trinke', 'fisch-essen-moechte',
  'gibt-es-wasser', 'vor-dem-tempel', 'moment-bitte', 'ja-habe-ich', 'aepfel-bitte', 'zustimmung-stimmt',
  'einladung-ja', 'ja-lecker', 'berge-lieber', 'das-ist-ein-berg', 'himmel-schauen', 'das-ist-ein-stern',
  'hund-rennt', 'katze-sieht-fisch', 'hund-am-fluss', 'hand-tut-weh', 'berg-ist-hoch', 'sterne-schoen',
  'wasser-trinken', 'berg-in-japan-frage', 'sterne-schoen-frage', 'ausgang-wo', 'ausgang-dort',
  'wasser-trinken-moechte', 'tokyo-essen-moechte', 'restaurant-essen', 'laden-gibt-es', 'grosser-laden',
  'gibt-es-tee', 'nach-oben', 'haus-bis-bahnhof', 'ausgang-unten', 'im-laden', 'toilette-rechts',
  'tempel-anschauen', 'tempel-tokyo-gehen', 'grosser-tempel', 'tempel-osten', 'katze-neben-tempel',
  'kostet-300-yen', 'insgesamt-500-yen', 'bitte-iss', 'bitte-trinken', 'ich-bin-student',
  'freundin-auch-studentin', 'bruder-und-schwester', 'familienfoto', 'morgen-park', 'bibliothek-neben-bahnhof',
  'jetzt-9-uhr', 'halb-zehn-gehen', 'fruehstueck', 'schlafen-11-uhr', 'aepfel-bananen-kaufen', 'obst-kaufen',
  'heute-kalt', 'gestern-regen', 'blau-mag-ich', 'weisse-tasche', 'japanisches-buch', 'japanisch-sprechen',
  'zusammen-singen', 'musik-hoeren', 'feuerwerk-schauen', 'abendessen', 'zug-schneller-bus', 'tempel-ruhig',
  'noch-einmal-bitte', 'langsamer-bitte', 'englisch-sprechen', 'taxi-rufen', 'hier-anhalten', 'flughafen-bitte',
  'empfehlung', 'kein-fleisch', 'allergie', 'in-der-naehe', 'auf-der-karte', 'fahrkarte-bitte', 'welches-gleis',
  'das-ist-teuer', 'karte-zahlen', 'nur-schauen', 'tuete-bitte', 'haben-sie-das', 'bitte-helfen',
  'krankenhaus-wo', 'polizei-rufen', 'mir-ist-schlecht', 'toilette-wo', 'etwas-japanisch', 'wie-auf-japanisch',
  // Stufe 12: Szenen mit Yuki und Alltagssätze
  'erstes-mal', 'hobby-bergsteigen', 'sehr-heiss', 'habe-zeit', 'treffen-um-neun', 'treffen-vor-bahnhof',
  'freue-mich', 'yakisoba-bitte', 'zusammen-essen', 'besser-als-eis', 'wie-schoen', 'wie-viele-personen',
  'zwei-personen', 'eine-person', 'moment-warten', 'hier-entlang', 'leider-voll', 'wie-lange-warten',
  'theke-recht', 'zug-nach-shinjuku', 'faehrt-nicht-hin', 'wo-umsteigen', 'sperre-wo', 'karte-aufladen',
  'in-shibuya-umsteigen', 'gleis-drei', 'aufwaermen-frage', 'nein-nicht-noetig', 'brauchen-tuete', 'punktekarte-frage',
  'nein-habe-nicht', 'wie-bezahlen', 'mit-karte-bitte', 'bar-bitte', 'nur-bar', 'bon-bitte',
  'zwei-davon', 'preis-680', 'preis-498', 'preis-1280', 'preis-3600', 'preis-12000',
  'grosser-schein', 'wie-spaet', 'halb-vier', 'wann-auf', 'bis-wann', 'bis-21-uhr',
  'naechster-zug', 'fruehstueck-ab-wann', 'darf-fotografieren', 'fotografieren-verboten', 'nicht-hineingehen', 'verstehe-nicht',
  'apotheke-wo', 'hier-aufschreiben', 'krankenwagen-rufen', 'wo-tut-es-weh', 'hier-tut-es-weh', 'geldbeutel-weg',
]

// Wie scripts/generate-audio.mjs (itemReading/addBuild): so wird ein Kapitel-Satzbau gesprochen.
const itemReading = it => WORD_BY_KANJI[it]?.kana ?? CHAPTER_WORD[it]?.say ?? CHAPTER_WORD[it]?.reading ?? it
const JP_SCRIPT = /[぀-ヿ一-鿿]/
const normJp = t => t.replace(/[\s　。、！？!?]/g, '')

const manifestPath = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'audio', 'manifest.json')
const audioMap = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')).map || {} : null

describe('Kernsätze – IDs', () => {
  it('etwa 150–200 Sätze', () => {
    expect(SENTENCES.length).toBeGreaterThanOrEqual(150)
    expect(SENTENCES.length).toBeLessThanOrEqual(200)
  })
  it('IDs eindeutig und im Format [a-z0-9-]+', () => {
    const ids = SENTENCES.map(s => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id, id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    expect(Object.keys(SENTENCE_BY_ID)).toHaveLength(ids.length)
  })
  it('Schnappschuss: keine ausgelieferte ID verschwindet', () => {
    const ids = new Set(SENTENCES.map(s => s.id))
    for (const id of SHIPPED_IDS) expect(ids.has(id), `ID „${id}“ fehlt – Lernstand würde verwaisen`).toBe(true)
  })
  it('neue IDs stehen auch im Schnappschuss (bewusst nachgetragen)', () => {
    const shipped = new Set(SHIPPED_IDS)
    expect(SENTENCES.map(s => s.id).filter(id => !shipped.has(id))).toEqual([])
  })
})

describe('Kernsätze – Inhalt', () => {
  it('jeder Satz hat jp, kana, deutsche Bedeutung (ohne japanische Schrift) und eine Quelle', () => {
    for (const s of SENTENCES) {
      expect(s.jp && JP_SCRIPT.test(s.jp), s.id).toBe(true)
      expect(s.kana && JP_SCRIPT.test(s.kana), s.id).toBe(true)
      expect(typeof s.de === 'string' && s.de.length > 0, s.id).toBe(true)
      expect(JP_SCRIPT.test(s.de), `${s.id}: Deutsch verriete die Antwort`).toBe(false)
      expect(['dialog', 'chapter', 'phrase', 'everyday']).toContain(s.source?.type)
    }
  })
  it('Lesung ist reine Kana-Schrift (ohne Kanji)', () => {
    for (const s of SENTENCES) expect(/[一-鿿]/.test(s.kana), `${s.id}: ${s.kana}`).toBe(false)
  })
  it('kein Satz doppelt (ohne Leerraum und Satzzeichen verglichen)', () => {
    const seen = new Map()
    for (const s of SENTENCES) {
      const k = normJp(s.jp)
      expect(seen.has(k), `${s.id} doppelt mit ${seen.get(k)}`).toBe(false)
      seen.set(k, s.id)
    }
  })
  it('jede Station existiert im Pfad (oder null = nur Satzbuch)', () => {
    const ids = new Set(PATH.filter(n => n.type).map(n => n.id))
    for (const s of SENTENCES) if (s.station !== null) expect(ids.has(s.station), `${s.id}: ${s.station}`).toBe(true)
  })
  it('jeder Satz lässt sich bauen: mindestens zwei Kacheln, zusammen ergeben sie den Satz', () => {
    for (const s of SENTENCES) {
      const tiles = sentenceTiles(s)
      expect(tiles.length, s.id).toBeGreaterThanOrEqual(2)
      expect(tiles.join(''), s.id).toBe(normJp(s.jp))
    }
  })
  it('keine Phrasen mit Platzhalter ○○ oder „/“ ohne slots', () => {
    for (const s of SENTENCES) if (!s.slots) expect(/[○/]/.test(s.jp), s.id).toBe(false)
  })
})

describe('Kernsätze – aus der Quelle, kein neuer Text (Audio)', () => {
  it('Szenen-Antworten: jp = answer, de = answerDe des Zugs, Station = Szene', () => {
    for (const s of SENTENCES.filter(x => x.source.type === 'dialog')) {
      const turn = DIALOGS.find(d => d.id === s.source.id)?.turns?.[s.source.turn]
      expect(turn, s.id).toBeTruthy()
      expect(s.jp, s.id).toBe(turn.answer)
      expect(s.de, s.id).toBe(turn.answerDe)
      expect(turn.options, s.id).toContain(s.jp)     // gesprochen wird jede Option (collectTexts)
      expect(s.station, s.id).toBe(s.source.id)
      expect(s.say, s.id).toBeUndefined()
    }
  })
  it('Kapitel: Satzbau (jp = tr, say = Kachel-Lesungen) oder Gesprächs-Antwort (jp = answer)', () => {
    for (const s of SENTENCES.filter(x => x.source.type === 'chapter')) {
      const step = CHAPTER_BY_ID[s.source.id]?.steps?.[s.source.step]
      expect(step, s.id).toBeTruthy()
      expect(s.station, s.id).toBe(s.source.id)
      if (step.kind === 'build') {
        expect(s.jp, s.id).toBe(step.tr)
        expect(s.say, s.id).toBe(step.answer.map(itemReading).join(''))
        expect(step.prompt, s.id).toContain(`„${s.de}`)
        expect(sentenceTiles(s), s.id).toEqual(step.answer)
      } else {
        expect(step.kind, s.id).toBe('dialog')
        expect(s.jp, s.id).toBe(step.answer)
        expect(step.options, s.id).toContain(s.jp)
        expect(s.say, s.id).toBeUndefined()
      }
    }
  })
  it('Phrasen: jp = der Eintrag in phrases.js (dessen jp ist der Schlüssel)', () => {
    for (const s of SENTENCES.filter(x => x.source.type === 'phrase')) {
      const p = PHRASES.find(x => x.jp === s.source.id)
      expect(p, s.id).toBeTruthy()
      expect(s.jp, s.id).toBe(p.jp)
      expect(s.de, s.id).toBe(p.de)
      expect(s.say, s.id).toBeUndefined()
    }
  })
  it('der gesprochene Text jedes Satzes hat schon ein Studio-Audio (manifest.json)', () => {
    if (!audioMap) return // Pipeline nie gelaufen – dann prüft auch der Pre-Commit-Hook nichts
    for (const s of SENTENCES) {
      const say = sentenceSay(s)
      expect(audioMap[say], `${s.id}: „${say}“ ohne Studio-Audio`).toBeTruthy()
    }
  })
})
