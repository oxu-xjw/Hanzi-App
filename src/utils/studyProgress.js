import AsyncStorage from '@react-native-async-storage/async-storage';
import { getTodayString, localYesterdayYmd } from '../../Database';
import {
  DEFAULT_UNLOCKED_LEVELS,
  STUDY_STREAK_KEY,
  UNLOCKED_LEVELS_KEY,
  normalizeUnlockedLevels,
} from '../constants/config';

export function dailyStatsForToday(stats) {
  const date = new Date().toDateString();
  if (stats?.date !== date) return { date, levelCounts: {}, reviewCount: 0 };
  // Older saves have only a combined levelCounts map. Preserve it as Learn history.
  return {
    date,
    levelCounts: stats.levelCounts ?? {},
    reviewCount: stats.reviewCount ?? 0,
  };
}

export function remainingReviews(stats, cap) {
  return Math.max(0, cap - stats.reviewCount);
}

export function countCompletedSession(stats, mode, level, count) {
  const today = dailyStatsForToday(stats);
  if (mode === 'review') return { ...today, reviewCount: today.reviewCount + count };
  const learned = today.levelCounts[level] || 0;
  return { ...today, levelCounts: { ...today.levelCounts, [level]: learned + count } };
}

/** Load progression-unlocked HSK bands from AsyncStorage; new users get HSK 1 only. */
export async function loadUnlockedLevels() {
  try {
    const stored = await AsyncStorage.getItem(UNLOCKED_LEVELS_KEY);
    if (!stored) return [...DEFAULT_UNLOCKED_LEVELS];
    const parsed = JSON.parse(stored);
    return normalizeUnlockedLevels(parsed);
  } catch {
    return [...DEFAULT_UNLOCKED_LEVELS];
  }
}

export async function loadStudyStreak() {
  try {
    const raw = await AsyncStorage.getItem(STUDY_STREAK_KEY);
    if (!raw) return { currentStreak: 0, lastStudyDate: null };
    const parsed = JSON.parse(raw);
    const rawLast = parsed.last_study_date;
    const trimmed =
      rawLast != null && String(rawLast).trim() !== '' ? String(rawLast).trim().slice(0, 10) : '';
    const lastStudyDate = trimmed.length === 10 ? trimmed : null;

    /** No calendar date ⇒ treat as fresh user; ignore orphan current_streak in JSON. */
    if (!lastStudyDate) {
      return { currentStreak: 0, lastStudyDate: null };
    }

    let currentStreak = Number(parsed.current_streak);
    if (!Number.isFinite(currentStreak) || currentStreak < 0) currentStreak = 0;
    else currentStreak = Math.floor(currentStreak);

    return { currentStreak, lastStudyDate };
  } catch {
    return { currentStreak: 0, lastStudyDate: null };
  }
}

/** Calendar-day streak: compares YYYY-MM-DD strings only (local tz; no rolling 24 h). */
export async function recordStudySessionComplete() {
  const today = getTodayString();
  const yesterday = localYesterdayYmd();
  const { currentStreak, lastStudyDate } = await loadStudyStreak();

  if (lastStudyDate === today) return currentStreak;

  const nextStreak = lastStudyDate === yesterday ? currentStreak + 1 : 1;
  await AsyncStorage.setItem(
    STUDY_STREAK_KEY,
    JSON.stringify({ last_study_date: today, current_streak: nextStreak })
  );
  return nextStreak;
}

export function resolveDisplayStreak(currentStreak, lastStudyDate) {
  const today = getTodayString();
  const yesterday = localYesterdayYmd();
  const last = lastStudyDate != null ? String(lastStudyDate).trim().slice(0, 10) : '';
  if (!last) return 0;
  if (last === today || last === yesterday) return currentStreak;
  return 0;
}
