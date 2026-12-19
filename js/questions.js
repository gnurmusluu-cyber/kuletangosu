/**
 * 9. Sınıf "Programlamaya Giriş ve Algoritma" Genişletilmiş Soru Havuzu Motoru
 * 3.10 Operatörler | 3.11 İşlem Önceliği | 3.12 İfade ve Eşitlikler
 *
 * generateQuestionBank() -> 200+ benzersiz, başlangıç düzeyi, 3 şıklı soru üretir.
 * Her öğrencide Fisher-Yates karıştırma ile tekrarsız sırayla sunulur.
 */

function makeNumericOptions(correct, distractors) {
  const ansStr = String(correct);
  const set = new Set([ansStr]);
  for (const d of distractors) {
    if (set.size >= 3) break;
    const ds = String(d);
    if (ds !== ansStr && !ds.includes('NaN')) set.add(ds);
  }
  let bump = 1;
  while (set.size < 3) {
    const candidate = String(Number(correct) + bump);
    if (!set.has(candidate)) set.add(candidate);
    bump = bump > 0 ? -bump : -bump + 1;
  }
  const arr = Array.from(set);
  // Deterministik ama çeşitli şık sıralaması
  const shift = Math.abs(Math.round(Number(correct) || 0) + arr[1].length) % 3;
  const rotated = [arr[shift], arr[(shift + 1) % 3], arr[(shift + 2) % 3]];
  return {
    options: rotated,
    answerIndex: rotated.indexOf(ansStr),
  };
}

function makeBoolOptions(isTrue) {
  return {
    options: ['True', 'False', 'Belirsiz'],
    answerIndex: isTrue ? 0 : 1,
  };
}

export function generateQuestionBank() {
  const questions = [];
  const seenKeys = new Set();
  let seq = 1;

  const pushQ = ({ topic, prompt, code = '', options, answerIndex, hint }) => {
    const key = `${topic}|${prompt}|${code}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    questions.push({
      id: `q_${seq++}`,
      topic,
      prompt,
      code,
      options,
      answerIndex,
      hint,
    });
  };

  // =========================================================================
  // GRUP A — KAVRAMLAR VE MATEMATİKSEL OPERATÖRLER (50 Soru)
  // =========================================================================

  // A1: Kavram Soruları (10 Soru)
  const mathConcepts = [
    {
      prompt: 'Bu işlemde "+" sembolüne ne ad verilir?',
      code: '6 + 5 = 11',
      options: ['Operatör', 'İşlemci', 'Sonuç'],
      answerIndex: 0,
      hint: '+, -, *, / gibi işlem yaptıran sembollere Operatör denir.',
    },
    {
      prompt: 'Bu işlemde "6" ve "5" sayılarına ne ad verilir?',
      code: '6 + 5 = 11',
      options: ['Operatör', 'İşlemci (Operand)', 'Koşul'],
      answerIndex: 1,
      hint: 'Operatörün üzerinde işlem yaptığı değerlere İşlemci (Operand) denir.',
    },
    {
      prompt: 'Bu işlemde "11" değerine ne ad verilir?',
      code: '6 + 5 = 11',
      options: ['Operatör', 'İşlemci', 'Sonuç'],
      answerIndex: 2,
      hint: 'İşlem tamamlandığında ortaya çıkan 11 değeri Sonuçtur.',
    },
    {
      prompt: '"x + 4" ifadesinde "4" sayısı hangi tür işlemcidir?',
      code: 'x + 4',
      options: ['Sabit işlemci', 'Değişken işlemci', 'Mantıksal operatör'],
      answerIndex: 0,
      hint: 'Değeri değişmeyen 4 gibi sayılar Sabit işlemcidir.',
    },
    {
      prompt: '"x + 4" ifadesinde "x" harfi hangi tür işlemcidir?',
      code: 'x + 4',
      options: ['Sabit işlemci', 'Değişken işlemci', 'Bölme operatörü'],
      answerIndex: 1,
      hint: 'İçindeki değer değişebilen x bir Değişken işlemcidir.',
    },
    {
      prompt: 'Programlamada ÇARPMA işlemi için hangi sembol kullanılır?',
      code: 'Çarpma Operatörü = ?',
      options: ['*', 'x', '#'],
      answerIndex: 0,
      hint: 'Programlamada çarpma operatörü yıldız (*) sembolüdür.',
    },
    {
      prompt: 'Programlamada BÖLME işlemi için hangi sembol kullanılır?',
      code: 'Bölme Operatörü = ?',
      options: [':', '/', '\\'],
      answerIndex: 1,
      hint: 'Bölme işlemi için eğik çizgi (/) sembolü kullanılır.',
    },
    {
      prompt: 'Bölme işleminden KALANI bulan operatör hangisidir?',
      code: '10 ___ 3 = 1',
      options: ['MOD', 'DIV', 'AND'],
      answerIndex: 0,
      hint: 'MOD operatörü bölme işleminden kalanı verir.',
    },
    {
      prompt: 'Aşağıdakilerden hangisi bir MATEMATİKSEL operatördür?',
      code: 'Matematiksel Operatör',
      options: ['*', 'AND', '=='],
      answerIndex: 0,
      hint: 'Yıldız (*) çarpma yapan matematiksel bir operatördür.',
    },
    {
      prompt: 'Bir sayının ÇİFT olup olmadığını anlamak için "sayi MOD 2" kaç olmalıdır?',
      code: 'sayi MOD 2 == ?',
      options: ['0', '1', '2'],
      answerIndex: 0,
      hint: 'Çift sayılar 2\'ye tam bölünür, yani kalan (MOD) 0 olur.',
    },
  ];
  mathConcepts.forEach((c) => pushQ({ topic: 'math', ...c }));

  // A2: Basit Toplama, Çıkarma, Çarpma, Bölme (20 Soru)
  const basicArith = [
    ['3 * 4', 12, [7, 16]],
    ['40 / 8', 5, [4, 8]],
    ['6.5 + 2.5', 9, [8, 9.5]],
    ['12 - 5', 7, [6, 8]],
    ['7 * 3', 21, [10, 24]],
    ['18 / 2', 9, [8, 16]],
    ['9 + 8', 17, [16, 18]],
    ['25 - 9', 16, [14, 15]],
    ['5 * 6', 30, [11, 25]],
    ['36 / 6', 6, [5, 7]],
    ['4.5 + 1.5', 6, [5.5, 7]],
    ['8 * 4', 32, [12, 28]],
    ['24 / 3', 8, [6, 9]],
    ['19 - 7', 12, [11, 13]],
    ['6 * 7', 42, [13, 36]],
    ['45 / 9', 5, [6, 9]],
    ['14 + 9', 23, [21, 24]],
    ['30 - 12', 18, [16, 22]],
    ['9 * 5', 45, [14, 40]],
    ['28 / 4', 7, [6, 8]],
  ];
  basicArith.forEach(([expr, ans, dist]) => {
    const { options, answerIndex } = makeNumericOptions(ans, dist);
    pushQ({
      topic: 'math',
      prompt: 'Aşağıdaki matematiksel işlemin sonucu kaçtır?',
      code: `${expr} = ?`,
      options,
      answerIndex,
      hint: `${expr} işleminin sonucu ${ans} olur.`,
    });
  });

  // A3: Basit MOD (Bölümden Kalan) İşlemleri (20 Soru)
  const modPairs = [
    [10, 3], [14, 4], [8, 2], [7, 5], [9, 4],
    [15, 5], [11, 2], [9, 3], [13, 5], [16, 4],
    [17, 5], [12, 5], [6, 2], [19, 4], [20, 6],
    [7, 2], [18, 6], [13, 4], [22, 5], [15, 4],
  ];
  modPairs.forEach(([a, b]) => {
    const ans = a % b;
    const dist = [Math.floor(a / b), (ans + 1) % b, ans + 2];
    const { options, answerIndex } = makeNumericOptions(ans, dist);
    pushQ({
      topic: 'math',
      prompt: `${a} sayısının ${b}'e bölümünden KALAN (MOD) kaçtır?`,
      code: `${a} MOD ${b} = ?`,
      options,
      answerIndex,
      hint: `${a} sayısı ${b}'e bölündüğünde kalan ${ans} olur.`,
    });
  });

  // =========================================================================
  // GRUP B — İLİŞKİSEL (KARŞILAŞTIRMA) OPERATÖRLERİ (50 Soru)
  // =========================================================================

  // B1: Sembol Tanıma Soruları (10 Soru)
  const relConcepts = [
    {
      prompt: 'İki değerin "Eşit olup olmadığını" kontrol eden operatör hangisidir?',
      code: 'Eşit midir?',
      options: ['==', '<>', '<='],
      answerIndex: 0,
      hint: 'Çift eşittir (==) iki değerin eşitliğini kontrol eder.',
    },
    {
      prompt: '"Eşit DEĞİLDİR" anlamına gelen ilişkisel operatör hangisidir?',
      code: 'Eşit değil midir?',
      options: ['<>', '==', '>='],
      answerIndex: 0,
      hint: '<> (veya !=) sembolü "eşit değildir" anlamına gelir.',
    },
    {
      prompt: '"Küçük veya eşittir" anlamına gelen operatör hangisidir?',
      code: 'Küçük veya eşit',
      options: ['<=', '>=', '<>'],
      answerIndex: 0,
      hint: '<= sembolü küçük veya eşittir demektir.',
    },
    {
      prompt: '"Büyük veya eşittir" anlamına gelen operatör hangisidir?',
      code: 'Büyük veya eşit',
      options: ['>=', '<=', '=='],
      answerIndex: 0,
      hint: '>= sembolü büyük veya eşittir demektir.',
    },
    {
      prompt: '"Küçüktür" karşılaştırmasını yapan operatör hangisidir?',
      code: 'a ___ b',
      options: ['<', '>', '=='],
      answerIndex: 0,
      hint: '< sembolü soldaki değerin sağdakinden küçük olup olmadığını sorar.',
    },
    {
      prompt: '"Büyüktür" karşılaştırmasını yapan operatör hangisidir?',
      code: 'a ___ b',
      options: ['>', '<', '<>'],
      answerIndex: 0,
      hint: '> sembolü soldaki değerin sağdakinden büyük olup olmadığını sorar.',
    },
    {
      prompt: 'İlişkisel (karşılaştırma) operatörlerin sonucu daima hangi türde olur?',
      code: '6 < 8  →  ?',
      options: ['True veya False', 'Toplam sayı', 'Ondalıklı sayı'],
      answerIndex: 0,
      hint: 'Karşılaştırmalar her zaman mantıksal True (Doğru) veya False (Yanlış) verir.',
    },
    {
      prompt: 'Aşağıdakilerden hangisi bir İLİŞKİSEL operatördür?',
      code: 'Karşılaştırma Operatörü',
      options: ['<=', '+', 'MOD'],
      answerIndex: 0,
      hint: '<= (küçük veya eşit) bir ilişkisel operatördür.',
    },
    {
      prompt: 'Sınavdan geçmek için notun 50 veya üzeri olması gerekir. Hangi operatör?',
      code: 'not ___ 50',
      options: ['>=', '<', '<>'],
      answerIndex: 0,
      hint: '50 veya üzeri ifadesi >= (büyük veya eşit) ile yazılır.',
    },
    {
      prompt: 'Şifrelerin birbirinden FARKLI olup olmadığını hangi operatörle sorarız?',
      code: 'sifre1 ___ sifre2',
      options: ['<>', '==', '<='],
      answerIndex: 0,
      hint: '<> (eşit değildir) iki değerin farklı olup olmadığını kontrol eder.',
    },
  ];
  relConcepts.forEach((c) => pushQ({ topic: 'relational', ...c }));

  // B2: Sayısal ve Değişkenli Karşılaştırmalar (40 Soru)
  const relNumeric = [
    [6, '<', 8], [6, '>', 8], [6, '==', 8], [6, '<>', 8],
    [10, '<=', 10], [12, '>=', 15], [7, '==', 7], [7, '<>', 7],
    [9, '>', 4], [3, '<', 2], [15, '>=', 15], [8, '<=', 5],
    [20, '>', 18], [14, '<>', 10], [5, '==', 9], [11, '<=', 14],
    [4, '>=', 9], [16, '>', 16], [16, '>=', 16], [2, '<>', 5],
    [13, '<', 13], [13, '<=', 13], [25, '>', 19], [9, '==', 9],
    [1, '<', 10], [8, '>=', 3], [6, '<>', 6], [18, '<=', 12],
  ];
  const evalRel = (a, op, b) => {
    if (op === '<') return a < b;
    if (op === '>') return a > b;
    if (op === '==') return a === b;
    if (op === '<>') return a !== b;
    if (op === '<=') return a <= b;
    if (op === '>=') return a >= b;
    return false;
  };
  relNumeric.forEach(([a, op, b]) => {
    const res = evalRel(a, op, b);
    const { options, answerIndex } = makeBoolOptions(res);
    pushQ({
      topic: 'relational',
      prompt: 'Bu karşılaştırmanın sonucu nedir?',
      code: `${a} ${op} ${b}`,
      options,
      answerIndex,
      hint: `${a} ${op} ${b} karşılaştırmasının sonucu ${res ? 'True (Doğru)' : 'False (Yanlış)'} olur.`,
    });
  });

  // Değişkenli karşılaştırmalar (12 Soru -> 28 + 12 = 40)
  const relVars = [
    ['x', 10, 'y', 15, '<'],
    ['x', 10, 'y', 15, '=='],
    ['x', 10, 'y', 15, '<>'],
    ['x', 10, 'y', 15, '>'],
    ['a', 8, 'b', 8, '=='],
    ['a', 8, 'b', 8, '<>'],
    ['a', 8, 'b', 8, '<='],
    ['puan', 60, 'sinir', 50, '>='],
    ['puan', 40, 'sinir', 50, '>='],
    ['yas', 15, 'limit', 18, '<'],
    ['k', 12, 'm', 9, '>'],
    ['k', 12, 'm', 9, '<='],
  ];
  relVars.forEach(([v1, n1, v2, n2, op]) => {
    const res = evalRel(n1, op, n2);
    const { options, answerIndex } = makeBoolOptions(res);
    pushQ({
      topic: 'relational',
      prompt: `${v1} = ${n1} ve ${v2} = ${n2} iken bu işlemin sonucu nedir?`,
      code: `${v1} ${op} ${v2}`,
      options,
      answerIndex,
      hint: `${n1} ${op} ${n2} olduğu için sonuç ${res ? 'True' : 'False'} olur.`,
    });
  });

  // =========================================================================
  // GRUP C — MANTIKSAL OPERATÖRLER: AND, OR, NOT (45 Soru)
  // =========================================================================

  // C1: Kural Soruları (9 Soru)
  const logicRules = [
    {
      prompt: 'İki koşulun İKİSİNİN DE True olmasını isteyen mantıksal operatör hangisidir?',
      code: 'Her iki şart da doğru olmalı',
      options: ['AND (VE)', 'OR (VEYA)', 'NOT (DEĞİL)'],
      answerIndex: 0,
      hint: 'AND (VE) operatöründe sonucun True olması için tüm koşullar True olmalıdır.',
    },
    {
      prompt: 'Koşullardan EN AZ BİRİNİN True olmasının yettiği operatör hangisidir?',
      code: 'En az bir şart doğruysa yeter',
      options: ['OR (VEYA)', 'AND (VE)', 'NOT (DEĞİL)'],
      answerIndex: 0,
      hint: 'OR (VEYA) operatöründe tek bir True bile sonucu True yapar.',
    },
    {
      prompt: 'Bir mantıksal sonucu TERSİNE çeviren operatör hangisidir?',
      code: 'True → False  |  False → True',
      options: ['NOT (DEĞİL)', 'AND (VE)', 'OR (VEYA)'],
      answerIndex: 0,
      hint: 'NOT (DEĞİL) operatörü True değerini False, False değerini True yapar.',
    },
    {
      prompt: 'Oyuna girmek için HEM kullanıcı adı HEM şifre doğru olmalı. Hangi operatör?',
      code: 'ad_dogru ___ sifre_dogru',
      options: ['AND', 'OR', 'NOT'],
      answerIndex: 0,
      hint: 'İki şartın birden sağlanması gerektiğinde AND kullanılır.',
    },
    {
      prompt: 'Kantinde "Nakit VEYA Kart" ile ödeme yapılabilir. Hangi operatör?',
      code: 'nakit ___ kart',
      options: ['OR', 'AND', 'NOT'],
      answerIndex: 0,
      hint: 'İkisinden biri yeterliyse OR operatörü kullanılır.',
    },
    {
      prompt: 'AND operatöründe tek bir False bile varsa sonuç ne olur?',
      code: '... AND False',
      options: ['False', 'True', 'Belirsiz'],
      answerIndex: 0,
      hint: 'AND işleminde bir tane bile False olması sonucu False yapar.',
    },
    {
      prompt: 'OR operatöründe tek bir True bile varsa sonuç ne olur?',
      code: '... OR True',
      options: ['True', 'False', 'Belirsiz'],
      answerIndex: 0,
      hint: 'OR işleminde bir tane bile True olması sonucu True yapar.',
    },
    {
      prompt: 'Aşağıdakilerden hangisi bir MANTIKSAL operatördür?',
      code: 'Mantıksal Operatör',
      options: ['AND', 'MOD', '<='],
      answerIndex: 0,
      hint: 'AND, OR ve NOT mantıksal operatörlerdir.',
    },
    {
      prompt: 'NOT operatörü kaç tane işlenen (koşul) üzerinde çalışır?',
      code: 'NOT (koşul)',
      options: ['1 koşul', 'En az 3 koşul', 'Sadece sayılar'],
      answerIndex: 0,
      hint: 'NOT tek bir mantıksal değerin tersini alır.',
    },
  ];
  logicRules.forEach((c) => pushQ({ topic: 'logical', ...c }));

  // C2: Doğruluk Tablosu (10 Soru)
  const truthTable = [
    ['True AND True', true],
    ['True AND False', false],
    ['False AND True', false],
    ['False AND False', false],
    ['True OR True', true],
    ['True OR False', true],
    ['False OR True', true],
    ['False OR False', false],
    ['NOT True', false],
    ['NOT False', true],
  ];
  truthTable.forEach(([expr, res]) => {
    const { options, answerIndex } = makeBoolOptions(res);
    pushQ({
      topic: 'logical',
      prompt: 'Bu mantıksal ifadenin sonucu nedir?',
      code: expr,
      options,
      answerIndex,
      hint: `${expr} işleminin sonucu ${res ? 'True' : 'False'} olur.`,
    });
  });

  // C3: Kısa Karşılaştırmalı Mantıksal İfadeler (26 Soru -> 10 + 26 = 36)
  const compoundLogic = [
    ['(5 > 3) AND (2 < 4)', true],
    ['(5 > 3) AND (2 > 4)', false],
    ['(5 < 3) AND (2 < 4)', false],
    ['(5 < 3) OR (2 < 4)', true],
    ['(5 > 3) OR (2 > 4)', true],
    ['(5 < 3) OR (2 > 4)', false],
    ['NOT (10 > 5)', false],
    ['NOT (3 == 5)', true],
    ['NOT (4 < 2)', true],
    ['NOT (7 == 7)', false],
    ['(8 == 8) AND (3 < 6)', true],
    ['(8 == 8) AND (9 < 2)', false],
    ['(4 > 9) OR (6 == 6)', true],
    ['(4 > 9) OR (3 == 5)', false],
    ['(10 >= 10) AND (5 <= 5)', true],
    ['(10 > 10) AND (5 <= 5)', false],
    ['(10 > 10) OR (5 <= 5)', true],
    ['(7 <> 3) AND (4 > 1)', true],
    ['(7 <> 7) AND (4 > 1)', false],
    ['(7 <> 7) OR (4 > 1)', true],
    ['(2 + 2 == 4) AND (3 > 1)', true],
    ['(2 + 2 == 5) OR (6 > 2)', true],
    ['(2 + 2 == 5) AND (6 > 2)', false],
    ['NOT (8 >= 4)', false],
    ['NOT (6 <> 6)', true],
    ['(9 > 12) OR (1 == 2)', false],
  ];
  compoundLogic.forEach(([expr, res]) => {
    const { options, answerIndex } = makeBoolOptions(res);
    pushQ({
      topic: 'logical',
      prompt: 'Parantez içlerini kontrol et! Sonuç nedir?',
      code: expr,
      options,
      answerIndex,
      hint: `${expr} ifadesinin sonucu ${res ? 'True' : 'False'} olur.`,
    });
  });

  // =========================================================================
  // GRUP D — İŞLEM ÖNCELİĞİ, İFADE VE EŞİTLİKLER (55 Soru)
  // =========================================================================

  // D1: İşlem Önceliği Kuralları (10 Soru)
  const precRules = [
    {
      prompt: 'İşlem önceliğinde HER ZAMAN ilk olarak hangisi yapılır?',
      code: '1. Sıradaki Öncelik',
      options: ['Parantez içi ( )', 'Toplama (+)', 'Çıkarma (-)'],
      answerIndex: 0,
      hint: 'Parantez içi ( ) her zaman en yüksek önceliğe sahiptir.',
    },
    {
      prompt: 'Parantez yoksa toplama ve çıkarmadan ÖNCE hangisi yapılır?',
      code: 'Öncelik Sırası',
      options: ['Çarpma (*) ve Bölme (/)', 'Toplama (+)', 'Eşitlik (=)'],
      answerIndex: 0,
      hint: 'Çarpma (*) ve Bölme (/), Toplama (+) ve Çıkarmadan (-) önce yapılır.',
    },
    {
      prompt: 'Çarpma (*) işleminden bile ÖNCE yapılan matematiksel işlem hangisidir?',
      code: 'Üs alma vs Çarpma',
      options: ['Parantez / Üs alma', 'Toplama (+)', 'Çıkarma (-)'],
      answerIndex: 0,
      hint: 'Parantez içi ve üs alma işlemleri çarpmadan önce yapılır.',
    },
    {
      prompt: 'Mantıksal operatörlerde işlem önceliği sırası hangisidir?',
      code: 'Mantıksal Öncelik',
      options: ['NOT → AND → OR', 'OR → AND → NOT', 'AND → OR → NOT'],
      answerIndex: 0,
      hint: 'Mantıksal öncelik sırası her zaman NOT → AND → OR şeklindedir.',
    },
    {
      prompt: 'Aynı öncelikteki işlemler (+ ve - gibi) hangi yönde yapılır?',
      code: '8 + 4 - 2',
      options: ['Soldan sağa', 'Sağdan sola', 'Rastgele'],
      answerIndex: 0,
      hint: 'Aynı öncelikteki işlemler soldan sağa doğru sırayla yapılır.',
    },
    {
      prompt: 'Matematiksel operatörler ile İlişkisel operatörler aynı satırdaysa hangisi ÖNCE yapılır?',
      code: '2 + 3 == 5',
      options: ['Matematiksel (+, *)', 'İlişkisel (==, <)', 'Mantıksal (OR)'],
      answerIndex: 0,
      hint: 'Önce matematiksel işlem (2+3=5), sonra karşılaştırma (5==5) yapılır.',
    },
    {
      prompt: 'İlişkisel operatörler (<, ==) ile Mantıksal operatörler (AND, OR) aynı satırdaysa hangisi ÖNCE yapılır?',
      code: '5 > 2 AND 3 < 4',
      options: ['İlişkisel (>, <)', 'Mantıksal (AND, OR)', 'Atama (=)'],
      answerIndex: 0,
      hint: 'Önce ilişkisel karşılaştırmalar, ardından AND/OR mantıksal işlemleri yapılır.',
    },
    {
      prompt: 'Bir eşitlikte (C = 2 + 3 * 4) EN SON yapılan işlem hangisidir?',
      code: 'C = 2 + 3 * 4',
      options: ['Atama (=)', 'Çarpma (*)', 'Toplama (+)'],
      answerIndex: 0,
      hint: 'Sağ taraf tamamen hesaplandıktan sonra en son atama (=) yapılır.',
    },
    {
      prompt: 'İç içe parantez varsa hangi parantezden başlanır?',
      code: '((2 + 3) * 4)',
      options: ['En içteki parantez', 'En dıştaki parantez', 'Sağdaki sayı'],
      answerIndex: 0,
      hint: 'İç içe parantezlerde her zaman en içteki parantezden başlanır.',
    },
    {
      prompt: 'Mantıksal operatörler içinde EN YÜKSEK önceliğe sahip olan hangisidir?',
      code: 'AND / OR / NOT',
      options: ['NOT', 'AND', 'OR'],
      answerIndex: 0,
      hint: 'Mantıksal operatörlerde ilk olarak NOT (DEĞİL) uygulanır.',
    },
  ];
  precRules.forEach((c) => pushQ({ topic: 'precedence', ...c }));

  // D2: İşlem Önceliği Uygulamaları (25 Soru)
  const precApps = [
    ['2 + 3 * 4', 14, [20, 24], 'Önce 3 * 4 = 12, sonra 2 + 12 = 14.'],
    ['(2 + 3) * 4', 20, [14, 16], 'Önce parantez (2 + 3) = 5, sonra 5 * 4 = 20.'],
    ['10 - 6 / 2', 7, [2, 4], 'Önce 6 / 2 = 3, sonra 10 - 3 = 7.'],
    ['(10 - 6) / 2', 2, [7, 4], 'Önce parantez (10 - 6) = 4, sonra 4 / 2 = 2.'],
    ['4 * 2 + 3', 11, [20, 9], 'Önce 4 * 2 = 8, sonra 8 + 3 = 11.'],
    ['4 * (2 + 3)', 20, [11, 14], 'Önce parantez (2 + 3) = 5, sonra 4 * 5 = 20.'],
    ['20 - 3 * 5', 5, [85, 10], 'Önce 3 * 5 = 15, sonra 20 - 15 = 5.'],
    ['5 + 2 * 5', 15, [35, 12], 'Önce 2 * 5 = 10, sonra 5 + 10 = 15.'],
    ['(5 + 2) * 5', 35, [15, 25], 'Önce parantez (5 + 2) = 7, sonra 7 * 5 = 35.'],
    ['12 / 3 + 4', 8, [2, 6], 'Önce 12 / 3 = 4, sonra 4 + 4 = 8.'],
    ['12 / (2 + 4)', 2, [10, 6], 'Önce parantez (2 + 4) = 6, sonra 12 / 6 = 2.'],
    ['8 + 4 - 2', 10, [6, 14], 'Soldan sağa: 8 + 4 = 12, sonra 12 - 2 = 10.'],
    ['3 * (2 + 4)', 18, [10, 14], 'Önce parantez (2 + 4) = 6, sonra 3 * 6 = 18.'],
    ['18 - 8 / 2', 14, [5, 10], 'Önce 8 / 2 = 4, sonra 18 - 4 = 14.'],
    ['(18 - 8) / 2', 5, [14, 10], 'Önce parantez (18 - 8) = 10, sonra 10 / 2 = 5.'],
    ['6 + 4 * 3', 18, [30, 13], 'Önce 4 * 3 = 12, sonra 6 + 12 = 18.'],
    ['(6 + 4) * 3', 30, [18, 24], 'Önce parantez (6 + 4) = 10, sonra 10 * 3 = 30.'],
    ['15 - 2 * 4', 7, [52, 9], 'Önce 2 * 4 = 8, sonra 15 - 8 = 7.'],
    ['(60 + 80 + 40) / 3', 60, [180, 90], 'Ortalama: 180 / 3 = 60.'],
    ['(50 + 70) / 2', 60, [85, 120], 'Önce parantez 120, sonra 120 / 2 = 60.'],
    ['2 * 3 + 4 * 2', 14, [20, 18], 'Önce 2*3=6 ve 4*2=8, sonra 6 + 8 = 14.'],
    ['16 / 4 + 2 * 3', 10, [18, 12], 'Önce 16/4=4 ve 2*3=6, sonra 4 + 6 = 10.'],
  ];
  precApps.forEach(([expr, ans, dist, hint]) => {
    const { options, answerIndex } = makeNumericOptions(ans, dist);
    pushQ({
      topic: 'precedence',
      prompt: 'İşlem önceliğine dikkat! Bu ifadenin sonucu kaçtır?',
      code: `${expr} = ?`,
      options,
      answerIndex,
      hint,
    });
  });

  // Değişkenli işlem önceliği (3 Soru -> 22 + 3 = 25)
  const varPrec = [
    ['x = 10 ve y = 5 iken sonuç kaçtır?', 'x + y * 2', 20, [30, 17], 'Önce y * 2 = 10, sonra 10 + 10 = 20.'],
    ['a = 4 ve b = 2 iken sonuç kaçtır?', 'a * b + 3', 11, [20, 9], 'Önce 4 * 2 = 8, sonra 8 + 3 = 11.'],
    ['x = 6 ve y = 2 iken sonuç kaçtır?', '(x + y) * 3', 24, [12, 18], 'Önce (6 + 2) = 8, sonra 8 * 3 = 24.'],
  ];
  varPrec.forEach(([prompt, code, ans, dist, hint]) => {
    const { options, answerIndex } = makeNumericOptions(ans, dist);
    pushQ({ topic: 'precedence', prompt, code: `${code} = ?`, options, answerIndex, hint });
  });

  // D3: İfade ve Eşitlik (Atama) Ayrımı (20 Soru)
  const exprEqRules = [
    {
      prompt: 'Hesaplanan sonucu hafızada (değişkende) SAKLAMAYAN yapılara ne denir?',
      code: 'Örn: A + B',
      options: ['İfade', 'Eşitlik (Atama)', 'Döngü'],
      answerIndex: 0,
      hint: 'İfadeler sonuç üretir ancak bir değişkene kaydetmez.',
    },
    {
      prompt: 'Sağdaki ifadenin sonucunu soldaki değişkende (hafızada) SAKLAYAN yapıya ne denir?',
      code: 'Örn: C = A + B',
      options: ['Eşitlik (Atama)', 'İfade', 'Sadece Sayı'],
      answerIndex: 0,
      hint: 'Tek eşittir (=) ile sonucu değişkene aktaran yapılara Eşitlik (Atama) denir.',
    },
  ];
  exprEqRules.forEach((c) => pushQ({ topic: 'precedence', ...c }));

  const exprEqSamples = [
    ['A + B', true],
    ['C = A + B', false],
    ['Uzunluk * Genişlik', true],
    ['Alan = Uzunluk * Genişlik', false],
    ['A < B', true],
    ['Sonuc = A < B', false],
    ['A OR B', true],
    ['Durum = A OR B', false],
    ['5 * 8', true],
    ['Toplam = 5 + 8', false],
    ['X - 3', true],
    ['X = X + 1', false],
    ['Not1 + Not2', true],
    ['Ortalama = (Not1 + Not2) / 2', false],
    ['Sayi MOD 2', true],
    ['Kalan = Sayi MOD 2', false],
    ['NOT (A == B)', true],
    ['Kontrol = (A > 10) AND (B < 5)', false],
  ];
  exprEqSamples.forEach(([sample, isExpr]) => {
    pushQ({
      topic: 'precedence',
      prompt: 'Aşağıdaki yazım bir İFADE midir, yoksa EŞİTLİK (Atama) midir?',
      code: sample,
      options: ['İfade', 'Eşitlik (Atama)', 'Hatalı Yazım'],
      answerIndex: isExpr ? 0 : 1,
      hint: isExpr
        ? `"${sample}" bir değişkene atama (=) yapmadığı için İfadedir.`
        : `"${sample}" sonucu soldaki değişkene atadığı (=) için Eşitliktir.`,
    });
  });

  return questions;
}

export const QUESTION_BANK = generateQuestionBank();

/**
 * Fisher-Yates karıştırma algoritması ile öğrenciye özel tekrarsız soru destesi
 */
export function createShuffledDeck(allowedTopics = ['math', 'relational', 'logical', 'precedence']) {
  const activeSet = new Set(
    allowedTopics && allowedTopics.length ? allowedTopics : ['math', 'relational', 'logical', 'precedence']
  );
  const pool = QUESTION_BANK.filter((q) => activeSet.has(q.topic));
  const arr = [...(pool.length ? pool : QUESTION_BANK)];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
