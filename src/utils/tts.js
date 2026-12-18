import * as Speech from 'expo-speech';
import { useMemo, useRef } from 'react';
import { VOCAB_DB } from '../../data';
import { speechSyllable } from './pinyin';

// The bundled dictionary uses simplified as its primary key. Supplement its
// single headword reading with aligned syllables from HSK words.
const KNOWN_POLYPHONES = new Set('行重长乐还好得了着地为数只都没便觉教看空中降藏朝弹调角处传正分少更难种读打大说解系结差发干应相会兴薄血和折给要背供转量间强切率曾单省假露似划场落号涨钥勒');

function indexSpeechReadings(vocab) {
  const index = new Map();
  for (const { word, pinyin, hsk } of vocab) {
    const chars = Array.from(word);
    const parts = String(pinyin ?? '').trim().split(/\s+/);
    if (chars.length !== parts.length) continue;
    chars.forEach((char, i) => {
      const reading = speechSyllable(parts[i]);
      if (!reading) return;
      const entry = index.get(char) ?? { readings: new Set(), level: Infinity, uses: 0 };
      // Neutralization and tone sandhi in compounds aren't standalone readings.
      if (chars.length === 1 || (!reading.endsWith('5') && char !== '一' && char !== '不')) {
        entry.readings.add(reading);
      }
      if (chars.length === 1) entry.level = Math.min(entry.level, hsk);
      entry.uses++;
      index.set(char, entry);
    });
  }
  return index;
}

export function createSpeechResolver(db, vocab) {
  const cache = new Map();
  let index;

  async function lookup(char, target) {
    const rows = await db.getAllAsync('SELECT pinyin FROM dictionary WHERE simplified = ?', [char]);
    index ??= indexSpeechReadings(vocab);
    const readings = new Set(index.get(char)?.readings);
    for (const row of rows) readings.add(speechSyllable(row.pinyin));
    readings.delete('');
    readings.add(target);
    if (readings.size < 2 && !KNOWN_POLYPHONES.has(char)) return char;

    // Use idx_pinyin to find candidates, then check every reading of each one.
    const candidates = await db.getAllAsync(
      `SELECT simplified, pinyin FROM dictionary WHERE simplified IN (
         SELECT simplified FROM dictionary WHERE pinyin IN (?, ?) AND length(simplified) = 1
       )`,
      [target, target[0].toUpperCase() + target.slice(1)]
    );
    const ambiguous = new Set(candidates.filter(r => speechSyllable(r.pinyin) !== target).map(r => r.simplified));
    const matches = candidates.map(r => r.simplified).filter(c => {
      if (c === char || KNOWN_POLYPHONES.has(c) || ambiguous.has(c)) return false;
      const other = index.get(c)?.readings;
      return !other?.size || (other.size === 1 && other.has(target));
    });
    matches.sort((a, b) => {
      const x = index.get(a), y = index.get(b);
      return (x?.level ?? Infinity) - (y?.level ?? Infinity) || (y?.uses ?? 0) - (x?.uses ?? 0);
    });
    return matches[0] ?? char;
  }

  return (text, pinyin) => {
    if (!db || !pinyin || Array.from(text).length !== 1) return text;
    const target = speechSyllable(pinyin);
    if (!target) return text;
    const key = text + target;
    // Share an in-flight lookup across rapid taps. Retry transient errors later.
    if (!cache.has(key)) cache.set(key, lookup(text, target).catch(() => {
      cache.delete(key);
      return text;
    }));
    return cache.get(key);
  };
}

export function useSpeech(db) {
  const resolveSpeech = useMemo(() => createSpeechResolver(db, VOCAB_DB), [db]);
  const speechRequest = useRef(0);

  const speak = async (text, expectedPinyin = null) => {
    if (text == null || String(text).trim() === '') return;
    const request = ++speechRequest.current;
    try {
      await Speech.stop();
      const spoken = await resolveSpeech(String(text), expectedPinyin);
      if (request !== speechRequest.current) return;
      Speech.speak(spoken, { language: 'zh-CN', rate: 0.85 });
    } catch (error) {
      console.warn('Pronunciation playback failed', error);
    }
  };

  return speak;
}
