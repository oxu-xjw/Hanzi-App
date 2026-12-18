import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {
  PROGRESS_COLUMNS, fetchUserStats, getLevelStats, getTodayString,
  readProgressRows, replaceProgressRows,
} from '../../Database';
import {
  DAILY_STATS_KEY, HSK_DISPLAY_LEVELS, REVIEW_CAP_KEY, SETTINGS_KEY,
  STUDY_STREAK_KEY, THEME_KEY, UNLOCKED_LEVELS_KEY,
} from '../constants/config';
import { COLORS } from '../styles/theme';
import { dailyStatsForToday, loadStudyStreak } from './studyProgress';

const VERSION = 1;
const MAX_BYTES = 16 * 1024 * 1024;
const count = (n) => Number.isSafeInteger(n) && n >= 0;
const level = (n) => HSK_DISPLAY_LEVELS.includes(n);
const record = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const has = (v, key) => Object.prototype.hasOwnProperty.call(v, key);
const exact = (v, keys) => record(v) && Object.keys(v).length === keys.length && keys.every(k => has(v, k));

export class BackupError extends Error {}

function check(valid, field) {
  if (!valid) throw new BackupError(`Invalid Hanzi backup: ${field}. No data was changed.`);
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Daily stats use local Date.toDateString(), not the SQLite YYYY-MM-DD format.
function validLocalDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^\w{3} (\w{3}) (\d{2}) (\d{4})$/.exec(value);
  if (!match) return false;
  const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(match[1]);
  return new Date(Number(match[3]), month, Number(match[2]), 12).toDateString() === value;
}

function validateBackup(data) {
  check(record(data) && data.schemaVersion === VERSION, 'unsupported schema version');
  const keys = ['schemaVersion', 'exportedAt', 'userProgress', 'dailyStats', 'unlockedLevels', 'settings'];
  if (has(data, 'studyStreak')) keys.push('studyStreak');
  check(exact(data, keys), 'missing or unexpected fields');
  const { exportedAt, userProgress, dailyStats, unlockedLevels, settings, studyStreak } = data;
  check(typeof exportedAt === 'string' && Number.isFinite(Date.parse(exportedAt)) &&
    new Date(exportedAt).toISOString() === exportedAt, 'export date');

  check(Array.isArray(userProgress), 'progress list');
  const ids = new Set();
  for (const row of userProgress) {
    check(exact(row, PROGRESS_COLUMNS), 'progress columns');
    // Keep well-formed historical IDs even if a vocabulary update retired them.
    check(typeof row.word_id === 'string' && /^V[1-7]_\d{3,}$/.test(row.word_id) &&
      !ids.has(row.word_id) && level(row.hsk_level) && Number(row.word_id[1]) === row.hsk_level,
    'duplicate or invalid word ID or level');
    ids.add(row.word_id);
    check(Number.isInteger(row.srs_stage) && row.srs_stage >= 1 && row.srs_stage <= 16 &&
      (row.next_review_date === null || validDate(row.next_review_date)), 'review schedule');
    check([row.times_correct, row.times_wrong, row.correct_reviews, row.total_reviews].every(count) &&
      row.correct_reviews <= row.total_reviews, 'review counters');
  }

  check(exact(dailyStats, ['date', 'levelCounts', 'reviewCount']) && validLocalDate(dailyStats.date) &&
    count(dailyStats.reviewCount) && record(dailyStats.levelCounts) &&
    Object.entries(dailyStats.levelCounts).every(([k, v]) => /^[1-7]$/.test(k) && count(v)), 'daily counts');
  check(Array.isArray(unlockedLevels) && unlockedLevels.includes(1) && unlockedLevels.every(level) &&
    new Set(unlockedLevels).size === unlockedLevels.length, 'unlocked levels');
  check(exact(settings, ['theme', 'dailyLearnGoal', 'dailyReviewCap']) &&
    typeof settings.theme === 'string' && has(COLORS, settings.theme) &&
    [settings.dailyLearnGoal, settings.dailyReviewCap].every(n => Number.isSafeInteger(n) && n > 0),
  'theme or daily limits');
  if (has(data, 'studyStreak')) {
    check(exact(studyStreak, ['currentStreak', 'lastStudyDate']) && count(studyStreak.currentStreak) &&
      (validDate(studyStreak.lastStudyDate) || (studyStreak.lastStudyDate === null && studyStreak.currentStreak === 0)),
    'study streak');
  }
  return data;
}

export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('This file is not valid JSON. No data was changed.');
  }
  return validateBackup(data);
}

export async function exportProgress(db, { dailyStats, unlockedLevels, settings }) {
  if (!FileSystem.cacheDirectory || !(await Sharing.isAvailableAsync())) {
    throw new BackupError('File sharing is unavailable on this device.');
  }
  const payload = validateBackup({
    schemaVersion: VERSION,
    exportedAt: new Date().toISOString(),
    userProgress: await readProgressRows(db),
    dailyStats: dailyStatsForToday(dailyStats),
    unlockedLevels,
    settings,
    studyStreak: await loadStudyStreak(),
  });
  const uri = `${FileSystem.cacheDirectory}hanzi-app-backup-${getTodayString()}.json`;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify(payload, null, 2));
  await Sharing.shareAsync(uri, {
    mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Save Hanzi progress',
  });
}

export async function pickBackup() {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/json', copyToCacheDirectory: true, multiple: false,
  });
  if (result.canceled) return null;
  const file = result.assets[0];
  check(/\.json$/i.test(file.name), 'select a .json file');
  const size = file.size ?? (await FileSystem.getInfoAsync(file.uri)).size;
  check(count(size) && size > 0 && size <= MAX_BYTES, 'file is empty or exceeds 16 MB');
  return parseBackup(await FileSystem.readAsStringAsync(file.uri));
}

export async function restoreProgress(db, data, vocabById) {
  const { userProgress, settings, unlockedLevels, dailyStats, studyStreak } = validateBackup(data);
  const streak = studyStreak ?? { currentStreak: 0, lastStudyDate: null };
  const entries = [
    [THEME_KEY, settings.theme],
    [SETTINGS_KEY, JSON.stringify(settings.dailyLearnGoal)],
    [REVIEW_CAP_KEY, JSON.stringify(settings.dailyReviewCap)],
    [DAILY_STATS_KEY, JSON.stringify(dailyStats)],
    [UNLOCKED_LEVELS_KEY, JSON.stringify(unlockedLevels)],
    [STUDY_STREAK_KEY, JSON.stringify({ current_streak: streak.currentStreak, last_study_date: streak.lastStudyDate })],
  ];
  const previous = await AsyncStorage.multiGet(entries.map(([key]) => key));
  let storageStarted = false;
  let levelStats, userStats;
  try {
    await db.withExclusiveTransactionAsync(async (tx) => {
      await replaceProgressRows(tx, userProgress);
      levelStats = await getLevelStats(tx, getTodayString(), vocabById);
      userStats = await fetchUserStats(tx);
      storageStarted = true;
      await AsyncStorage.multiSet(entries);
    });
  } catch (error) {
    // AsyncStorage is outside SQLite. Undo partial writes or a failed SQL commit.
    if (storageStarted) {
      try {
        const present = previous.filter(([, value]) => value !== null);
        const absent = previous.filter(([, value]) => value === null).map(([key]) => key);
        if (present.length) await AsyncStorage.multiSet(present);
        if (absent.length) await AsyncStorage.multiRemove(absent);
      } catch {
        throw new BackupError('Import failed and some settings could not be restored. Check device storage and retry.');
      }
    }
    throw error;
  }
  return { levelStats, userStats, streak, settings, unlockedLevels, dailyStats: dailyStatsForToday(dailyStats) };
}
