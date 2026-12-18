import { VOCAB_DB } from '../../data';
import { normalizePinyinAsciiToken, speechSyllable } from './pinyin';

/** Composition breakdown: show only the first two bullet-separated glosses. */
export const slashSplitterFirstTwo = (rawEnglish) => {
  if (!rawEnglish) return '';
  const cleaned = cleanDefinition(rawEnglish);
  const parts = cleaned.split(/\s*•\s*/).map((p) => p.trim()).filter(Boolean);
  return parts.slice(0, 2).join(' • ');
};

const convertNumbersToTones = (text) => {
  const toneMap = {
    a: ['ā', 'á', 'ǎ', 'à', 'a'], e: ['ē', 'é', 'ě', 'è', 'e'],
    i: ['ī', 'í', 'ǐ', 'ì', 'i'], o: ['ō', 'ó', 'ǒ', 'ò', 'o'],
    u: ['ū', 'ú', 'ǔ', 'ù', 'u'], v: ['ǖ', 'ǘ', 'ǚ', 'ǜ', 'ü'], ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ', 'ü']
  };
  return text.replace(/([a-zA-ZüÜ]+)(\d)/g, (match, word, tone) => {
    const t = parseInt(tone) - 1;
    if (t < 0 || t > 4) return match;
    let v = '';
    if (word.includes('a')) v = 'a';
    else if (word.includes('e')) v = 'e';
    else if (word.includes('ou')) v = 'o';
    else {
      const vowels = word.match(/[iouüv]/g);
      if (vowels) v = vowels[vowels.length - 1];
    }
    if (v) return word.replace(v, toneMap[v][t]);
    return word;
  });
};

/** Trim / space syllables; supports tone-marked or tone-number pinyin of any length. */
const normalizePinyinRaw = (py) => {
  let s = String(py ?? '').trim();
  if (!s) return '';
  if (/[1-5]/.test(s)) {
    s = s.replace(/([a-zA-ZüÜ]+[1-5])/gi, '$1 ').replace(/\s+/g, ' ').trim();
  } else {
    s = s.replace(/\s+/g, ' ');
  }
  return s;
};

// Use the word's reading for each breakdown button when the syllables align.
export function wordReadings(word, pinyin) {
  const chars = Array.from(word);
  const parts = normalizePinyinRaw(pinyin).split(/\s+/);
  const readings = new Map();
  if (parts.length === chars.length) {
    chars.forEach((char, i) => {
      if (!readings.has(char)) readings.set(char, speechSyllable(parts[i]));
    });
  }
  return readings;
}

/** Stable key for homophone matching (per syllable; any word length). */
const pinyinHomophoneKey = (py) =>
  normalizePinyinRaw(py)
    .split(/[\s,/]+/)
    .map((t) => normalizePinyinAsciiToken(t))
    .filter(Boolean)
    .join('');

/** Full pinyin from VOCAB_DB when available (quiz source of truth). */
export const resolveQuizWordPinyin = (word) => {
  if (!word) return '';
  const id = word.id;
  const fromVocab = id != null ? VOCAB_DB.find((v) => v.id === id) : null;
  return normalizePinyinRaw(fromVocab?.pinyin ?? word.pinyin ?? '');
};

const enrichQuizOption = (word) => ({
  ...word,
  char: word.char ?? word.word ?? '',
  pinyin: resolveQuizWordPinyin(word),
});

/** Pinyin shown in the UI: lowercase for uniform capitalization, then tone-digit → marks. */
export const formatPinyinForDisplay = (py) => convertNumbersToTones(normalizePinyinRaw(py).toLowerCase().replace(/u:/g, 'ü'));

export const cleanDefinition = (text) => {
  if (!text) return '';
  return text
    // Clean up Trad|Simp format (e.g. "東西|东西" becomes just "东西")
    .replace(/[\u4e00-\u9fa5]+\|([\u4e00-\u9fa5]+)/g, '$1')
    // Find [dong1 xi1], convert to tone marks [dōng xī], and ensure spacing
    .replace(/\[(.*?)\]/g, (match, pinyin) => ` [${formatPinyinForDisplay(pinyin)}] `)
    .replace(/\//g, ' • ') // Slashes to bullets
    .replace(/\s+/g, ' ') // Fix any double spaces
    .replace(/^[\s•]+|[\s•]+$/g, '') // Trim edges
    .trim();
};

/** Fisher–Yates shuffle; returns a new array (does not mutate the input). */
export const shuffleArray = (items) => {
  const arr = Array.isArray(items) ? [...items] : [];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

/**
 * The string a given option will actually render for a question mode. Distractor
 * uniqueness must be enforced on THIS value (what the user sees), not on row id —
 * otherwise two different rows that share an english/pinyin string produce two
 * visually identical options while only one matches the correct answer's id.
 */
export const quizOptionDisplayKey = (option, questionMode) => {
  switch (questionMode) {
    case 'GUESS_PINYIN':
      return formatPinyinForDisplay(option.pinyin || '').normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
    case 'GUESS_CHAR':
      return (option.char ?? '').trim();
    case 'GUESS_ENGLISH':
    default:
      return cleanDefinition(option.def || '').trim().toLowerCase();
  }
};

// `targetWord` is the word being tested; `validPool` is the array of allowed words.
// `questionMode` selects which displayed string must stay unique across all options.
export const generateQuizOptions = (targetWord, validPool, questionMode = 'GUESS_ENGLISH') => {
  const correct = enrichQuizOption(targetWord);
  const baseKey = pinyinHomophoneKey(correct.pinyin);

  // Track every displayed string already in play (seeded with the correct answer)
  // so no distractor can duplicate the correct option or another distractor.
  const usedDisplayKeys = new Set([quizOptionDisplayKey(correct, questionMode)]);

  const distractors = [];
  const tryAddDistractor = (candidate) => {
    if (distractors.length >= 3) return;
    if (candidate.id === correct.id) return;
    const enriched = enrichQuizOption(candidate);
    const key = quizOptionDisplayKey(enriched, questionMode);
    // Empty keys can't be visually distinguished, so reject them too.
    if (!key || usedDisplayKeys.has(key)) return;
    usedDisplayKeys.add(key);
    distractors.push(enriched);
  };

  // 1. Prefer homophone distractors (same syllable sequence, tone-agnostic).
  const similarWords = shuffleArray(
    validPool.filter(
      (w) => w.id !== correct.id && pinyinHomophoneKey(w.pinyin) === baseKey
    )
  );
  // Random probability: aim for up to 0, 1, or 2 similar words.
  const numSimilar = Math.floor(Math.random() * 3);
  for (const w of similarWords) {
    if (distractors.length >= numSimilar) break;
    tryAddDistractor(w);
  }

  // 2. Fill the remaining slots with random words that are still string-unique.
  const randomWords = shuffleArray(validPool.filter((w) => w.id !== correct.id));
  for (const w of randomWords) {
    if (distractors.length >= 3) break;
    tryAddDistractor(w);
  }

  // 3. Uniqueness is now guaranteed — shuffle the finalized option array.
  return shuffleArray([correct, ...distractors]);
};
