import { describe, it, expect } from 'vitest'
import { tokenize, distractorTiles, distractorCandidates } from './buildTiles.js'
import { CHAPTERS } from '../data/chapters.js'
import { SENTENCES } from '../data/sentences.js'
import { sentenceTiles } from './sentences.js'

// Stufe 7: Kacheln für Satzkarten und Ablenker für alle Satzbau-Schritte.

// Kleiner deterministischer Zufall (LCG) für reproduzierbare Tests.
const seeded = (seed = 1) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }

const allBuildAnswers = [
  ...CHAPTERS.flatMap(c => c.steps.filter(s => s.kind === 'build').map(s => s.answer)),
  ...SENTENCES.map(sentenceTiles),
]

describe('tokenize', () => {
  it('trennt an Satzzeichen/Leerraum, dann Partikeln, です und die Fragepartikel ab', () => {
    expect(tokenize('すみません、えきは どこですか？')).toEqual(['すみません', 'えき', 'は', 'どこ', 'です', 'か'])
    expect(tokenize('ドイツからです。')).toEqual(['ドイツ', 'から', 'です'])
    expect(tokenize('じゃあ、これを ください。')).toEqual(['じゃあ', 'これ', 'を', 'ください'])
    expect(tokenize('りんごをください。')).toEqual(['りんご', 'を', 'ください'])
    expect(tokenize('魚を 食べたいです。')).toEqual(['魚', 'を', '食べたい', 'です'])
    expect(tokenize('そうですね。')).toEqual(['そう', 'です', 'ね'])
  })
  it('lässt Wörter ganz, die nur zufällig auf eine Partikel enden', () => {
    expect(tokenize('こんにちは。')).toEqual(['こんにちは'])
    expect(tokenize('タクシーを よんで ください')).toEqual(['タクシー', 'を', 'よんで', 'ください'])
    expect(tokenize('ちょっと 待ってください。')).toEqual(['ちょっと', '待って', 'ください'])
    expect(tokenize('しずかです')).toEqual(['しずか', 'です'])   // か nur nach です/ます …
  })
  it('leer/undefiniert → keine Kacheln', () => {
    expect(tokenize('')).toEqual([])
    expect(tokenize(undefined)).toEqual([])
  })
})

describe('distractorTiles', () => {
  it('Ablenker ≠ jede Lösungskachel – für alle Kapitel-Satzbau-Schritte und alle Satzkarten', () => {
    for (const answer of allBuildAnswers) {
      for (const d of distractorCandidates(answer)) expect(answer, `${answer.join('')} / ${d}`).not.toContain(d)
    }
  })
  it('höchstens max (Standard 2), ohne Doppelte', () => {
    for (const answer of allBuildAnswers) {
      const d = distractorTiles(answer, { rng: seeded(7) })
      expect(d.length).toBeLessThanOrEqual(2)
      expect(new Set(d).size).toBe(d.length)
      expect(distractorTiles(answer, { rng: seeded(7), max: 1 }).length).toBeLessThanOrEqual(1)
      expect(distractorTiles(answer, { rng: seeded(7), max: 0 })).toEqual([])
    }
  })
  it('deterministisch mit demselben rng', () => {
    const answer = ['猫', 'が', '魚', 'を', '見ます']
    expect(distractorTiles(answer, { rng: seeded(3) })).toEqual(distractorTiles(answer, { rng: seeded(3) }))
  })
  it('die meisten Satzbau-Schritte bekommen mindestens einen Ablenker', () => {
    const withAny = allBuildAnswers.filter(a => distractorCandidates(a).length > 0).length
    expect(withAny / allBuildAnswers.length).toBeGreaterThan(0.75)
  })
  it('falsche Partikel bzw. Verbform', () => {
    expect(distractorCandidates(['水', 'を', '飲みます'])).toEqual(['に', '飲みません', '飲みました'])
    expect(distractorCandidates(['昨日', 'は', '雨', 'でした'])).toEqual(['を', 'です'])
    expect(distractorCandidates(['明日', '公園', 'へ', '行きましょう'])).toEqual(['で', '行きました'])
    expect(distractorCandidates(['にく', 'は', 'たべません'])).toEqual(['たべます'])
  })
  it('konservativ: kein Tausch, der eine andere richtige Lösung ergäbe', () => {
    // は↔が: beides oft richtig (山は高い / 山が高い) → nie
    expect(distractorCandidates(['山', 'が', '高い', 'です'])).not.toContain('は')
    expect(distractorCandidates(['これ', 'は', '山', 'です'])).not.toContain('が')
    // に↔へ beim Gehen: beides richtig → kein へ, kein で statt に bei 行きます
    expect(distractorCandidates(['上', 'に', '行きます'])).toEqual(['行きません', '行きました'])
    // は → を bei transitiven Verben wäre richtig (にくを たべません) → nicht
    expect(distractorCandidates(['にく', 'は', 'たべません'])).not.toContain('を')
    // が → を bei 好き/分かる/Potential geht umgangssprachlich durch → nicht
    expect(distractorCandidates(['青い', '色', 'が', '好き', 'です'])).not.toContain('を')
    expect(distractorCandidates(['ホテル', 'が', 'わかりません'])).not.toContain('を')
    expect(distractorCandidates(['えいご', 'が', 'はなせます', 'か'])).not.toContain('を')
    // で → を bei Bitten: „ホットを おねがいします“ ginge auch
    expect(distractorCandidates(['ホット', 'で', 'おねがいします'])).toEqual([])
    // に → で vor あります: „ちずで あります“ wäre die Kopula である
    expect(distractorCandidates(['これ', 'は', 'ちず', 'に', 'あります', 'か'])).not.toContain('で')
    // keine Verneinung vor か (〜ませんか ist eine höfliche Frage/Einladung)
    expect(distractorCandidates(['お茶', 'が', 'あります', 'か'])).not.toContain('ありません')
    expect(distractorCandidates(['いっしょに', '歌いません', 'か'])).toEqual([])
    // です → でした nicht vor か/ね (どこでしたか, そうでしたね sind richtig)
    expect(distractorCandidates(['出口', 'は', 'どこ', 'です', 'か'])).not.toContain('でした')
    expect(distractorCandidates(['そう', 'です', 'ね'])).toEqual([])
    // feste Wendungen bleiben – auch in Kanji-Schreibung (g23)
    expect(distractorCandidates(['はい', 'おねがいします'])).toEqual([])
    expect(distractorCandidates(['ビール', 'を', '3本', 'お願いします'])).toEqual(['に'])
    // を → に bei 撮る: 写真に撮る („im Foto festhalten“) ist richtig (g26, g27)
    expect(distractorCandidates(['写真', 'を', '撮って', 'もいいですか'])).not.toContain('に')
    expect(distractorCandidates(['ここ', 'で', '写真', 'を', '撮って', 'はいけません'])).not.toContain('に')
  })
})
