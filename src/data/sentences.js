// ─── Kernsätze: die Satzkarten der Wiederholung ──────────────────────────────
// Jeder Satz wird zu EINER SRS-Karte mit dem Schlüssel `s:<id>` (lib/sentences.js:
// sentenceKey). Die ID ist von Hand vergeben und STABIL: Der Lernstand hängt an ihr,
// nicht am Text – Furigana-, Leerzeichen- oder Satzzeichen-Korrekturen am Satz lassen
// keine Karte verwaisen. Eine ID darf daher nie umbenannt oder gelöscht werden
// (Schnappschuss in src/data/sentences.test.js); neue Sätze nur ergänzen.
//
// Felder:
//   id       stabile ID ([a-z0-9-]+)
//   jp       der Satz GENAU wie in der Quelle (Schreibweise, Leerzeichen, Satzzeichen)
//   kana     Lesung in Kana (für die Rückseite und den Abgleich beim Sprechen)
//   de       deutsche Bedeutung, aus der Quelle übernommen (answerDe, Prompt, tr, de)
//   say      nur wo der vertonte Text vom jp abweicht: Kapitel-Satzbau spricht die
//            Kachel-Lesungen zusammen (scripts/generate-audio.mjs: addBuild), z. B.
//            „これはやまです“ statt „これは山です。“. Sonst wird jp gesprochen.
//   tiles    nur wo die automatische Zerlegung (lib/buildTiles.js: tokenize) zu grob ist
//   source   woher der Satz stammt:
//              { type: 'dialog',  id: 'd4', turn }   Antwort einer Szene (data/dialogs.js)
//              { type: 'chapter', id: 'c8', step }   build- oder dialog-Schritt (data/chapters.js)
//              { type: 'phrase',  id: <jp> }         Reise-Satz (data/phrases.js; Schlüssel = jp)
//              { type: 'everyday' }                  Alltagssatz, der nur hier steht (Stufe 12)
//   furi     (optional) derselbe Satz mit Kanji, Lesung in Klammern: „駅(えき)は どこですか？“.
//            Nur Anzeige – gesprochen und gebaut wird jp. Szenen-Antworten bekommen ihre
//            Kanji automatisch (lib/sentences.js: sentenceFuri).
//   must     (optional) Wort (in Hiragana), das beim Sprechen vorkommen muss – die Zahl in
//            „Zwei davon, bitte.“: sonst gälte auch „drei davon“ als ähnlich genug
//   hearOnly (optional) sagt das GEGENÜBER (温めますか？): nur Hören, nie selbst bauen/sprechen
//   group    (optional) Sätze, die sich beim Hören gegenseitig als Ablenker dienen
//            (group 'preis': sonst verriete schon das Wort „Yen“ die Antwort)
//   station  Reise-Station, deren Abschluss die Karte freischaltet (Szene/Kapitel-ID,
//            bei Phrasen die thematisch passende Szene). null = nur im Satzbuch, nicht
//            automatisch eingeplant.
//   slots    (optional) austauschbare Nomen – heute ungenutzt; Phrasen mit ○○ oder „/“
//            sind deshalb (noch) nicht dabei.
//
// AUDIO: Sätze aus Szenen, Kapiteln und Phrasen bringen KEINEN neuen Text mit (say bzw. jp
// ist über die Quelle vertont). Alltagssätze ('everyday') vertont scripts/generate-audio.mjs
// direkt von hier. Jeder Satz hat damit ein Studio-MP3 – geprüft in
// src/data/sentences.test.js gegen die Quelle und gegen public/audio/manifest.json.
//
// phrases.js bleibt vorerst als eigene Datei bestehen (Audio-Skript und das Nachschlagen
// in Mein Japanisch lesen sie); die Phrasen-Sätze hier verweisen per source auf sie.
// Ein-Wort-Wendungen (こんにちは, どうも …) sind keine Satzkarten – sie bleiben im
// Nachschlagen.
export const SENTENCES = [
  // ── Szenen: Antworten (data/dialogs.js) ──
  { id: 'gruss-name', jp: 'クラウスです。', kana: 'クラウスです。', de: 'Ich bin Klaus.', source: { type: 'dialog', id: 'd1', turn: 1 }, station: 'd1' },
  { id: 'gruss-herkunft', jp: 'ドイツからです。', kana: 'ドイツからです。', de: 'Ich komme aus Deutschland.', source: { type: 'dialog', id: 'd1', turn: 2 }, station: 'd1' },
  { id: 'taxi-hotel', jp: 'ホテルまで おねがいします。', kana: 'ホテルまで おねがいします。', de: 'Zum Hotel, bitte.', source: { type: 'dialog', id: 'd2', turn: 0 }, station: 'd2' },
  { id: 'preis-was-kostet', jp: 'いくらですか？', kana: 'いくらですか？', de: 'Was kostet das?', source: { type: 'dialog', id: 'd2', turn: 2 }, station: 'd2' },
  { id: 'hotel-checkin', jp: 'チェックイン おねがいします。', kana: 'チェックイン おねがいします。', de: 'Einchecken, bitte.', source: { type: 'dialog', id: 'd3', turn: 0 }, station: 'd3' },
  { id: 'hotel-bitte-sehr', jp: 'はい、どうぞ。', kana: 'はい、どうぞ。', de: 'Ja, bitte sehr.', source: { type: 'dialog', id: 'd3', turn: 2 }, station: 'd3' },
  { id: 'restaurant-menue', jp: 'メニューを ください。', kana: 'メニューを ください。', de: 'Die Speisekarte, bitte.', source: { type: 'dialog', id: 'd4', turn: 1 }, station: 'd4' },
  { id: 'restaurant-wasser', jp: 'おみずを ください。', kana: 'おみずを ください。', de: 'Wasser, bitte.', source: { type: 'dialog', id: 'd4', turn: 2 }, station: 'd4' },
  { id: 'restaurant-rechnung', jp: 'おかいけい おねがいします。', kana: 'おかいけい おねがいします。', de: 'Die Rechnung, bitte.', source: { type: 'dialog', id: 'd4', turn: 3 }, station: 'd4' },
  { id: 'cafe-kaffee', jp: 'コーヒーを ください。', kana: 'コーヒーを ください。', de: 'Einen Kaffee, bitte.', source: { type: 'dialog', id: 'd5', turn: 0 }, station: 'd5' },
  { id: 'cafe-heiss', jp: 'ホットで おねがいします。', kana: 'ホットで おねがいします。', de: 'Heiß, bitte.', source: { type: 'dialog', id: 'd5', turn: 1 }, station: 'd5' },
  { id: 'cafe-das-ist-alles', jp: 'はい、いじょうです。', kana: 'はい、いじょうです。', de: 'Ja, das ist alles.', source: { type: 'dialog', id: 'd5', turn: 2 }, station: 'd5' },
  { id: 'weg-bahnhof', jp: 'すみません、えきは どこですか？', kana: 'すみません、えきは どこですか？', de: 'Entschuldigung, wo ist der Bahnhof?', source: { type: 'dialog', id: 'd6', turn: 0 }, station: 'd6' },
  { id: 'zug-tokyo', jp: 'とうきょうまで おねがいします。', kana: 'とうきょうまで おねがいします。', de: 'Nach Tokyo, bitte.', source: { type: 'dialog', id: 'd7', turn: 0 }, station: 'd7' },
  { id: 'zug-einfach', jp: 'かたみちで おねがいします。', kana: 'かたみちで おねがいします。', de: 'Einfach, bitte.', source: { type: 'dialog', id: 'd7', turn: 1 }, station: 'd7' },
  { id: 'laden-was-kostet-das', jp: 'これは いくらですか？', kana: 'これは いくらですか？', de: 'Was kostet das hier?', source: { type: 'dialog', id: 'd8', turn: 0 }, station: 'd8' },
  { id: 'laden-das-nehme-ich', jp: 'じゃあ、これを ください。', kana: 'じゃあ、これを ください。', de: 'Dann nehme ich das, bitte.', source: { type: 'dialog', id: 'd8', turn: 1 }, station: 'd8' },
  { id: 'laden-ja-bitte', jp: 'はい、おねがいします。', kana: 'はい、おねがいします。', de: 'Ja, bitte.', source: { type: 'dialog', id: 'd8', turn: 2 }, station: 'd8' },
  { id: 'hilfe-verlaufen', jp: 'みちに まよいました。', kana: 'みちに まよいました。', de: 'Ich habe mich verlaufen.', source: { type: 'dialog', id: 'd9', turn: 0 }, station: 'd9' },
  { id: 'hilfe-hotel-finden', jp: 'ホテルが わかりません。', kana: 'ホテルが わかりません。', de: 'Ich finde mein Hotel nicht.', source: { type: 'dialog', id: 'd9', turn: 1 }, station: 'd9' },
  { id: 'hilfe-danke', jp: 'ありがとうございます、たすかります。', kana: 'ありがとうございます、たすかります。', de: 'Vielen Dank, das hilft mir sehr.', source: { type: 'dialog', id: 'd9', turn: 2 }, station: 'd9' },

  // ── Kapitel: Antworten in Gesprächs-Schritten (data/chapters.js, kind 'dialog') ──
  { id: 'tee-bitte', jp: 'お茶、おねがいします。', kana: 'おちゃ、おねがいします。', de: 'Tee, bitte.', source: { type: 'chapter', id: 'c2', step: 11 }, station: 'c2' },
  { id: 'ja-ich-trinke', jp: 'はい、飲みます。', kana: 'はい、のみます。', de: 'Ja, ich trinke.', source: { type: 'chapter', id: 'c6', step: 11 }, station: 'c6' },
  { id: 'fisch-essen-moechte', jp: '魚を 食べたいです。', kana: 'さかなを たべたいです。', de: 'Ich möchte Fisch essen.', source: { type: 'chapter', id: 'c8', step: 12 }, station: 'c8' },
  { id: 'gibt-es-wasser', jp: '水が ありますか？', kana: 'みずが ありますか？', de: 'Gibt es Wasser?', source: { type: 'chapter', id: 'c9', step: 12 }, station: 'c9' },
  { id: 'vor-dem-tempel', jp: '寺の前です。', kana: 'てらの まえです。', de: 'Vor dem Tempel.', tiles: ['寺', 'の', '前', 'です'], source: { type: 'chapter', id: 'c14', step: 12 }, station: 'c14' },
  { id: 'moment-bitte', jp: 'ちょっと 待ってください。', kana: 'ちょっと まってください。', de: 'Einen Moment, bitte warten Sie.', source: { type: 'chapter', id: 'c16', step: 11 }, station: 'c16' },
  { id: 'ja-habe-ich', jp: 'はい、あります。', kana: 'はい、あります。', de: 'Ja, habe ich.', source: { type: 'chapter', id: 'c18', step: 14 }, station: 'c18' },
  { id: 'aepfel-bitte', jp: 'りんごをください。', kana: 'りんごをください。', de: 'Äpfel, bitte.', source: { type: 'chapter', id: 'c22', step: 14 }, station: 'c22' },
  { id: 'zustimmung-stimmt', jp: 'そうですね。', kana: 'そうですね。', de: 'Ja, stimmt.', source: { type: 'chapter', id: 'c23', step: 14 }, station: 'c23' },
  { id: 'einladung-ja', jp: 'はい、行きましょう！', kana: 'はい、いきましょう！', de: 'Ja, gehen wir!', source: { type: 'chapter', id: 'c26', step: 14 }, station: 'c26' },
  { id: 'ja-lecker', jp: 'はい、おいしいです！', kana: 'はい、おいしいです！', de: 'Ja, sehr lecker!', source: { type: 'chapter', id: 'c27', step: 14 }, station: 'c27' },
  { id: 'berge-lieber', jp: '山のほうが好きです。', kana: 'やまの ほうが すきです。', de: 'Die Berge mag ich lieber.', tiles: ['山', 'の', 'ほう', 'が', '好き', 'です'], source: { type: 'chapter', id: 'c28', step: 15 }, station: 'c28' },

  // ── Kapitel: Satzbau-Schritte (data/chapters.js, kind 'build'; jp = tr, Kacheln = answer) ──
  { id: 'das-ist-ein-berg', jp: 'これは山です。', kana: 'これは やまです。', say: 'これはやまです', de: 'Das ist ein Berg.', source: { type: 'chapter', id: 'c3', step: 10 }, station: 'c3' },
  { id: 'himmel-schauen', jp: '空を見ます。', kana: 'そらを みます。', say: 'そらを見ます', de: 'Ich schaue in den Himmel.', source: { type: 'chapter', id: 'c3', step: 13 }, station: 'c3' },
  { id: 'das-ist-ein-stern', jp: 'これは星です。', kana: 'これは ほしです。', say: 'これはほしです', de: 'Das ist ein Stern.', source: { type: 'chapter', id: 'c3', step: 14 }, station: 'c3' },
  { id: 'hund-rennt', jp: '犬が走ります。', kana: 'いぬが はしります。', say: 'いぬが走ります', de: 'Der Hund rennt.', source: { type: 'chapter', id: 'c4', step: 11 }, station: 'c4' },
  { id: 'katze-sieht-fisch', jp: '猫が魚を見ます。', kana: 'ねこが さかなを みます。', say: 'ねこがさかなを見ます', de: 'Die Katze sieht den Fisch.', source: { type: 'chapter', id: 'c4', step: 13 }, station: 'c4' },
  { id: 'hund-am-fluss', jp: '犬が川にいます。', kana: 'いぬが かわに います。', say: 'いぬがかわにいます', de: 'Der Hund ist am Fluss.', source: { type: 'chapter', id: 'c4', step: 15 }, station: 'c4' },
  { id: 'hand-tut-weh', jp: '手が痛いです。', kana: 'てが いたいです。', say: 'てが痛いです', de: 'Die Hand tut weh.', source: { type: 'chapter', id: 'c5', step: 11 }, station: 'c5' },
  { id: 'berg-ist-hoch', jp: '山が高いです。', kana: 'やまが たかいです。', say: 'やまがたかいです', de: 'Der Berg ist hoch.', source: { type: 'chapter', id: 'c5', step: 13 }, station: 'c5' },
  { id: 'sterne-schoen', jp: '星がきれいです。', kana: 'ほしが きれいです。', say: 'ほしがきれいです', de: 'Die Sterne sind schön.', source: { type: 'chapter', id: 'c5', step: 14 }, station: 'c5' },
  { id: 'wasser-trinken', jp: '水を飲みます。', kana: 'みずを のみます。', say: 'みずを飲みます', de: 'Ich trinke Wasser.', source: { type: 'chapter', id: 'c6', step: 9 }, station: 'c6' },
  { id: 'berg-in-japan-frage', jp: 'これは日本の山ですか。', kana: 'これは にほんの やまですか。', say: 'これはにほんのやまですか', de: 'Ist das ein Berg in Japan?', source: { type: 'chapter', id: 'c6', step: 13 }, station: 'c6' },
  { id: 'sterne-schoen-frage', jp: '星はきれいですか。', kana: 'ほしは きれいですか。', say: 'ほしはきれいですか', de: 'Sind die Sterne schön?', source: { type: 'chapter', id: 'c6', step: 14 }, station: 'c6' },
  { id: 'ausgang-wo', jp: '出口はどこですか。', kana: 'でぐちは どこですか。', say: 'でぐちはどこですか', de: 'Wo ist der Ausgang?', source: { type: 'chapter', id: 'c7', step: 11 }, station: 'c7' },
  { id: 'ausgang-dort', jp: '出口はあそこです。', kana: 'でぐちは あそこです。', say: 'でぐちはあそこです', de: 'Der Ausgang ist dort drüben.', source: { type: 'chapter', id: 'c7', step: 14 }, station: 'c7' },
  { id: 'wasser-trinken-moechte', jp: '水を飲みたいです。', kana: 'みずを のみたいです。', say: 'みずを飲みたいです', de: 'Ich möchte Wasser trinken.', source: { type: 'chapter', id: 'c8', step: 11 }, station: 'c8' },
  { id: 'tokyo-essen-moechte', jp: '東京で食べたいです。', kana: 'とうきょうで たべたいです。', say: 'とうきょうで食べたいです', de: 'Ich möchte in Tokyo essen.', source: { type: 'chapter', id: 'c8', step: 13 }, station: 'c8' },
  { id: 'restaurant-essen', jp: 'レストランで食べます。', kana: 'レストランで たべます。', say: 'レストランでたべます', de: 'Ich esse im Restaurant.', source: { type: 'chapter', id: 'c8', step: 14 }, station: 'c8' },
  { id: 'laden-gibt-es', jp: '店があります。', kana: 'みせが あります。', say: 'みせがあります', de: 'Es gibt einen Laden.', source: { type: 'chapter', id: 'c9', step: 11 }, station: 'c9' },
  { id: 'grosser-laden', jp: '大きい店があります。', kana: 'おおきい みせが あります。', say: 'おおきいみせがあります', de: 'Es gibt einen großen Laden.', source: { type: 'chapter', id: 'c9', step: 13 }, station: 'c9' },
  { id: 'gibt-es-tee', jp: 'お茶がありますか。', kana: 'おちゃが ありますか。', say: 'おちゃがありますか', de: 'Gibt es Tee?', source: { type: 'chapter', id: 'c9', step: 14 }, station: 'c9' },
  { id: 'nach-oben', jp: '上に行きます。', kana: 'うえに いきます。', say: 'うえに行きます', de: 'Ich gehe nach oben.', source: { type: 'chapter', id: 'c10', step: 12 }, station: 'c10' },
  { id: 'haus-bis-bahnhof', jp: '家から駅まで行きます。', kana: 'いえから えきまで いきます。', say: 'いえからえきまで行きます', de: 'Ich gehe von zu Hause bis zum Bahnhof.', source: { type: 'chapter', id: 'c10', step: 14 }, station: 'c10' },
  { id: 'ausgang-unten', jp: '下に出口があります。', kana: 'したに でぐちが あります。', say: 'したにでぐちがあります', de: 'Unten gibt es einen Ausgang.', source: { type: 'chapter', id: 'c10', step: 15 }, station: 'c10' },
  { id: 'im-laden', jp: '店の中にいます。', kana: 'みせの なかに います。', say: 'みせのなかにいます', de: 'Ich bin im Laden.', source: { type: 'chapter', id: 'c11', step: 13 }, station: 'c11' },
  { id: 'toilette-rechts', jp: 'トイレは右です。', kana: 'トイレは みぎです。', say: 'トイレはみぎです', de: 'Die Toilette ist rechts.', source: { type: 'chapter', id: 'c11', step: 14 }, station: 'c11' },
  { id: 'tempel-anschauen', jp: '寺を見ましょう。', kana: 'てらを みましょう。', say: 'てらを見ましょう', de: 'Lass uns den Tempel anschauen.', source: { type: 'chapter', id: 'c12', step: 12 }, station: 'c12' },
  { id: 'tempel-tokyo-gehen', jp: '東京の寺に行きましょう。', kana: 'とうきょうの てらに いきましょう。', say: 'とうきょうのてらに行きましょう', de: 'Lass uns zum Tempel in Tokyo gehen.', source: { type: 'chapter', id: 'c12', step: 14 }, station: 'c12' },
  { id: 'grosser-tempel', jp: '大きい寺です。', kana: 'おおきい てらです。', say: 'おおきいてらです', de: 'Es ist ein großer Tempel.', source: { type: 'chapter', id: 'c12', step: 15 }, station: 'c12' },
  { id: 'tempel-osten', jp: '寺は東です。', kana: 'てらは ひがしです。', say: 'てらはひがしです', de: 'Der Tempel liegt im Osten.', source: { type: 'chapter', id: 'c13', step: 11 }, station: 'c13' },
  { id: 'katze-neben-tempel', jp: '猫は寺の隣です。', kana: 'ねこは てらの となりです。', say: 'ねこはてらのとなりです', de: 'Die Katze ist neben dem Tempel.', source: { type: 'chapter', id: 'c14', step: 11 }, station: 'c14' },
  { id: 'kostet-300-yen', jp: 'これは三百円です。', kana: 'これは さんびゃくえんです。', say: 'これは三百円です', de: 'Das kostet 300 Yen.', source: { type: 'chapter', id: 'c15', step: 12 }, station: 'c15' },
  { id: 'insgesamt-500-yen', jp: '全部で五百円です。', kana: 'ぜんぶで ごひゃくえんです。', say: 'ぜんぶで五百円です', de: 'Insgesamt sind das 500 Yen.', source: { type: 'chapter', id: 'c15', step: 14 }, station: 'c15' },
  { id: 'bitte-iss', jp: '食べてください。', kana: 'たべてください。', say: '食べてください', de: 'Bitte iss.', source: { type: 'chapter', id: 'c16', step: 10 }, station: 'c16' },
  { id: 'bitte-trinken', jp: '飲んでください。', kana: 'のんでください。', say: '飲んでください', de: 'Bitte trinken Sie.', source: { type: 'chapter', id: 'c16', step: 12 }, station: 'c16' },
  { id: 'ich-bin-student', jp: '私は学生です。', kana: 'わたしは がくせいです。', say: 'わたしはがくせいです', de: 'Ich bin Student.', source: { type: 'chapter', id: 'c17', step: 12 }, station: 'c17' },
  { id: 'freundin-auch-studentin', jp: '友達も学生です。', kana: 'ともだちも がくせいです。', say: 'ともだちもがくせいです', de: 'Meine Freundin ist auch Studentin.', source: { type: 'chapter', id: 'c17', step: 13 }, station: 'c17' },
  { id: 'bruder-und-schwester', jp: '兄と妹がいます。', kana: 'あにと いもうとが います。', say: 'あにといもうとがいます', de: 'Ich habe einen älteren Bruder und eine jüngere Schwester.', source: { type: 'chapter', id: 'c18', step: 12 }, station: 'c18' },
  { id: 'familienfoto', jp: '家族の写真です。', kana: 'かぞくの しゃしんです。', say: 'かぞくのしゃしんです', de: 'Das ist ein Foto der Familie.', source: { type: 'chapter', id: 'c18', step: 13 }, station: 'c18' },
  { id: 'morgen-park', jp: '明日公園へ行きましょう。', kana: 'あした こうえんへ いきましょう。', say: 'あしたこうえんへ行きましょう', de: 'Lass uns morgen in den Park gehen.', source: { type: 'chapter', id: 'c19', step: 12 }, station: 'c19' },
  { id: 'bibliothek-neben-bahnhof', jp: '図書館は駅の隣です。', kana: 'としょかんは えきの となりです。', say: 'としょかんはえきのとなりです', de: 'Die Bibliothek ist neben dem Bahnhof.', source: { type: 'chapter', id: 'c19', step: 13 }, station: 'c19' },
  { id: 'jetzt-9-uhr', jp: '今九時です。', kana: 'いま くじです。', say: 'いま九時です', de: 'Jetzt ist es 9 Uhr.', source: { type: 'chapter', id: 'c20', step: 12 }, station: 'c20' },
  { id: 'halb-zehn-gehen', jp: '九時半に行きましょう。', kana: 'くじはんに いきましょう。', say: '九時はんに行きましょう', de: 'Lass uns um halb zehn (9:30) gehen.', source: { type: 'chapter', id: 'c20', step: 13 }, station: 'c20' },
  { id: 'fruehstueck', jp: '朝ご飯を食べます。', kana: 'あさごはんを たべます。', say: 'あさごはんをたべます', de: 'Ich esse Frühstück.', source: { type: 'chapter', id: 'c21', step: 12 }, station: 'c21' },
  { id: 'schlafen-11-uhr', jp: '夜十一時に寝ます。', kana: 'よる じゅういちじに ねます。', say: 'よる十一時にねます', de: 'Nachts gehe ich um 11 Uhr schlafen.', source: { type: 'chapter', id: 'c21', step: 13 }, station: 'c21' },
  { id: 'aepfel-bananen-kaufen', jp: 'りんごとバナナを買います。', kana: 'りんごと バナナを かいます。', say: 'りんごとバナナをかいます', de: 'Ich kaufe Äpfel und Bananen (genau diese).', source: { type: 'chapter', id: 'c22', step: 12 }, station: 'c22' },
  { id: 'obst-kaufen', jp: '店で果物を買います。', kana: 'みせで くだものを かいます。', say: 'みせでくだものをかいます', de: 'Ich kaufe im Laden Obst.', source: { type: 'chapter', id: 'c22', step: 13 }, station: 'c22' },
  { id: 'heute-kalt', jp: '今日は寒いです。', kana: 'きょうは さむいです。', say: 'きょうはさむいです', de: 'Heute ist es kalt.', source: { type: 'chapter', id: 'c23', step: 12 }, station: 'c23' },
  { id: 'gestern-regen', jp: '昨日は雨でした。', kana: 'きのうは あめでした。', say: 'きのうはあめでした', de: 'Gestern war Regen.', source: { type: 'chapter', id: 'c23', step: 13 }, station: 'c23' },
  { id: 'blau-mag-ich', jp: '青い色が好きです。', kana: 'あおい いろが すきです。', say: 'あおいいろが好きです', de: 'Ich mag die blaue Farbe.', source: { type: 'chapter', id: 'c24', step: 13 }, station: 'c24' },
  { id: 'weisse-tasche', jp: '白いかばんを買いたいです。', kana: 'しろい かばんを かいたいです。', say: 'しろいかばんを買いたいです', de: 'Ich möchte eine weiße Tasche kaufen.', source: { type: 'chapter', id: 'c24', step: 14 }, station: 'c24' },
  { id: 'japanisches-buch', jp: '日本語の本を読みます。', kana: 'にほんごの ほんを よみます。', say: 'にほんごのほんをよみます', de: 'Ich lese ein japanisches Buch.', source: { type: 'chapter', id: 'c25', step: 13 }, station: 'c25' },
  { id: 'japanisch-sprechen', jp: '日本語を話します。', kana: 'にほんごを はなします。', say: 'にほんごをはなします', de: 'Ich spreche Japanisch.', source: { type: 'chapter', id: 'c25', step: 14 }, station: 'c25' },
  { id: 'zusammen-singen', jp: 'いっしょに歌いませんか。', kana: 'いっしょに うたいませんか。', say: 'いっしょに歌いませんか', de: 'Wollen wir nicht zusammen singen?', source: { type: 'chapter', id: 'c26', step: 12 }, station: 'c26' },
  { id: 'musik-hoeren', jp: '音楽を聞きます。', kana: 'おんがくを ききます。', say: 'おんがくをききます', de: 'Ich höre Musik.', source: { type: 'chapter', id: 'c26', step: 13 }, station: 'c26' },
  { id: 'feuerwerk-schauen', jp: '花火を見ています。', kana: 'はなびを みています。', say: 'はなびを見ています', de: 'Ich schaue gerade das Feuerwerk.', source: { type: 'chapter', id: 'c27', step: 12 }, station: 'c27' },
  { id: 'abendessen', jp: '晩ご飯を食べています。', kana: 'ばんごはんを たべています。', say: 'ばんごはんを食べています', de: 'Ich esse gerade Abendessen.', source: { type: 'chapter', id: 'c27', step: 13 }, station: 'c27' },
  { id: 'zug-schneller-bus', jp: '電車はバスより速いです。', kana: 'でんしゃは バスより はやいです。', say: 'でんしゃはバスよりはやいです', de: 'Der Zug ist schneller als der Bus.', source: { type: 'chapter', id: 'c28', step: 13 }, station: 'c28' },
  { id: 'tempel-ruhig', jp: '寺は静かです。', kana: 'てらは しずかです。', say: 'てらはしずかです', de: 'Der Tempel ist ruhig.', source: { type: 'chapter', id: 'c28', step: 14 }, station: 'c28' },

  // ── Reise-Sätze (data/phrases.js) – Station: die Szene, nach der sie Sinn ergeben ──
  { id: 'noch-einmal-bitte', jp: 'もういちど おねがいします', kana: 'もういちど おねがいします', furi: 'もう一度(いちど) お願(ねが)いします', de: 'Noch einmal, bitte', source: { type: 'phrase', id: 'もういちど おねがいします' }, station: 'd1' },
  { id: 'langsamer-bitte', jp: 'ゆっくり おねがいします', kana: 'ゆっくり おねがいします', furi: 'ゆっくり お願(ねが)いします', de: 'Langsamer, bitte', source: { type: 'phrase', id: 'ゆっくり おねがいします' }, station: 'd1' },
  { id: 'englisch-sprechen', jp: 'えいごが はなせますか？', kana: 'えいごが はなせますか？', furi: '英語(えいご)が 話(はな)せますか？', de: 'Sprechen Sie Englisch?', source: { type: 'phrase', id: 'えいごが はなせますか？' }, station: 'd1' },
  { id: 'taxi-rufen', jp: 'タクシーを よんで ください', kana: 'タクシーを よんで ください', furi: 'タクシーを 呼(よ)んで ください', de: 'Rufen Sie bitte ein Taxi', source: { type: 'phrase', id: 'タクシーを よんで ください' }, station: 'd2' },
  { id: 'hier-anhalten', jp: 'ここで とめて ください', kana: 'ここで とめて ください', furi: 'ここで 止(と)めて ください', de: 'Bitte hier anhalten', source: { type: 'phrase', id: 'ここで とめて ください' }, station: 'd2' },
  { id: 'flughafen-bitte', jp: 'くうこうまで おねがいします', kana: 'くうこうまで おねがいします', furi: '空港(くうこう)まで お願(ねが)いします', de: 'Zum Flughafen, bitte', source: { type: 'phrase', id: 'くうこうまで おねがいします' }, station: 'd2' },
  { id: 'empfehlung', jp: 'おすすめは なんですか？', kana: 'おすすめは なんですか？', furi: 'おすすめは 何(なん)ですか？', de: 'Was empfehlen Sie?', source: { type: 'phrase', id: 'おすすめは なんですか？' }, station: 'd4' },
  { id: 'kein-fleisch', jp: 'にくは たべません', kana: 'にくは たべません', furi: '肉(にく)は 食(た)べません', de: 'Ich esse kein Fleisch', source: { type: 'phrase', id: 'にくは たべません' }, station: 'd4' },
  { id: 'allergie', jp: 'アレルギーが あります', kana: 'アレルギーが あります', de: 'Ich habe eine Allergie', source: { type: 'phrase', id: 'アレルギーが あります' }, station: 'd4' },
  { id: 'in-der-naehe', jp: 'ちかいですか？', kana: 'ちかいですか？', furi: '近(ちか)いですか？', de: 'Ist es in der Nähe?', source: { type: 'phrase', id: 'ちかいですか？' }, station: 'd6' },
  { id: 'auf-der-karte', jp: 'これは ちずに ありますか？', kana: 'これは ちずに ありますか？', furi: 'これは 地図(ちず)に ありますか？', de: 'Ist das auf der Karte?', source: { type: 'phrase', id: 'これは ちずに ありますか？' }, station: 'd6' },
  { id: 'fahrkarte-bitte', jp: 'きっぷを ください', kana: 'きっぷを ください', furi: '切符(きっぷ)を ください', de: 'Eine Fahrkarte, bitte', source: { type: 'phrase', id: 'きっぷを ください' }, station: 'd7' },
  { id: 'welches-gleis', jp: 'なんばんせんですか？', kana: 'なんばんせんですか？', furi: '何番線(なんばんせん)ですか？', de: 'Welches Gleis?', source: { type: 'phrase', id: 'なんばんせんですか？' }, station: 'd7' },
  { id: 'das-ist-teuer', jp: 'たかいです', kana: 'たかいです', furi: '高(たか)いです', de: 'Das ist teuer', source: { type: 'phrase', id: 'たかいです' }, station: 'd8' },
  { id: 'karte-zahlen', jp: 'カードで はらえますか？', kana: 'カードで はらえますか？', furi: 'カードで 払(はら)えますか？', de: 'Kann ich mit Karte zahlen?', source: { type: 'phrase', id: 'カードで はらえますか？' }, station: 'd8' },
  { id: 'nur-schauen', jp: 'みて いるだけです', kana: 'みて いるだけです', furi: '見(み)て いるだけです', de: 'Ich schaue nur', source: { type: 'phrase', id: 'みて いるだけです' }, station: 'd8' },
  { id: 'tuete-bitte', jp: 'ふくろを ください', kana: 'ふくろを ください', furi: '袋(ふくろ)を ください', de: 'Eine Tüte, bitte', source: { type: 'phrase', id: 'ふくろを ください' }, station: 'd8' },
  { id: 'haben-sie-das', jp: 'これは ありますか？', kana: 'これは ありますか？', de: 'Haben Sie das?', source: { type: 'phrase', id: 'これは ありますか？' }, station: 'd8' },
  { id: 'bitte-helfen', jp: 'たすけて ください', kana: 'たすけて ください', furi: '助(たす)けて ください', de: 'Bitte helfen Sie mir', source: { type: 'phrase', id: 'たすけて ください' }, station: 'd9' },
  { id: 'krankenhaus-wo', jp: 'びょういんは どこですか？', kana: 'びょういんは どこですか？', furi: '病院(びょういん)は どこですか？', de: 'Wo ist ein Krankenhaus?', source: { type: 'phrase', id: 'びょういんは どこですか？' }, station: 'd9' },
  { id: 'polizei-rufen', jp: 'けいさつを よんで ください', kana: 'けいさつを よんで ください', furi: '警察(けいさつ)を 呼(よ)んで ください', de: 'Rufen Sie die Polizei', source: { type: 'phrase', id: 'けいさつを よんで ください' }, station: 'd9' },
  { id: 'mir-ist-schlecht', jp: 'きぶんが わるいです', kana: 'きぶんが わるいです', furi: '気分(きぶん)が 悪(わる)いです', de: 'Mir ist schlecht', source: { type: 'phrase', id: 'きぶんが わるいです' }, station: 'd9' },
  { id: 'toilette-wo', jp: 'トイレは どこですか？', kana: 'トイレは どこですか？', de: 'Wo ist die Toilette?', source: { type: 'phrase', id: 'トイレは どこですか？' }, station: 'c11' },
  { id: 'etwas-japanisch', jp: 'にほんごが すこし わかります', kana: 'にほんごが すこし わかります', furi: '日本語(にほんご)が 少(すこ)し 分(わ)かります', de: 'Ich verstehe etwas Japanisch', source: { type: 'phrase', id: 'にほんごが すこし わかります' }, station: 'c25' },
  { id: 'wie-auf-japanisch', jp: 'これは にほんごで なんですか？', kana: 'これは にほんごで なんですか？', furi: 'これは 日本語(にほんご)で 何(なん)ですか？', de: 'Wie heißt das auf Japanisch?', source: { type: 'phrase', id: 'これは にほんごで なんですか？' }, station: 'c25' },

  // ── Szenen mit Yuki (Stufe 12) ──
  { id: 'erstes-mal', jp: 'はい、はじめてです。', kana: 'はい、はじめてです。', de: 'Ja, ich bin zum ersten Mal hier.', source: { type: 'dialog', id: 'd10', turn: 1 }, station: 'd10' },
  { id: 'hobby-bergsteigen', jp: 'しゅみは やまのぼりです。', kana: 'しゅみは やまのぼりです。', de: 'Mein Hobby ist Bergsteigen.', source: { type: 'dialog', id: 'd10', turn: 2 }, station: 'd10' },
  { id: 'sehr-heiss', jp: 'はい、とても あついです。', kana: 'はい、とても あついです。', de: 'Ja, es ist sehr heiß.', source: { type: 'dialog', id: 'd10', turn: 4 }, station: 'd10' },
  { id: 'habe-zeit', jp: 'はい、ひまです。', kana: 'はい、ひまです。', de: 'Ja, da habe ich Zeit.', source: { type: 'dialog', id: 'd11', turn: 0 }, station: 'd11' },
  { id: 'treffen-um-neun', jp: 'くじに あいましょう。', kana: 'くじに あいましょう。', de: 'Treffen wir uns um neun.', must: 'くじに', source: { type: 'dialog', id: 'd11', turn: 2 }, station: 'd11' },
  { id: 'treffen-vor-bahnhof', jp: 'えきの まえで あいましょう。', kana: 'えきの まえで あいましょう。', de: 'Treffen wir uns vor dem Bahnhof.', source: { type: 'dialog', id: 'd11', turn: 3 }, station: 'd11' },
  { id: 'freue-mich', jp: 'はい、たのしみです！', kana: 'はい、たのしみです！', de: 'Ja, ich freue mich schon!', source: { type: 'dialog', id: 'd11', turn: 5 }, station: 'd11' },
  { id: 'yakisoba-bitte', jp: 'じゃあ、やきそばを ひとつ ください。', kana: 'じゃあ、やきそばを ひとつ ください。', de: 'Dann einmal Yakisoba, bitte.', must: 'ひとつ', source: { type: 'dialog', id: 'd12', turn: 1 }, station: 'd12' },
  { id: 'zusammen-essen', jp: 'いいですね。いっしょに たべましょう！', kana: 'いいですね。いっしょに たべましょう！', de: 'Gute Idee! Lass uns zusammen eins essen!', source: { type: 'dialog', id: 'd12', turn: 3 }, station: 'd12' },
  { id: 'besser-als-eis', jp: 'はい、ドイツの アイスより おいしいです！', kana: 'はい、ドイツの アイスより おいしいです！', de: 'Ja, es ist besser als deutsches Eis!', source: { type: 'dialog', id: 'd12', turn: 4 }, station: 'd12' },
  { id: 'wie-schoen', jp: 'わあ、きれいですね！', kana: 'わあ、きれいですね！', de: 'Wow, ist das schön!', source: { type: 'dialog', id: 'd12', turn: 5 }, station: 'd12' },

  // ── Alltag: Einlass im Restaurant ──
  { id: 'wie-viele-personen', jp: 'いらっしゃいませ。なんめいさまですか？', kana: 'いらっしゃいませ。なんめいさまですか？', furi: 'いらっしゃいませ。何名様(なんめいさま)ですか？', de: 'Willkommen! Wie viele Personen?', source: { type: 'everyday' }, station: 'd4', hearOnly: true },
  { id: 'zwei-personen', jp: 'ふたりです。', kana: 'ふたりです。', furi: '二人(ふたり)です。', de: 'Wir sind zwei Personen.', source: { type: 'everyday' }, station: 'd4' },
  { id: 'eine-person', jp: 'ひとりです。', kana: 'ひとりです。', furi: '一人(ひとり)です。', de: 'Ich bin allein – eine Person.', source: { type: 'everyday' }, station: 'd4' },
  { id: 'moment-warten', jp: 'しょうしょう おまちください。', kana: 'しょうしょう おまちください。', furi: '少々(しょうしょう) お待(ま)ちください。', de: 'Einen Moment, bitte.', source: { type: 'everyday' }, station: 'd4', hearOnly: true },
  { id: 'hier-entlang', jp: 'こちらへ どうぞ。', kana: 'こちらへ どうぞ。', de: 'Hier entlang, bitte.', source: { type: 'everyday' }, station: 'd4', hearOnly: true },
  { id: 'leider-voll', jp: 'すみません、いま まんせきです。', kana: 'すみません、いま まんせきです。', furi: 'すみません、今(いま) 満席(まんせき)です。', de: 'Tut mir leid, wir sind gerade voll.', source: { type: 'everyday' }, station: 'd5', hearOnly: true },
  { id: 'wie-lange-warten', jp: 'どのくらい まちますか？', kana: 'どのくらい まちますか？', furi: 'どのくらい 待(ま)ちますか？', de: 'Wie lange muss ich warten?', source: { type: 'everyday' }, station: 'd5' },
  { id: 'theke-recht', jp: 'カウンターせきでも よろしいですか？', kana: 'カウンターせきでも よろしいですか？', furi: 'カウンター席(せき)でも よろしいですか？', de: 'Ist ein Platz an der Theke in Ordnung?', source: { type: 'everyday' }, station: 'd5', hearOnly: true },

  // ── Alltag: Bahn ──
  { id: 'zug-nach-shinjuku', jp: 'この でんしゃは しんじゅくに いきますか？', kana: 'この でんしゃは しんじゅくに いきますか？', furi: 'この 電車(でんしゃ)は 新宿(しんじゅく)に 行(い)きますか？', de: 'Fährt dieser Zug nach Shinjuku?', source: { type: 'everyday' }, station: 'd7' },
  { id: 'faehrt-nicht-hin', jp: 'いいえ、いきません。', kana: 'いいえ、いきません。', furi: 'いいえ、行(い)きません。', de: 'Nein, der fährt da nicht hin.', source: { type: 'everyday' }, station: 'd7', hearOnly: true },
  { id: 'wo-umsteigen', jp: 'どこで のりかえますか？', kana: 'どこで のりかえますか？', furi: 'どこで 乗(の)り換(か)えますか？', de: 'Wo muss ich umsteigen?', source: { type: 'everyday' }, station: 'd7' },
  { id: 'sperre-wo', jp: 'すみません、かいさつは どこですか？', kana: 'すみません、かいさつは どこですか？', furi: 'すみません、改札(かいさつ)は どこですか？', de: 'Entschuldigung, wo ist die Fahrkartensperre?', source: { type: 'everyday' }, station: 'd7' },
  { id: 'karte-aufladen', jp: 'アイシーカードに チャージしたいです。', kana: 'アイシーカードに チャージしたいです。', furi: 'IC(アイシー)カードに チャージしたいです。', de: 'Ich möchte meine IC-Karte aufladen.', source: { type: 'everyday' }, station: 'd7' },
  { id: 'in-shibuya-umsteigen', jp: 'しぶやで のりかえて ください。', kana: 'しぶやで のりかえて ください。', furi: '渋谷(しぶや)で 乗(の)り換(か)えて ください。', de: 'Steigen Sie in Shibuya um.', source: { type: 'everyday' }, station: 'g11', hearOnly: true },
  { id: 'gleis-drei', jp: 'さんばんせんです。', kana: 'さんばんせんです。', furi: '3番線(さんばんせん)です。', de: 'Gleis 3.', source: { type: 'everyday' }, station: 'wb5', hearOnly: true },

  // ── Alltag: Konbini und Kasse ──
  { id: 'aufwaermen-frage', jp: 'あたためますか？', kana: 'あたためますか？', furi: '温(あたた)めますか？', de: 'Soll ich es aufwärmen?', source: { type: 'everyday' }, station: 'c9', hearOnly: true },
  { id: 'nein-nicht-noetig', jp: 'いいえ、だいじょうぶです。', kana: 'いいえ、だいじょうぶです。', furi: 'いいえ、大丈夫(だいじょうぶ)です。', de: 'Nein danke, nicht nötig.', source: { type: 'everyday' }, station: 'c9' },
  { id: 'brauchen-tuete', jp: 'ふくろは いりますか？', kana: 'ふくろは いりますか？', furi: '袋(ふくろ)は いりますか？', de: 'Brauchen Sie eine Tüte?', source: { type: 'everyday' }, station: 'c9', hearOnly: true },
  { id: 'punktekarte-frage', jp: 'ポイントカードは おもちですか？', kana: 'ポイントカードは おもちですか？', furi: 'ポイントカードは お持(も)ちですか？', de: 'Haben Sie eine Punktekarte?', source: { type: 'everyday' }, station: 'd8', hearOnly: true },
  { id: 'nein-habe-nicht', jp: 'いいえ、ありません。', kana: 'いいえ、ありません。', de: 'Nein, habe ich nicht.', source: { type: 'everyday' }, station: 'c9' },
  { id: 'wie-bezahlen', jp: 'おしはらいは どう されますか？', kana: 'おしはらいは どう されますか？', furi: 'お支払(しはら)いは どう されますか？', de: 'Wie möchten Sie bezahlen?', source: { type: 'everyday' }, station: 'd8', hearOnly: true },
  { id: 'mit-karte-bitte', jp: 'カードで おねがいします。', kana: 'カードで おねがいします。', furi: 'カードで お願(ねが)いします。', de: 'Mit Karte, bitte.', source: { type: 'everyday' }, station: 'd8' },
  { id: 'bar-bitte', jp: 'げんきんで おねがいします。', kana: 'げんきんで おねがいします。', furi: '現金(げんきん)で お願(ねが)いします。', de: 'Bar, bitte.', source: { type: 'everyday' }, station: 'd8' },
  { id: 'nur-bar', jp: 'すみません、げんきんのみです。', kana: 'すみません、げんきんのみです。', furi: 'すみません、現金(げんきん)のみです。', de: 'Tut mir leid, nur Barzahlung.', source: { type: 'everyday' }, station: 'd8', hearOnly: true },
  { id: 'bon-bitte', jp: 'レシートを ください。', kana: 'レシートを ください。', de: 'Den Kassenbon, bitte.', source: { type: 'everyday' }, station: 'd8' },
  { id: 'zwei-davon', jp: 'これを ふたつ ください。', kana: 'これを ふたつ ください。', furi: 'これを 二(ふた)つ ください。', de: 'Zwei davon, bitte.', must: 'ふたつ', source: { type: 'everyday' }, station: 'd8' },

  // ── Alltag: Preise hören ──
  { id: 'preis-680', jp: 'ろっぴゃくはちじゅうえんです。', kana: 'ろっぴゃくはちじゅうえんです。', furi: '680円(ろっぴゃくはちじゅうえん)です。', de: 'Das macht 680 Yen.', source: { type: 'everyday' }, station: 'c15', hearOnly: true, group: 'preis' },
  { id: 'preis-498', jp: 'よんひゃくきゅうじゅうはちえんです。', kana: 'よんひゃくきゅうじゅうはちえんです。', furi: '498円(よんひゃくきゅうじゅうはちえん)です。', de: 'Das macht 498 Yen.', source: { type: 'everyday' }, station: 'c15', hearOnly: true, group: 'preis' },
  { id: 'preis-1280', jp: 'せんにひゃくはちじゅうえんです。', kana: 'せんにひゃくはちじゅうえんです。', furi: '1,280円(せんにひゃくはちじゅうえん)です。', de: 'Das macht 1.280 Yen.', source: { type: 'everyday' }, station: 'c15', hearOnly: true, group: 'preis' },
  { id: 'preis-3600', jp: 'さんぜんろっぴゃくえんです。', kana: 'さんぜんろっぴゃくえんです。', furi: '3,600円(さんぜんろっぴゃくえん)です。', de: 'Das macht 3.600 Yen.', source: { type: 'everyday' }, station: 'c15', hearOnly: true, group: 'preis' },
  { id: 'preis-12000', jp: 'いちまんにせんえんです。', kana: 'いちまんにせんえんです。', furi: '12,000円(いちまんにせんえん)です。', de: 'Das macht 12.000 Yen.', source: { type: 'everyday' }, station: 'c15', hearOnly: true, group: 'preis' },
  { id: 'grosser-schein', jp: 'いちまんえんさつでも いいですか？', kana: 'いちまんえんさつでも いいですか？', furi: '一万円札(いちまんえんさつ)でも いいですか？', de: 'Geht auch ein 10.000-Yen-Schein?', source: { type: 'everyday' }, station: 'c15' },

  // ── Alltag: Uhrzeit ──
  { id: 'wie-spaet', jp: 'すみません、いま なんじですか？', kana: 'すみません、いま なんじですか？', furi: 'すみません、今(いま) 何時(なんじ)ですか？', de: 'Entschuldigung, wie spät ist es?', source: { type: 'everyday' }, station: 'c20' },
  { id: 'halb-vier', jp: 'さんじはんです。', kana: 'さんじはんです。', furi: '三時半(さんじはん)です。', de: 'Es ist halb vier (3:30).', source: { type: 'everyday' }, station: 'c20', hearOnly: true },
  { id: 'wann-auf', jp: 'なんじに あきますか？', kana: 'なんじに あきますか？', furi: '何時(なんじ)に 開(あ)きますか？', de: 'Um wie viel Uhr macht es auf?', source: { type: 'everyday' }, station: 'c20' },
  { id: 'bis-wann', jp: 'なんじまでですか？', kana: 'なんじまでですか？', furi: '何時(なんじ)までですか？', de: 'Bis wie viel Uhr ist geöffnet?', source: { type: 'everyday' }, station: 'c20' },
  { id: 'bis-21-uhr', jp: 'よる くじまでです。', kana: 'よる くじまでです。', furi: '夜(よる) 九時(くじ)までです。', de: 'Bis 21 Uhr.', source: { type: 'everyday' }, station: 'c20', hearOnly: true },
  { id: 'naechster-zug', jp: 'つぎの でんしゃは なんじですか？', kana: 'つぎの でんしゃは なんじですか？', furi: '次(つぎ)の 電車(でんしゃ)は 何時(なんじ)ですか？', de: 'Wann fährt der nächste Zug?', source: { type: 'everyday' }, station: 'c20' },
  { id: 'fruehstueck-ab-wann', jp: 'あさごはんは なんじからですか？', kana: 'あさごはんは なんじからですか？', furi: '朝(あさ)ご飯(はん)は 何時(なんじ)からですか？', de: 'Ab wann gibt es Frühstück?', source: { type: 'everyday' }, station: 'c21' },

  // ── Alltag: Sehenswürdigkeiten ──
  { id: 'darf-fotografieren', jp: 'しゃしんを とっても いいですか？', kana: 'しゃしんを とっても いいですか？', furi: '写真(しゃしん)を 撮(と)っても いいですか？', de: 'Darf ich fotografieren?', source: { type: 'everyday' }, station: 'g26' },
  { id: 'fotografieren-verboten', jp: 'すみません、ここは さつえいきんしです。', kana: 'すみません、ここは さつえいきんしです。', furi: 'すみません、ここは 撮影禁止(さつえいきんし)です。', de: 'Entschuldigung, hier ist Fotografieren verboten.', source: { type: 'everyday' }, station: 'g27', hearOnly: true },
  { id: 'nicht-hineingehen', jp: 'なかに はいっては いけません。', kana: 'なかに はいっては いけません。', furi: '中(なか)に 入(はい)っては いけません。', de: 'Sie dürfen nicht hineingehen.', source: { type: 'everyday' }, station: 'g27', hearOnly: true },

  // ── Alltag: Verständigung und Notfall ──
  { id: 'verstehe-nicht', jp: 'すみません、わかりません。', kana: 'すみません、わかりません。', furi: 'すみません、分(わ)かりません。', de: 'Entschuldigung, ich verstehe das nicht.', source: { type: 'everyday' }, station: 'd3' },
  { id: 'apotheke-wo', jp: 'やっきょくは どこですか？', kana: 'やっきょくは どこですか？', furi: '薬局(やっきょく)は どこですか？', de: 'Wo ist eine Apotheke?', source: { type: 'everyday' }, station: 'd6' },
  { id: 'hier-aufschreiben', jp: 'ここに かいて ください。', kana: 'ここに かいて ください。', furi: 'ここに 書(か)いて ください。', de: 'Bitte schreiben Sie es hier auf.', source: { type: 'everyday' }, station: 'g11' },
  { id: 'krankenwagen-rufen', jp: 'きゅうきゅうしゃを よんで ください！', kana: 'きゅうきゅうしゃを よんで ください！', furi: '救急車(きゅうきゅうしゃ)を 呼(よ)んで ください！', de: 'Rufen Sie bitte einen Krankenwagen!', source: { type: 'everyday' }, station: 'g11' },
  { id: 'wo-tut-es-weh', jp: 'どこが いたいですか？', kana: 'どこが いたいですか？', furi: 'どこが 痛(いた)いですか？', de: 'Wo tut es weh?', source: { type: 'everyday' }, station: 'c5', hearOnly: true },
  { id: 'hier-tut-es-weh', jp: 'ここが いたいです。', kana: 'ここが いたいです。', furi: 'ここが 痛(いた)いです。', de: 'Es tut hier weh.', source: { type: 'everyday' }, station: 'c5' },
  { id: 'geldbeutel-weg', jp: 'さいふを なくしました。', kana: 'さいふを なくしました。', furi: '財布(さいふ)を なくしました。', de: 'Ich habe meinen Geldbeutel verloren.', source: { type: 'everyday' }, station: 'd9' },
]

export const SENTENCE_BY_ID = Object.fromEntries(SENTENCES.map(s => [s.id, s]))
