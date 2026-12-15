import { describe, it, expect } from 'vitest'
import { cardDirection, srsItemInfo, srsStageIndex, askableInGerman } from './srs.js'
import { grammarKey } from './grammarSrs.js'
import { WORD_BY_KANJI } from '../data/words.js'
import { CHAPTER_WORD } from '../data/chapters.js'

// Abfragerichtung der Karteikarte (Stufe 5, KONZEPT-UMBAU „Lernlogik D“): ab Stufe 2
// abwechselnd Deutsch → Japanisch – als Darstellungsvariante desselben SRS-Eintrags.
const entry = (interval, reps) => ({ ease: 2.5, interval, reps, due: '2099-01-01' })

describe('cardDirection', () => {
  it('Stufe < 2 (Neu, Lernphase): immer jp-de', () => {
    expect(cardDirection('山', undefined)).toBe('jp-de')
    expect(srsStageIndex(entry(0, 0))).toBe(0)
    expect(cardDirection('山', entry(0, 0))).toBe('jp-de')
    expect(srsStageIndex(entry(6, 3))).toBe(1)
    for (const reps of [1, 2, 3, 4]) expect(cardDirection('山', entry(6, reps))).toBe('jp-de')
  })

  it('ab Stufe 2: wechselt mit der Parität von reps – stabil für denselben Eintrag', () => {
    expect(srsStageIndex(entry(15, 3))).toBe(2)
    expect(cardDirection('山', entry(15, 3))).toBe('de-jp')
    expect(cardDirection('山', entry(15, 3))).toBe('de-jp') // gleicher Eintrag → gleiche Richtung
    expect(cardDirection('山', entry(40, 4))).toBe('jp-de')
    expect(cardDirection('山', entry(130, 7))).toBe('de-jp')
    // über die Wiederholungen hinweg kommen beide Richtungen dran
    const seen = new Set([3, 4, 5, 6].map(r => cardDirection('山', entry(20, r))))
    expect(seen).toEqual(new Set(['jp-de', 'de-jp']))
  })

  it('salt verschiebt die Parität', () => {
    expect(cardDirection('山', entry(15, 3), { salt: 1 })).toBe('jp-de')
  })

  it('Kapitel-Vokabeln (CHAPTER_WORD) dürfen auch de-jp', () => {
    expect(srsItemInfo('駅').de).toBe('Bahnhof')
    expect(cardDirection('駅', entry(15, 3))).toBe('de-jp')
  })

  it('Kana immer jp-de (Zeichen → Lesung), auch auf hoher Stufe', () => {
    for (const reps of [3, 4, 5]) expect(cardDirection('あ', entry(200, reps))).toBe('jp-de')
    expect(cardDirection('カ', entry(15, 3))).toBe('jp-de')
  })

  it('Grammatik-Karten immer jp-de', () => {
    expect(cardDirection(grammarKey('g4'), entry(15, 3))).toBe('jp-de')
  })

  it('ohne deutsche Bedeutung jp-de; Gesprächs-Wendung mit Bedeutung darf de-jp', () => {
    const extra = { 'また あとで。': { kana: 'また あとで。', de: 'Bis später.' }, 'ふむ': { kana: 'ふむ', de: '' } }
    expect(cardDirection('ふむ', entry(15, 3), { extraPhrases: extra })).toBe('jp-de')
    expect(cardDirection('また あとで。', entry(15, 3), { extraPhrases: extra })).toBe('de-jp')
    // ohne extraPhrases ist die Wendung unbekannt → keine Bedeutung → jp-de
    expect(cardDirection('また あとで。', entry(15, 3))).toBe('jp-de')
  })
})

describe('de-jp verrät die Antwort nie auf der Vorderseite', () => {
  const JP = /[\u3005\u301c\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff66-\uff9f]/
  it('半 („halb (〜時半 = halb nach)“) bleibt jp-de, auch ab Stufe 2', () => {
    expect(srsItemInfo('半').de).toMatch(JP)
    expect(askableInGerman(srsItemInfo('半'))).toBe(false)
    for (const reps of [3, 4, 5]) expect(cardDirection('半', entry(15, reps))).toBe('jp-de')
  })
  it('alle Wort- und Kapitel-Schlüssel: de-jp nur mit einer Bedeutung ohne japanische Schrift', () => {
    const keys = [...new Set([...Object.keys(WORD_BY_KANJI), ...Object.keys(CHAPTER_WORD)])]
    expect(keys.length).toBeGreaterThan(50)
    for (const k of keys) {
      if (cardDirection(k, entry(15, 3)) !== 'de-jp') continue
      const de = srsItemInfo(k).de
      expect(de, k).not.toMatch(JP)
      expect(de.includes(k), k).toBe(false)
    }
  })
  it('Gesprächs-Wendung mit japanischer Schrift in der Bedeutung: jp-de', () => {
    const extra = { 'おはよう。': { kana: 'おはよう。', de: 'Guten Morgen (おはよう)' } }
    expect(cardDirection('おはよう。', entry(15, 3), { extraPhrases: extra })).toBe('jp-de')
  })
})

describe('srsItemInfo – de-Feld (additiv)', () => {
  it('Wörter, Kapitel-Wörter und Wendungen tragen die reine Bedeutung, Kana/Grammatik nicht', () => {
    expect(srsItemInfo('山')).toMatchObject({ reading: 'やま', isWord: true, de: 'Berg' })
    expect(srsItemInfo('山').sub).toBe('yama · Berg') // Anzeige unverändert
    expect(srsItemInfo('あ').de).toBeUndefined()
    expect(srsItemInfo(grammarKey('g4')).de).toBeUndefined()
  })
})
