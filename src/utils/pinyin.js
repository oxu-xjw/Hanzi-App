// Speech needs the tone, unlike the forgiving dictionary search.
const PINYIN_TONES = ['\u0304', '\u0301', '\u030c', '\u0300'];

export function speechSyllable(pinyin) {
  const raw = String(pinyin ?? '').trim().toLowerCase().normalize('NFD')
    .replace(/u\u0308|v/g, 'u:');
  const mark = PINYIN_TONES.findIndex((accent) => raw.includes(accent));
  const plain = mark < 0 ? raw : raw.replace(PINYIN_TONES[mark], '');
  const match = /^([a-z]+(?::[a-z]*)?)([0-5]?)$/.exec(plain);
  if (!match) return '';
  const digit = match[2] === '0' ? '5' : match[2];
  if (mark >= 0 && digit && Number(digit) !== mark + 1) return '';
  return match[1] + (digit || (mark >= 0 ? mark + 1 : 5));
}

/** ASCII-ish syllable token for pinyin matching (tones stripped, ü→v, digits removed). */
export function normalizePinyinAsciiToken(str) {
  if (str == null || str === '') return '';
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ü/g, 'v')
    .replace(/\d/g, '')
    .replace(/[^a-zv]/g, '');
}
