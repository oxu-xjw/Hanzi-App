import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import * as SQLite from 'expo-sqlite';
import { normalizePinyinAsciiToken } from './src/utils/pinyin';

// Days until next review for each SRS stage (1–16). Stage caps at 16 for interval lookup.
export const SRS_INTERVALS = {
  1: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 5,
  6: 7,
  7: 10,
  8: 14,
  9: 21,
  10: 30,
  11: 45,
  12: 60,
  13: 90,
  14: 120,
  15: 180,
  16: 9999,
};

function formatLocalDateYmd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Today's local calendar date as YYYY-MM-DD (calendar-day boundary; no time stored). */
export function getTodayString() {
  return formatLocalDateYmd(new Date());
}

/**
 * Starting from a YYYY-MM-DD string (prefix), add whole calendar days in local time.
 * Always returns YYYY-MM-DD for SRS fields.
 */
export function addDaysToString(dateString, days) {
  const head = String(dateString ?? '').trim().slice(0, 10);
  const parts = head.split('-').map((x) => parseInt(x, 10));
  const y = parts[0];
  const m = parts[1];
  const day = parts[2];
  const base =
    y > 0 && m >= 1 && m <= 12 && day >= 1 && day <= 31 ? new Date(y, m - 1, day) : new Date();
  const n = Number(days);
  const add = Number.isFinite(n) ? Math.trunc(n) : 0;
  base.setDate(base.getDate() + add);
  return formatLocalDateYmd(base);
}

/** Calendar day interval from today — used when scheduling next_review_date. */
export const getNextReviewDateString = (intervalDays) => addDaysToString(getTodayString(), intervalDays);

/** Today YYYY-MM-DD (alias). */
export function localTodayYmd() {
  return getTodayString();
}

/** Yesterday YYYY-MM-DD via local calendar arithmetic (not 24 h). */
export function localYesterdayYmd() {
  return addDaysToString(getTodayString(), -1);
}

/** Calendar days from now for the given SRS stage (clamped 1–16). */
export function intervalDaysForStage(stage) {
  const s = Math.max(1, Math.min(Number(stage) || 1, 16));
  return SRS_INTERVALS[s] ?? SRS_INTERVALS[16];
}

async function ensureUserProgressSchema(db) {
  // Let inspection failures propagate to the database-open error handler.
  const cols = await db.getAllAsync('PRAGMA table_info(user_progress)');
  const wordId = cols.find((c) => c.name === 'word_id');
  if (wordId?.type.toLowerCase().includes('int')) {
    await db.execAsync(`DROP TABLE IF EXISTS user_progress`);
  }
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS user_progress (
      word_id TEXT PRIMARY KEY,
      hsk_level INTEGER,
      srs_stage INTEGER NOT NULL DEFAULT 1,
      next_review_date TEXT,
      times_correct INTEGER DEFAULT 0,
      times_wrong INTEGER DEFAULT 0,
      correct_reviews INTEGER NOT NULL DEFAULT 0,
      total_reviews INTEGER NOT NULL DEFAULT 0
    );
  `);
  await db.execAsync(`CREATE INDEX IF NOT EXISTS idx_user_progress_hsk ON user_progress(hsk_level)`);
  await db.execAsync(`CREATE INDEX IF NOT EXISTS idx_user_progress_next ON user_progress(next_review_date)`);
  await ensureUserProgressAccuracyColumns(db);
}

async function ensureUserProgressAccuracyColumns(db) {
  try {
    const cols = await db.getAllAsync(`PRAGMA table_info(user_progress)`);
    if (!cols.length) return;
    const names = new Set(cols.map((c) => c.name));
    if (!names.has('correct_reviews')) {
      await db.execAsync(
        `ALTER TABLE user_progress ADD COLUMN correct_reviews INTEGER NOT NULL DEFAULT 0`
      );
    }
    if (!names.has('total_reviews')) {
      await db.execAsync(
        `ALTER TABLE user_progress ADD COLUMN total_reviews INTEGER NOT NULL DEFAULT 0`
      );
    }
  } catch (e) {
    console.warn('Failed to ensure user_progress accuracy columns', e);
  }
}

async function setupDatabase(db) {
  await ensureUserProgressSchema(db);

  try {
    const cols = await db.getAllAsync(`PRAGMA table_info(dictionary)`);
    const hasHskLevel = cols.some((c) => c.name === 'hsk_level');
    if (!hasHskLevel) {
      await db.execAsync(`ALTER TABLE dictionary ADD COLUMN hsk_level INTEGER`);
    }
    await db.execAsync(
      `CREATE INDEX IF NOT EXISTS idx_dictionary_hsk_level ON dictionary(hsk_level)`
    );
  } catch (e) {
    console.warn('Failed to ensure hsk_level column on dictionary', e);
  }
}

export const populateHskLevels = async (db, entries, { force = false } = {}) => {
  if (!db || !Array.isArray(entries) || entries.length === 0) return false;

  if (!force) {
    try {
      const row = await db.getFirstAsync(
        `SELECT 1 AS hit FROM dictionary WHERE hsk_level IS NOT NULL LIMIT 1`
      );
      if (row && row.hit === 1) return false;
    } catch (e) {
      console.warn('populateHskLevels precheck failed', e);
    }
  }

  const byLevel = new Map();
  for (const e of entries) {
    if (!e || !e.char || !e.hsk) continue;
    if (!byLevel.has(e.hsk)) byLevel.set(e.hsk, new Set());
    byLevel.get(e.hsk).add(e.char);
  }
  if (byLevel.size === 0) return false;

  try {
    await db.withTransactionAsync(async () => {
      for (const [level, charSet] of byLevel) {
        const chars = Array.from(charSet);
        const CHUNK = 400;
        for (let i = 0; i < chars.length; i += CHUNK) {
          const slice = chars.slice(i, i + CHUNK);
          const placeholders = slice.map(() => '?').join(', ');
          await db.runAsync(
            `UPDATE dictionary
             SET hsk_level = ?
             WHERE simplified IN (${placeholders})
             AND (hsk_level IS NULL OR hsk_level > ?)`,
            [level, ...slice, level]
          );
        }
      }
    });
    return true;
  } catch (e) {
    console.warn('populateHskLevels failed', e);
    return false;
  }
};

/**
 * New words for Learn: VOCAB_DB rows at `hskLevel` with no `user_progress` row.
 * Applies `limit` (daily learn quota for this session).
 */
export const fetchNewLearnWords = async (db, hskLevel, limit, vocabDb) => {
  if (!db || !Array.isArray(vocabDb) || limit <= 0) return [];
  const rows = await db.getAllAsync(`SELECT word_id FROM user_progress`);
  const seen = new Set(rows.map((r) => r.word_id));
  const pool = [];
  for (const w of vocabDb) {
    if (w.hsk !== hskLevel || seen.has(w.id)) continue;
    pool.push(w);
  }
  pool.sort((a, b) => (Number(b.freq) || 0) - (Number(a.freq) || 0));
  return pool.slice(0, limit);
};

/**
 * Due reviews: `user_progress` with next_review_date (YYYY-MM-DD prefix) <= today.
 * Compares as plain strings on the date prefix (calendar days, no datetime()/hour).
 */
export const fetchDueReviews = async (db, limit, hskLevel, todayYmd, vocabById) => {
  if (!db || limit <= 0) return [];
  const params = [todayYmd];
  let sql = `
    SELECT word_id FROM user_progress
    WHERE next_review_date IS NOT NULL
      AND substr(trim(next_review_date), 1, 10) <= ?
  `;
  if (hskLevel != null) {
    sql += ` AND hsk_level = ?`;
    params.push(hskLevel);
  }
  // Old vocabulary IDs must not consume slots in the requested batch.
  sql += ` ORDER BY substr(trim(next_review_date), 1, 10) ASC, word_id ASC`;
  const rows = await db.getAllAsync(sql, params);
  const out = [];
  for (const r of rows) {
    const full = vocabById.get(r.word_id);
    if (full) {
      out.push({
        ...full,
        char: full.word,
      });
      if (out.length >= limit) break;
    }
  }
  return out;
};

/**
 * Cram mode: random sample of words the user has already started (in user_progress).
 * Does not filter by due date — SRS schedule is unchanged by cram sessions.
 */
export const fetchCramWords = async (db, limit = 50, hskLevel = null, vocabById) => {
  if (!db || limit <= 0 || !vocabById) return [];
  const params = [];
  let sql = `SELECT word_id FROM user_progress`;
  if (hskLevel != null) {
    sql += ` WHERE hsk_level = ?`;
    params.push(hskLevel);
  }
  sql += ` ORDER BY RANDOM() LIMIT ?`;
  params.push(limit);
  const rows = await db.getAllAsync(sql, params);
  const out = [];
  for (const r of rows) {
    const full = vocabById.get(r.word_id);
    if (full) {
      out.push({
        ...full,
        char: full.word,
      });
    }
  }
  return out;
};

/** Counts per HSK level: words with any progress, and words due for review today. */
export const getLevelStats = async (db, todayYmd, vocabById) => {
  const rows = await db.getAllAsync(
    `SELECT word_id, hsk_level, substr(trim(next_review_date), 1, 10) <= ? AS due
     FROM user_progress`,
    [todayYmd]
  );
  const learnedByLevel = {};
  const dueByLevel = {};
  for (const { word_id, hsk_level, due } of rows) {
    if (hsk_level == null || !vocabById.has(word_id)) continue;
    learnedByLevel[hsk_level] = (learnedByLevel[hsk_level] || 0) + 1;
    if (due) dueByLevel[hsk_level] = (dueByLevel[hsk_level] || 0) + 1;
  }
  return { learnedByLevel, dueByLevel };
};

/** Global stats for the home dashboard (words started + review accuracy). */
export async function fetchUserStats(db) {
  if (!db) return { wordsLearned: 0, accuracy: 0 };
  const countRow = await db.getFirstAsync(`SELECT COUNT(*) AS c FROM user_progress`);
  const accRow = await db.getFirstAsync(
    `SELECT COALESCE(SUM(correct_reviews), 0) AS correct, COALESCE(SUM(total_reviews), 0) AS total
     FROM user_progress`
  );
  const wordsLearned = Number(countRow?.c) || 0;
  const total = Number(accRow?.total) || 0;
  const correct = Number(accRow?.correct) || 0;
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
  return { wordsLearned, accuracy };
}

/**
 * Hard-delete SRS rows when resetting an HSK band from settings.
 * `word_id` matches VOCAB_DB `id` (not dictionary headwords). Also deletes rows with this
 * `hsk_level` tag to clear orphans / mismatched ids.
 */
export async function resetUserProgressForHskBand(db, hskBand, vocabWordIds) {
  if (!db) return;
  const ids = [...new Set((vocabWordIds || []).filter(Boolean))];
  await db.withTransactionAsync(async () => {
    const CHUNK = 400;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const slice = ids.slice(i, i + CHUNK);
      const ph = slice.map(() => '?').join(', ');
      await db.runAsync(`DELETE FROM user_progress WHERE word_id IN (${ph})`, slice);
    }
    await db.runAsync(`DELETE FROM user_progress WHERE hsk_level = ?`, [hskBand]);
  });
}

/** Wipe all local SRS / study rows (factory reset). */
export async function factoryResetDatabase(db) {
  if (!db) return;
  await db.execAsync('DELETE FROM user_progress;');
}

export const PROGRESS_COLUMNS = [
  'word_id', 'hsk_level', 'srs_stage', 'next_review_date',
  'times_correct', 'times_wrong', 'correct_reviews', 'total_reviews',
];

export function readProgressRows(db) {
  return db.getAllAsync(`SELECT ${PROGRESS_COLUMNS.join(', ')} FROM user_progress ORDER BY word_id`);
}

// The caller owns the transaction so a settings write failure also rolls back SQLite.
export async function replaceProgressRows(tx, rows) {
  const insert = await tx.prepareAsync(
    `INSERT INTO user_progress (${PROGRESS_COLUMNS.join(', ')})
     VALUES (${PROGRESS_COLUMNS.map(() => '?').join(', ')})`
  );
  try {
    await tx.execAsync('DELETE FROM user_progress');
    for (const row of rows) {
      await insert.executeAsync(PROGRESS_COLUMNS.map((column) => row[column]));
    }
  } finally {
    await insert.finalizeAsync();
  }
}

/** Increment review accuracy counters (skipped during cram / master review). */
export async function recordReviewAccuracy(db, wordId, correct) {
  if (!db || !wordId) return;
  const row = await db.getFirstAsync(`SELECT word_id FROM user_progress WHERE word_id = ?`, [wordId]);
  if (!row) return;
  await db.runAsync(
    `UPDATE user_progress
     SET total_reviews = total_reviews + 1,
         correct_reviews = correct_reviews + ?
     WHERE word_id = ?`,
    [correct ? 1 : 0, wordId]
  );
}

/** Commit the completed session's SRS and accuracy together, once per distinct word. */
export async function applySessionFirstTryAccuracy(db, attempts, mode, hskLevel) {
  if (mode !== 'learn' && mode !== 'review') return;
  await db.withTransactionAsync(async () => {
    for (const [wordId, correct] of attempts) {
      if (mode === 'review') {
        await updateReview(db, wordId, hskLevel, correct);
      } else {
        // Learn finishes only after all missed words have been answered correctly.
        await saveLearnedWord(db, wordId, hskLevel);
      }
      await recordReviewAccuracy(db, wordId, correct);
    }
  });
}

// These helpers run inside the session transaction.
async function saveLearnedWord(db, wordId, hskLevel) {
  const row = await db.getFirstAsync(`SELECT srs_stage FROM user_progress WHERE word_id = ?`, [wordId]);
  if (!row) {
    const stage = 1;
    const next = getNextReviewDateString(intervalDaysForStage(stage));
    await db.runAsync(
      `INSERT INTO user_progress (word_id, hsk_level, srs_stage, next_review_date, times_correct, times_wrong, correct_reviews, total_reviews)
       VALUES (?, ?, ?, ?, 1, 0, 0, 0)`,
      [wordId, hskLevel, stage, next]
    );
  } else {
    const newStage = Math.min((Number(row.srs_stage) || 1) + 1, 16);
    const next = getNextReviewDateString(intervalDaysForStage(newStage));
    await db.runAsync(
      `UPDATE user_progress SET srs_stage = ?, next_review_date = ?, times_correct = times_correct + 1, hsk_level = ? WHERE word_id = ?`,
      [newStage, next, hskLevel, wordId]
    );
  }
}

async function updateReview(db, wordId, hskLevel, correct) {
  const row = await db.getFirstAsync(`SELECT srs_stage FROM user_progress WHERE word_id = ?`, [wordId]);
  if (!row) return;

  const curr = Math.max(1, Number(row.srs_stage) || 1);

  if (correct) {
    const newStage = Math.min(curr + 1, 16);
    const next = getNextReviewDateString(intervalDaysForStage(newStage));
    await db.runAsync(
      `UPDATE user_progress SET srs_stage = ?, next_review_date = ?, times_correct = times_correct + 1, hsk_level = ? WHERE word_id = ?`,
      [newStage, next, hskLevel, wordId]
    );
  } else {
    const newStage = Math.max(1, Math.floor(curr / 2));
    const next = getNextReviewDateString(intervalDaysForStage(newStage));
    await db.runAsync(
      `UPDATE user_progress SET srs_stage = ?, next_review_date = ?, times_wrong = times_wrong + 1, hsk_level = ? WHERE word_id = ?`,
      [newStage, next, hskLevel, wordId]
    );
  }
}

/** Join all syllables in a stored pinyin string into one space-separated ASCII form. */
function flattenAsciiSyllablesFromPinyin(pinyin) {
  return String(pinyin || '')
    .split(/[,/\s]+/)
    .map((t) => normalizePinyinAsciiToken(t))
    .filter(Boolean)
    .join(' ');
}

/**
 * SQL expression: lowercased pinyin with tone diacritics mapped to plain vowels (ü→v).
 * Used so "xī" and "xi" share the same token shape for boundary checks.
 */
function sqlDetonePinyinColumn(colExpr) {
  let expr = `lower(${colExpr})`;
  const pairs = [
    ['ā', 'a'],
    ['á', 'a'],
    ['ǎ', 'a'],
    ['à', 'a'],
    ['ē', 'e'],
    ['é', 'e'],
    ['ě', 'e'],
    ['è', 'e'],
    ['ī', 'i'],
    ['í', 'i'],
    ['ǐ', 'i'],
    ['ì', 'i'],
    ['ō', 'o'],
    ['ó', 'o'],
    ['ǒ', 'o'],
    ['ò', 'o'],
    ['ū', 'u'],
    ['ú', 'u'],
    ['ǔ', 'u'],
    ['ù', 'u'],
    ['ǖ', 'v'],
    ['ǘ', 'v'],
    ['ǚ', 'v'],
    ['ǜ', 'v'],
    ['ü', 'v'],
  ];
  for (const [from, to] of pairs) {
    const f = from.replace(/'/g, "''");
    expr = `replace(${expr}, '${f}', '${to}')`;
  }
  return expr;
}

/** Detoned, lowercased pinyin with tone digits stripped and syllable separators normalized to spaces. */
function sqlNormalizePinyinForMatch(colExpr) {
  let expr = sqlDetonePinyinColumn(colExpr);
  for (const d of ['1', '2', '3', '4', '5']) {
    expr = `replace(${expr}, '${d}', '')`;
  }
  expr = `trim(replace(replace(replace(replace(${expr}, ',', ' '), '/', ' '), char(9), ' '), '  ', ' '))`;
  return expr;
}

const ZH_SQL_FETCH_LIMIT = 200;
const ZH_UI_RETURN_LIMIT = 50;

async function execZhSearch(db, sql, params = []) {
  try {
    const rows = await db.getAllAsync(sql, params);
    return rows ?? [];
  } catch (error) {
    console.error('Search failed:', error);
    return [];
  }
}

const VARIANT_CEDICT_HINT = /variant of|\bsee\b/i;

/** Bundled dictionary rows use `simplified` as PRIMARY KEY; expose it as `id` for UI keys. */
export const DICT_ROW_SELECT = 'simplified AS id, simplified, pinyin, english';
export const DICT_ROW_SELECT_ALIASED = 'd.simplified AS id, d.simplified, d.pinyin, d.english';
export const DICT_FTS_JOIN = 'JOIN dictionary d ON d.simplified = dictionary_fts.simplified';

export function dictionaryRowId(row) {
  return row?.id != null ? String(row.id) : String(row.simplified ?? '');
}

/**
 * From a CC-CEDICT-style "dummy" gloss, pick the simplified headword to follow.
 * Prefer `Traditional|Simplified` (Hanzi after `|`) — e.g. 戲|戏 → 戏.
 * Otherwise use the first Hanzi run after "variant of" / "see".
 */
export function extractVariantTargetSimplified(english) {
  if (!english || typeof english !== 'string' || !VARIANT_CEDICT_HINT.test(english)) return null;
  const pipe = english.match(/([\u4e00-\u9fff]+)\|([\u4e00-\u9fff]+)/);
  if (pipe?.[2]) return pipe[2];
  const tail = english.match(/(?:variant of|see)\s+([\u4e00-\u9fff]+)/i);
  if (tail?.[1]) return tail[1];
  return null;
}

async function fetchEnglishForHeadword(db, simplified) {
  if (!db || !simplified) return null;
  try {
    const row = await db.getFirstAsync(
      `SELECT english FROM dictionary WHERE simplified = ? ORDER BY length(english) DESC LIMIT 1`,
      [simplified]
    );
    return row?.english ?? null;
  } catch (e) {
    console.warn('fetchEnglishForHeadword failed', e);
    return null;
  }
}

/**
 * Replaces "variant of …" / "see …" dummy glosses with the target entry's `english` from SQLite.
 */
export async function resolveCedictEnglish(db, english, depth = 0) {
  if (!db || !english || depth > 5) return english;
  if (!VARIANT_CEDICT_HINT.test(english)) return english;
  const target = extractVariantTargetSimplified(english);
  if (!target) return english;
  const real = await fetchEnglishForHeadword(db, target);
  if (!real || real.trim() === '' || real === english) return english;
  if (VARIANT_CEDICT_HINT.test(real)) {
    return resolveCedictEnglish(db, real, depth + 1);
  }
  return real;
}

/** Resolve dummy variant rows in batch (shared target cache). */
export async function resolveDictionaryRowsEnglish(db, rows) {
  if (!db || !Array.isArray(rows) || rows.length === 0) return rows;
  const cache = new Map();
  const out = [];
  for (const r of rows) {
    let eng = r.english;
    if (eng && VARIANT_CEDICT_HINT.test(eng)) {
      const target = extractVariantTargetSimplified(eng);
      if (target) {
        if (!cache.has(target)) {
          cache.set(target, await resolveCedictEnglish(db, eng));
        }
        eng = cache.get(target) || eng;
      }
    }
    out.push({ ...r, english: eng });
  }
  return out;
}

/**
 * ZH dictionary search: FTS / prefix-indexed pinyin only (no leading-wildcard LIKE).
 * SQLite returns up to ZH_SQL_FETCH_LIMIT rows ordered shortest-first; JS sorts with
 * componentBoost, then slices to ZH_UI_RETURN_LIMIT for the FlatList.
 */
export async function searchDictionaryZh(
  db,
  rawQuery,
  freqLookup = {},
  _limit = 300,
  componentBoost = {}
) {
  if (!db || !rawQuery || String(rawQuery).trim().length === 0) {
    return [];
  }

  const q = String(rawQuery).trim();
  const sqlLimit = ZH_SQL_FETCH_LIMIT;
  const getFreq = (simp) => Number(freqLookup[simp]) || 0;

  const hasHanzi = /[\u3400-\u9fff\uf900-\ufaff]/.test(q);
  const latinTokens = q
    .split(/\s+/)
    .map((t) => normalizePinyinAsciiToken(t))
    .filter(Boolean);
  const looksLatinOnly =
    latinTokens.length > 0 &&
    !hasHanzi &&
    /^[\s\-a-zA-Z\u00fc\u00dc0-9]+$/i.test(q.trim());

  const merged = new Map();

  const addAll = (list) => {
    for (const r of list) {
      const simp = r?.simplified;
      if (!simp) continue;
      const id = String(simp);
      if (merged.has(id)) continue;
      merged.set(id, {
        id,
        simplified: simp,
        pinyin: r.pinyin,
        english: r.english,
      });
    }
  };

  const orderByShortest = 'ORDER BY length(d.simplified) ASC';
  const orderByShortestBare = 'ORDER BY length(simplified) ASC';

  // —— Hanzi (and mixed) paths: exact headword + FTS phrase
  if (hasHanzi) {
    const exactSql = `SELECT ${DICT_ROW_SELECT} FROM dictionary WHERE simplified = ? ${orderByShortestBare} LIMIT ?`;
    addAll(await execZhSearch(db, exactSql, [q, sqlLimit]));

    const esc = q.replace(/"/g, '""');
    const hanziFtsSql = `SELECT ${DICT_ROW_SELECT_ALIASED}
         FROM dictionary_fts
         ${DICT_FTS_JOIN}
         WHERE dictionary_fts MATCH ?
         ${orderByShortest}
         LIMIT ?`;
    addAll(await execZhSearch(db, hanziFtsSql, [`{simplified pinyin} : "${esc}"`, sqlLimit]));
  }

  // —— Latin / Pinyin: FTS prefix + index-friendly pinyin prefix (no leading % wildcards)
  if (looksLatinOnly) {
    const ftsTerms = latinTokens.map((t) => `${t}*`).join(' ');
    const pinyinFtsSql = `SELECT ${DICT_ROW_SELECT_ALIASED}
         FROM dictionary_fts
         ${DICT_FTS_JOIN}
         WHERE dictionary_fts MATCH ?
         ${orderByShortest}
         LIMIT ?`;
    addAll(await execZhSearch(db, pinyinFtsSql, [`pinyin : ${ftsTerms}`, sqlLimit]));

    if (latinTokens.length === 1) {
      const tok = latinTokens[0].toLowerCase();
      const prefixSql = `SELECT ${DICT_ROW_SELECT}
         FROM dictionary
         WHERE lower(pinyin) LIKE ?
         ${orderByShortestBare}
         LIMIT ?`;
      addAll(await execZhSearch(db, prefixSql, [`${tok}%`, sqlLimit]));
    }
  }

  // —— Fallback when query is neither pure-Latin nor contains Hanzi
  if (!hasHanzi && !looksLatinOnly) {
    const esc = q.replace(/"/g, '""');
    const fbSql = `SELECT ${DICT_ROW_SELECT_ALIASED}
         FROM dictionary_fts
         ${DICT_FTS_JOIN}
         WHERE dictionary_fts MATCH ?
         ${orderByShortest}
         LIMIT ?`;
    addAll(await execZhSearch(db, fbSql, [`{simplified pinyin} : "${esc}"`, sqlLimit]));
  }

  let rows = Array.from(merged.values());
  rows = await resolveDictionaryRowsEnglish(db, rows);
  rows = rows.map((r) => ({
    id: String(r.simplified),
    simplified: r.simplified,
    pinyin: r.pinyin,
    english: r.english,
  }));

  const getBoost = (simp) => Number(componentBoost[simp]) || 0;
  const sortFreq = (simp) => {
    const base = getFreq(simp);
    if (base > 0) return base;
    if (simp && simp.length === 1) return getBoost(simp);
    return 0;
  };

  const rankRow = (r) => {
    const simp = r.simplified;
    if (simp === q) return 0;
    if (looksLatinOnly && latinTokens.length) {
      const flat = flattenAsciiSyllablesFromPinyin(r.pinyin);
      if (flat === latinTokens.join(' ')) return 1;
      if (simp.length === 1 && latinTokens.length === 1 && flat === latinTokens[0]) return 1;
    }
    return 2;
  };

  rows.sort((a, b) => {
    const ra = rankRow(a);
    const rb = rankRow(b);
    if (ra !== rb) return ra - rb;
    const la = (a.simplified || '').length;
    const lb = (b.simplified || '').length;
    if (la !== lb) return la - lb;
    return sortFreq(b.simplified) - sortFreq(a.simplified);
  });

  const results = rows.slice(0, ZH_UI_RETURN_LIMIT);
  return results;
}

export async function openDatabase() {
  const dbName = 'hanzi_v3.db';
  const dbPath = `${FileSystem.documentDirectory}SQLite/${dbName}`;

  const dbDir = `${FileSystem.documentDirectory}SQLite`;
  const dirInfo = await FileSystem.getInfoAsync(dbDir);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(dbDir, { intermediates: true });
  }

  const dbInfo = await FileSystem.getInfoAsync(dbPath);

  if (!dbInfo.exists) {
    if (__DEV__) {
      console.log('Database not found on device. Copying from assets...');
    }
    const asset = Asset.fromModule(require('./assets/db/hanzi_v3.db'));
    await asset.downloadAsync();
    await FileSystem.copyAsync({
      from: asset.localUri || asset.uri,
      to: dbPath,
    });
    if (__DEV__) {
      console.log('Database successfully copied!');
    }
  } else if (__DEV__) {
    console.log('Database already exists on device. Opening directly.');
  }

  const db = await SQLite.openDatabaseAsync(dbName);
  await setupDatabase(db);
  return db;
};
