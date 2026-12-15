import { describe, it, expect } from 'vitest'
import { LESSONS, KANA_LESSONS, KANA_LESSON_BY_ID, HX1, EXTRA_LESSONS, KANA_DATA } from '../data/kana.js'
import { PATH } from '../data/path.js'
import { completedKanaList, totalKanaCount } from './kanaStats.js'
import { learnedItems } from './learned.js'
import { nodeCardKeys } from './reviewPlan.js'
import { stationCardSummary } from './today.js'
import { pathNodeMeta } from './path.js'
import { worldOfKana } from './canDo.js'
import {
  wordChars, kanaLessonOrder, knownAt, readableAt, wordPool, lessonWordQuiz, WORD_QUIZ_OPTIONS,
} from './kanaQuiz.js'

// Fester Zufall (LCG), damit die Quiz-Tests reproduzierbar sind.
const seeded = (seed = 1) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }

describe('Wortlisten je Kana-Lektion (Datentest)', () => {
  it('jede Lektion h1–h10, k2–k10 und hx1 hat 4–6 Wörter mit Bedeutung und Bild; k1 bewusst keine', () => {
    // k1 (アイウエオ): kein gebräuchliches Wort nur aus Vokalen → Zeichen-Quiz (QuizStep).
    expect(KANA_LESSON_BY_ID.k1.words).toEqual([])
    for (const l of KANA_LESSONS) {
      if (l.id === 'k1') continue
      expect(l.words.length, l.id).toBeGreaterThanOrEqual(4)
      expect(l.words.length, l.id).toBeLessThanOrEqual(6)
      for (const w of l.words) {
        expect(w.kana, l.id).toBeTruthy()
        expect(w.de, `${l.id} ${w.kana}`).toBeTruthy()
        expect(w.emoji, `${l.id} ${w.kana}`).toBeTruthy()
      }
    }
  })
  it('keine Dubletten innerhalb einer Lektion (weder Kana noch Bedeutung)', () => {
    for (const l of KANA_LESSONS) {
      expect(new Set(l.words.map(w => w.kana)).size, l.id).toBe(l.words.length)
      expect(new Set(l.words.map(w => w.de)).size, l.id).toBe(l.words.length)
    }
  })
  it('jedes Wort nutzt nur bekannte Zeichen (Lektion + frühere derselben Schrift, Pfad-Reihenfolge; ゛゜/kleine Zeichen/ー ab hx1)', () => {
    const bad = []
    for (const l of KANA_LESSONS) for (const w of l.words) if (!readableAt(w.kana, l.id)) bad.push(`${l.id}: ${w.kana}`)
    expect(bad).toEqual([])
  })
  it('Hiragana-Wörter nur Hiragana, Katakana-Wörter nur Katakana', () => {
    for (const l of KANA_LESSONS) for (const w of l.words) {
      const re = l.script === 'Katakana' ? /^[\u30A0-\u30FF]+$/ : /^[\u3040-\u309F]+$/
      expect(w.kana, l.id).toMatch(re)
    }
  })
  it('Wörter vor hx1 kommen ohne ゛゜, kleine Zeichen und ー aus', () => {
    const order = kanaLessonOrder()
    const hx = order.indexOf('hx1')
    for (const id of order.slice(0, hx)) for (const w of KANA_LESSON_BY_ID[id].words) expect(wordChars(w.kana).needsHx, `${id} ${w.kana}`).toBe(false)
  })
})

describe('Bekannte Zeichen und Lesbarkeit', () => {
  it('Pfad-Reihenfolge: h1–h3, hx1, h4 …, dann k1 …', () => {
    const order = kanaLessonOrder()
    expect(order.slice(0, 5)).toEqual(['h1', 'h2', 'h3', 'hx1', 'h4'])
    expect(order).toHaveLength(21)
  })
  it('wordChars zerlegt ゛/゜ und trennt kleine Zeichen und ー ab', () => {
    expect(wordChars('がっこう')).toEqual({ base: ['か', 'こ', 'う'], needsHx: true })
    expect(wordChars('きっぷ')).toEqual({ base: ['き', 'ふ'], needsHx: true })
    expect(wordChars('コーヒー')).toEqual({ base: ['コ', 'ヒ'], needsHx: true })
    expect(wordChars('いえ')).toEqual({ base: ['い', 'え'], needsHx: false })
  })
  it('kleine Katakana verlangen ihr Grundzeichen (ュ → ユ, ッ → ツ)', () => {
    expect(wordChars('メニュー')).toEqual({ base: ['メ', 'ニ', 'ユ'], needsHx: true })
    expect(wordChars('チケット').base).toContain('ツ')
    expect(readableAt('メニュー', 'k7')).toBe(false)   // ユ kommt erst in k8
    expect(readableAt('メニュー', 'k8')).toBe(true)
  })
  it('knownAt: nur dieselbe Schrift, hx1 ab seiner Position', () => {
    expect([...knownAt('h2').chars].sort()).toEqual([...'あいうえおかきくけこ'].sort())
    expect(knownAt('h3').hx).toBe(false)
    expect(knownAt('hx1').hx).toBe(true)
    expect(knownAt('k1').chars.has('あ')).toBe(false)
    expect(knownAt('k1').chars.has('ア')).toBe(true)
  })
  it('readableAt: がっこう ab hx1, でんしゃ dort nur zum Hören, Katakana nie in Hiragana-Lektionen', () => {
    expect(readableAt('がっこう', 'h3')).toBe(false)
    expect(readableAt('がっこう', 'hx1')).toBe(true)
    expect(readableAt('でんしゃ', 'hx1')).toBe(false)
    expect(readableAt('でんしゃ', 'h10')).toBe(true)
    expect(readableAt('タクシー', 'hx1')).toBe(false)
    expect(readableAt('タクシー', 'k4')).toBe(true)
  })
  it('hx1-Erklärkarten: jedes Phänomen mit 2–3 Beispielen, darunter lesbare und „zum Hören“', () => {
    expect(HX1.cards.map(c => c.id)).toEqual(['dakuten', 'handakuten', 'yoon', 'sokuon', 'choon'])
    const flags = HX1.cards.flatMap(c => c.examples.map(ex => readableAt(ex.kana, 'hx1')))
    for (const c of HX1.cards) {
      expect(c.examples.length, c.id).toBeGreaterThanOrEqual(2)
      expect(c.examples.length, c.id).toBeLessThanOrEqual(3)
    }
    expect(flags).toContain(true)
    expect(flags).toContain(false)
  })
})

describe('hx1 bringt keine Einzel-Kana-Karten', () => {
  it('hx1 steht nicht in LESSONS, hat keine Zeichen und keine Strichdaten', () => {
    expect(LESSONS.map(l => l.id)).not.toContain('hx1')
    expect(EXTRA_LESSONS.map(l => l.id)).toEqual(['hx1'])
    expect(HX1.kana).toEqual([])
    expect(HX1.strokes).toBeUndefined()
  })
  it('completedKanaList/learnedItems planen für hx1 nichts Neues ein; 92 Kana bleiben 92', () => {
    expect(completedKanaList(['hx1'])).toEqual([])
    expect(learnedItems({ completedLessons: ['hx1'] })).toEqual([])
    expect(completedKanaList(['h1', 'hx1'])).toEqual(completedKanaList(['h1']))
    expect(totalKanaCount()).toBe(92)
    expect(Object.keys(KANA_DATA)).toHaveLength(92)
  })
  it('Station hx1: keine Karteikarten, eigenes Gesicht, kein Kana-Welt-Eintrag', () => {
    const node = PATH.find(n => n.id === 'hx1')
    expect(nodeCardKeys(node)).toEqual([])
    expect(stationCardSummary(node, { completedLessons: ['hx1'], srs: {} })).toMatchObject({ total: 0, due: 0 })
    expect(pathNodeMeta(node).face).toBe('が')
    expect(Object.keys(worldOfKana())).toHaveLength(92)
  })
})

describe('lessonWordQuiz – Wort hören / Wort lesen', () => {
  for (const l of KANA_LESSONS) {
    it(`${l.id}: jedes Wort einmal, abwechselnd, 3–4 Optionen ohne Doppelte, Ablenker aus bekannten Wörtern`, () => {
      const quiz = lessonWordQuiz(l, seeded(l.id.length + 7))
      expect(quiz.map(q => q.word.kana).sort()).toEqual(l.words.map(w => w.kana).sort())
      quiz.forEach((q, i) => { if (i > 0) expect(q.kind).not.toBe(quiz[i - 1].kind) })
      const pool = new Set(wordPool(l.id).map(w => w.kana))
      for (const q of quiz) {
        expect(q.options.length).toBeGreaterThanOrEqual(3)
        expect(q.options.length).toBeLessThanOrEqual(WORD_QUIZ_OPTIONS)
        expect(q.options.filter(o => o.kana === q.word.kana)).toHaveLength(1)
        expect(new Set(q.options.map(o => o.kana)).size).toBe(q.options.length)
        expect(new Set(q.options.map(o => o.de)).size).toBe(q.options.length)
        if (q.kind === 'read') {
          expect(new Set(q.options.map(o => o.emoji)).size, q.word.kana).toBe(q.options.length)
          for (const o of q.options) for (const x of q.options) expect((o.near || []).includes(x.kana), `${o.kana}/${x.kana}`).toBe(false)
        }
        for (const o of q.options) {
          expect(pool.has(o.kana), o.kana).toBe(true)
          expect(readableAt(o.kana, l.id), o.kana).toBe(true)
        }
      }
    })
  }
  it('Lesen → Bedeutung: keine sinnverwandten oder bildgleichen Ablenker (アイス/アイスクリーム, パン/トースト)', () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const id of ['k9', 'k10', 'k6']) {
        for (const q of lessonWordQuiz(KANA_LESSON_BY_ID[id], seeded(seed)).filter(x => x.kind === 'read')) {
          const kana = q.options.map(o => o.kana)
          expect(kana.includes('アイス') && kana.includes('アイスクリーム')).toBe(false)
          expect(kana.includes('パン') && kana.includes('トースト')).toBe(false)
          expect(kana.includes('ココア') && kana.includes('コーヒー')).toBe(false)
        }
      }
    }
  })
  it('beide Formate kommen vor', () => {
    const kinds = new Set(lessonWordQuiz(KANA_LESSON_BY_ID.h3, seeded(3)).map(q => q.kind))
    expect([...kinds].sort()).toEqual(['hear', 'read'])
  })
  it('ohne Wörter: leeres Quiz (LessonPlayer fällt auf Zeichen → Romaji zurück)', () => {
    expect(lessonWordQuiz({ id: 'x', kana: ['あ'], words: [] })).toEqual([])
    expect(lessonWordQuiz(null)).toEqual([])
  })
})
