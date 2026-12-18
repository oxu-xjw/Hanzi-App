import Constants from 'expo-constants';

/** Seven UI bands: 1–6 map to HSK 1–6; band 7 is advanced (VOCAB_DB / DB `hsk === 7`). */
export const HSK_DISPLAY_LEVELS = [1, 2, 3, 4, 5, 6, 7];

export const vocabHskForDisplayLevel = (displayLevel) => (displayLevel <= 6 ? displayLevel : 7);

export const formatHskLevelTitle = (displayLevel) => {
  if (displayLevel <= 6) return `HSK ${displayLevel}`;
  return 'HSK 7-9';
};

export const APP_VERSION = Constants.expoConfig?.version ?? Constants.manifest2?.extra?.expoClient?.version ?? '—';
/** Maximum distinct cards in a Learn or Review session, before retries. */
export const SESSION_WORD_CAP = 10;

export const THEME_KEY = '@hsk_theme_name_v9';
export const SETTINGS_KEY = '@hsk_settings_v8';
export const DAILY_STATS_KEY = '@hsk_daily_stats_v8';
export const REVIEW_CAP_KEY = '@hsk_review_cap_v9';
export const UNLOCKED_LEVELS_KEY = '@hsk_unlocked_levels_v8';
export const DEFAULT_UNLOCKED_LEVELS = [1];
export const STUDY_STREAK_KEY = '@hsk_study_streak_v10';

export const ABOUT_PRIVACY_BODY =
  'This app operates 100% offline. We do not collect, store, or transmit any personal data. All your study progress, statistics, and history remain entirely on your physical device. We do not use trackers or analytics.';

export const ABOUT_CC_CEDICT =
  'Dictionary data provided by CC-CEDICT. This work is licensed under a Creative Commons Attribution-ShareAlike 4.0 International License. You are allowed to use this data for both non-commercial and commercial purposes provided that you mention where you got the data from (attribution) and that in case you improve or add to the data, you will share these changes under the same license (share alike).';

export const ABOUT_MIT_LICENSE = `MIT License

Copyright (c) 2026 Yanis Zafirópulos (aka Dr.Kameleon)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

export const DEFAULT_DAILY_GOAL = 20;
export const DEFAULT_REVIEW_CAP = 20;
export const LEARN_PRESETS = [5, 10, 20];
export const REVIEW_PRESETS = [10, 20, 50];

export function normalizeUnlockedLevels(parsed) {
  const arr = Array.isArray(parsed) ? parsed : [];
  return [...new Set([1, ...arr])]
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 7)
    .sort((a, b) => a - b);
}
