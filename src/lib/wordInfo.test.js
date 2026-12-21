import { describe, it, expect } from 'vitest'
import { lookupWord, kanaToRomaji, segmentWords, wordSpeech, sentenceSegments, tokenInfo, tokenRuby } from './wordInfo.js'
import { SENTENCES } from '../data/sentences.js'
import { CHAPTERS, STORY_TOKENS } from '../data/chapters.js'
import { WORD_BLOCKS } from '../data/words.js'
import { GRAMMAR } from '../data/grammar.js'
import { GLOSSARY } from '../data/glossary.js'
import { DIALOG_LEX } from '../data/dialogs.js'
import { sentenceInfo, sentenceKey } from './sentences.js'
import { furiText } from './furi.js'

const shown = segs => segs.map(s => s.parts.map(p => p.t).join('')).join('')

describe('Wortkarte: Nachschlagen', () => {
  it('Kana-Wort aus dem Szenen-Lexikon: Lesung = Wort, Anzeige-Umschrift bleibt', () => {
    const w = lookupWord('は')
    expect(w.reading).toBe('は')
    expect(w.romaji).toBe('wa')
    expect(w.de).toBe(DIALOG_LEX['は'].de)
    expect(wordSpeech(w)).toBe('わ')
  })
  it('Kanji-Wort aus der Wortliste bekommt die Kana-Lesung', () => {
    const w = lookupWord('山')
    expect(w).toMatchObject({ reading: 'やま', romaji: 'yama', de: 'Berg' })
  })
  it('Konjugierte Kachel aus dem Glossar', () => {
    const w = lookupWord('食べたい')
    expect(w.reading).toBe('たべたい')
    expect(w.romaji).toBe('tabetai')
    expect(w.b).toMatch(/Wunschform/)
  })
  it('Kapitel-Verben und -Adjektive heißen nicht „Nomen“', () => {
    expect(lookupWord('寝ます').b).toMatch(/^Verb 寝る/)
    expect(lookupWord('寒い').b).toBe('い-Adjektiv')
    expect(lookupWord('静か').b).toBe('な-Adjektiv')
  })
  it('Unbekanntes → null', () => {
    expect(lookupWord('ぜんぜんない語')).toBeNull()
    expect(lookupWord('')).toBeNull()
  })
  it('Glossar-Einträge sind vollständig; r nur in Kana', () => {
    for (const [t, e] of Object.entries(GLOSSARY)) {
      expect(e.de, t).toBeTruthy()
      expect(e.b, t).toBeTruthy()
      if (e.r) expect(e.r, t).toMatch(/^[ぁ-ゖァ-ヺー]+$/)
      if (!/^[ぁ-ゖァ-ヺー]+$/.test(t)) expect(e.r, `${t} braucht eine Lesung`).toBeTruthy()
    }
  })
})

describe('Kana → Romaji', () => {
  it.each([
    ['しゃしん', 'shashin'], ['きっぷ', 'kippu'], ['ちょっと', 'chotto'], ['まっちゃ', 'matcha'],
    ['とうきょう', 'toukyou'], ['コーヒー', 'koohii'], ['きんえん', "kin'en"], ['じゅういちじ', 'juuichiji'],
    ['チェックイン', 'chekkuin'], ['ファミリー', 'famirii'], ['おねがいします', 'onegaishimasu'],
    ['ごひゃく', 'gohyaku'], ['ひょう', 'hyou'], ['きゃく', 'kyaku'], ['りょこう', 'ryokou'], ['じゃあ', 'jaa'],
  ])('%s → %s', (k, r) => expect(kanaToRomaji(k)).toBe(r))
  it('alleinstehende Partikel', () => {
    expect(kanaToRomaji('は', 'は')).toBe('wa')
    expect(kanaToRomaji('へ', 'へ')).toBe('e')
    expect(kanaToRomaji('を', 'を')).toBe('o')
  })
  it('Grüße, die auf die Partikel は enden', () => {
    expect(lookupWord('こんにちは').romaji).toBe('konnichiwa')
    expect(lookupWord('こんばんは').romaji).toBe('konbanwa')
    expect(lookupWord('五百円').romaji).toBe('gohyakuen')
  })
})

describe('Satz in Wörter zerlegen', () => {
  it('Furigana-Satz: Kanji-Stück gehört zum Wort, Satzzeichen bleiben untippbar', () => {
    const segs = segmentWords('すみません、駅(えき)は どこですか？', ['すみません', 'えき', 'は', 'どこ', 'です', 'か'])
    expect(segs.map(s => s.key)).toEqual(['すみません', null, 'えき', 'は', null, 'どこ', 'です', 'か', null])
    expect(segs[2].parts).toEqual([{ t: '駅', r: 'えき' }])
    expect(shown(segs)).toBe('すみません、駅は どこですか？')
  })
  it('Kachel mit Kanji und Kana gemischt (お茶)', () => {
    const segs = segmentWords('お水(みず)を ください。', ['おみず', 'を', 'ください'])
    expect(segs[0]).toEqual({ key: 'おみず', parts: [{ t: 'お' }, { t: '水', r: 'みず' }] })
  })
  it('Schlichter Satz mit Kanji (Kapitel)', () => {
    const segs = segmentWords('これは山です。', ['これ', 'は', '山', 'です'])
    expect(segs.map(s => s.key)).toEqual(['これ', 'は', '山', 'です', null])
  })
  it('Kanji-Stück über zwei Kacheln → ein Wort', () => {
    const segs = segmentWords('三時半(さんじはん)です', ['さんじ', 'はん', 'です'])
    expect(segs.map(s => s.key)).toEqual(['さんじはん', 'です'])
  })
  it('Kanji-Stück über eine fehlende Kachel hinaus → untippbar statt kürzere Kachel', () => {
    const segs = segmentWords('三時半(さんじはん)です', ['さんじ', 'はX'])
    expect(segs.map(s => s.key)).toEqual([null])
    expect(shown(segs)).toBe('三時半です')
  })
  it('Kachel passt nicht → Rest bleibt untippbar statt falsch', () => {
    const segs = segmentWords('これはペンです', ['これ', 'は', 'やま'])
    expect(segs.map(s => s.key)).toEqual(['これ', 'は', null])
    expect(shown(segs)).toBe('これはペンです')
  })
})

describe('Jede Satzkarte und jeder Satzbau ist ganz antippbar', () => {
  it.each(SENTENCES.map(s => [s.id]))('%s', id => {
    const s = sentenceInfo(sentenceKey(id))
    const segs = sentenceSegments(s)
    // Angezeigt wird genau der Satz der Rückseite …
    expect(shown(segs)).toBe(s.furi ? furiText(s.furi) : s.jp)
    // … jede Kachel ist ein antippbares Wort mit Eintrag …
    const keys = segs.filter(x => x.key).map(x => x.key)
    expect(keys.join('')).toBe(s.tiles.join(''))
    for (const k of keys) expect(lookupWord(k), `${id}: „${k}“ fehlt im Glossar`).not.toBeNull()
    // … und zwischen den Wörtern steht nur Leerraum oder Satzzeichen.
    for (const x of segs.filter(x => !x.key)) expect(x.parts.map(p => p.t).join('')).toMatch(/^[\s　。、，,.！？!?「」『』・…]+$/)
  })
  it('alle Kapitel-Satzbau-Lösungen', () => {
    const missing = []
    CHAPTERS.forEach(c => c.steps.forEach(st => {
      if (st.kind !== 'build') return
      const segs = segmentWords(st.answer.join(''), st.answer)
      expect(segs.every(x => x.key)).toBe(true)
      st.answer.forEach(t => { if (!lookupWord(t)) missing.push(`${c.id}: ${t}`) })
    }))
    expect(missing).toEqual([])
  })
})

describe('Wortkarte aus Tokens (Lernseiten, Story)', () => {
  it('Token-Angaben gehen vor, Lesung und Umschrift kommen dazu', () => {
    const w = tokenInfo({ t: '見えます', r: 'みえます', de: 'zu sehen sein', b: 'Verb, höflich (見える)' })
    expect(w).toMatchObject({ reading: 'みえます', romaji: 'miemasu', de: 'zu sehen sein', b: 'Verb, höflich (見える)' })
  })
  it('Anzeige-Umschrift am Token (は → wa) bleibt', () => {
    expect(tokenInfo({ t: 'は', r: 'wa', de: '(Thema)' }).romaji).toBe('wa')
  })
  it('Partikel は vorn in einer Fügung: Umschrift und Aussprache „wa“', () => {
    expect(kanaToRomaji('ではありません')).toBe('dewa arimasen')
    expect(kanaToRomaji('はいけません')).toBe('wa ikemasen')
    expect(wordSpeech(tokenInfo({ t: 'はいけません', de: 'darf nicht' }))).toBe('わいけません')
    expect(kanaToRomaji('はなします')).toBe('hanashimasu')
    expect(kanaToRomaji('はいります')).toBe('hairimasu')
    expect(kanaToRomaji('ではない')).toBe('dewa nai')
  })
  it('Token ohne Bedeutung (Satzzeichen) → null', () => {
    expect(tokenInfo({ t: '。' })).toBeNull()
  })
  it.each([
    ['見えます', 'みえます', [{ t: '見', r: 'み' }, { t: 'えます' }]],
    ['お茶', 'おちゃ', [{ t: 'お' }, { t: '茶', r: 'ちゃ' }]],
    ['日本', 'にほん', [{ t: '日本', r: 'にほん' }]],
    ['きれい', undefined, [{ t: 'きれい' }]],
    ['は', 'wa', [{ t: 'は' }]],
    ['乗り換え', 'のりかえ', [{ t: '乗', r: 'の' }, { t: 'り' }, { t: '換', r: 'か' }, { t: 'え' }]],
    ['朝ご飯', 'あさごはん', [{ t: '朝', r: 'あさ' }, { t: 'ご' }, { t: '飯', r: 'はん' }]],
    ['お手洗い', 'おてあらい', [{ t: 'お' }, { t: '手洗', r: 'てあら' }, { t: 'い' }]],
  ])('Furigana-Teile: %s', (t, r, parts) => expect(tokenRuby(t, r)).toEqual(parts))

  const SOURCES = [
    ...Object.entries(STORY_TOKENS).map(([k, toks]) => [`Story ${k}`, toks]),
    ...WORD_BLOCKS.flatMap(b => b.words.map(w => [`Wort ${w.kanji}`, w.ex.tokens])),
    ...GRAMMAR.flatMap(g => (g.examples || []).filter(e => e.tokens).map(e => [`Grammatik ${g.id} ${e.jp}`, e.tokens])),
  ]
  it.each(SOURCES)('%s: jedes antippbare Kanji-Wort hat eine Lesung, Furigana gehen auf', (_, toks) => {
    for (const t of toks.filter(x => x.de)) {
      const w = tokenInfo(t)
      if (/[一-龯々]/.test(t.t)) expect(w.reading, t.t).toBeTruthy()
      expect(tokenRuby(t.t, t.r).map(p => p.t).join('')).toBe(t.t)
    }
  })
})
