import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, StatusBar, View } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import {
  DICT_FTS_JOIN,
  DICT_ROW_SELECT,
  DICT_ROW_SELECT_ALIASED,
  dictionaryRowId,
  fetchCramWords,
  fetchDueReviews,
  fetchNewLearnWords,
  fetchUserStats,
  factoryResetDatabase,
  getLevelStats,
  getTodayString,
  openDatabase,
  populateHskLevels,
  resetUserProgressForHskBand,
  resolveCedictEnglish,
  resolveDictionaryRowsEnglish,
  applySessionFirstTryAccuracy,
  searchDictionaryZh,
} from './Database';
import { VOCAB_DB } from './data';
import {
  DAILY_STATS_KEY,
  DEFAULT_DAILY_GOAL,
  DEFAULT_REVIEW_CAP,
  DEFAULT_UNLOCKED_LEVELS,
  REVIEW_CAP_KEY,
  SESSION_WORD_CAP,
  SETTINGS_KEY,
  STUDY_STREAK_KEY,
  THEME_KEY,
  UNLOCKED_LEVELS_KEY,
  formatHskLevelTitle,
  vocabHskForDisplayLevel,
} from './src/constants/config';
import { styles } from './src/styles/appStyles';
import { COLORS } from './src/styles/theme';
import {
  cleanDefinition,
  generateQuizOptions,
  shuffleArray,
  slashSplitterFirstTwo,
  wordReadings,
} from './src/utils/quizHelpers';
import {
  countCompletedSession,
  dailyStatsForToday,
  loadStudyStreak,
  loadUnlockedLevels,
  recordStudySessionComplete,
  remainingReviews,
  resolveDisplayStreak,
} from './src/utils/studyProgress';
import { useSpeech } from './src/utils/tts';
import { BackupError, exportProgress, pickBackup, restoreProgress } from './src/utils/backup';
import DashboardScreen from './src/screens/DashboardScreen';
import DictionaryScreen from './src/screens/DictionaryScreen';
import QuizScreen from './src/screens/QuizScreen';
import SettingsScreen from './src/screens/SettingsScreen';

export default function App() {
  // APP STATE
  const [isLoading, setIsLoading] = useState(true); 
  const [view, setView] = useState('menu'); 
  const [selectedLevel, setSelectedLevel] = useState(1);
  const [themeName, setThemeName] = useState('light'); 
  const [showSettings, setShowSettings] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const backupInFlight = useRef(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [quizMode, setQuizMode] = useState('learn'); // 'learn', 'review', 'review_all', 'cram'
  /** Read-only quiz session: no SRS / daily-stats writes (see handleAnswer). */
  const [isCramMode, setIsCramMode] = useState(false);
  
  // DICTIONARY STATE
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedDictQuery, setDebouncedDictQuery] = useState('');
  const [searchMode, setSearchMode] = useState('zh'); // 'zh' or 'en'
  const [dictionaryResults, setDictionaryResults] = useState([]);
  const [visibleCount, setVisibleCount] = useState(50);
  const [selectedWord, setSelectedWord] = useState(null);
  const [wordDetailRelated, setWordDetailRelated] = useState([]);

  // DATA STATE
  const [db, setDb] = useState(null);
  const speak = useSpeech(db);
  const [dailyGoal, setDailyGoal] = useState(DEFAULT_DAILY_GOAL);
  const [reviewCap, setReviewCap] = useState(DEFAULT_REVIEW_CAP);
  const [dailyStats, setDailyStats] = useState(() => dailyStatsForToday());
  const todayStats = dailyStatsForToday(dailyStats);

  // Refresh disabled menu buttons even if the app stays open overnight.
  useEffect(() => {
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    const timer = setTimeout(() => setDailyStats(dailyStatsForToday), midnight.getTime() - Date.now());
    return () => clearTimeout(timer);
  }, [todayStats.date]);
  const [unlockedLevels, setUnlockedLevels] = useState([...DEFAULT_UNLOCKED_LEVELS]); 
  const [streak, setStreak] = useState(0);
  const [userStats, setUserStats] = useState({ wordsLearned: 0, accuracy: 0 });
  const [levelStats, setLevelStats] = useState({ learnedByLevel: {}, dueByLevel: {} });
  
  // QUIZ STATE
  const [quizQueue, setQuizQueue] = useState([]);
  const [failedQueue, setFailedQueue] = useState([]); 
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [totalQuestions, setTotalQuestions] = useState(0);
  
  const [isFinished, setIsFinished] = useState(false);
  const [currentOptions, setCurrentOptions] = useState([]);
  const [cardQuestionMode, setCardQuestionMode] = useState('GUESS_ENGLISH');
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [resultComposition, setResultComposition] = useState([]);
  const optionsGenRunId = useRef(0);
  const quizLaunchSeqRef = useRef(0);
  const compositionSeqRef = useRef(0);
  const cardPhaseRef = useRef('ready');
  const savingSessionRef = useRef(false);
  // One first-attempt outcome per word. Keep it through retries and discard it on exit.
  const sessionFirstAttemptRef = useRef(new Map());

  // LEARN PHASE STATE
  // learnBatch: the batch of brand-new words pulled from SQLite for this session.
  // learnPhase: 'LOADING' | 'SLIDES' | 'QUIZ' | 'DONE' — drives the Learn UI.
  // slideIndex: index of the current intro slide.
  const [learnBatch, setLearnBatch] = useState([]);
  const [learnPhase, setLearnPhase] = useState('LOADING');
  const [slideIndex, setSlideIndex] = useState(0);
  const sessionStreakRecordedRef = useRef(false);

  const vocabById = useMemo(() => {
    const m = new Map();
    for (const w of VOCAB_DB) m.set(w.id, w);
    return m;
  }, []);

  const wordToHskMap = useMemo(() => {
    const m = new Map();
    for (const w of VOCAB_DB) {
      if (!m.has(w.word)) m.set(w.word, w.hsk);
    }
    return m;
  }, []);

  const vocabFreqByWord = useMemo(
    () => Object.fromEntries(VOCAB_DB.map((v) => [v.word, Number(v.freq) || 0])),
    []
  );

  /** Max VOCAB freq among multi-char words that contain this character (boosts freq-0 singles in search). */
  const vocabCharComponentBoost = useMemo(() => {
    const m = {};
    for (const w of VOCAB_DB) {
      if (!w.word || w.word.length < 2) continue;
      const f = Number(w.freq) || 0;
      for (const ch of w.word) {
        m[ch] = Math.max(m[ch] || 0, f);
      }
    }
    return m;
  }, []);

  const fetchQuizWordComposition = async (hanziWord, fullPinyin) => {
    if (!hanziWord || hanziWord.length <= 1) return [];

    const readings = wordReadings(hanziWord, fullPinyin);
    const orderedUniqueChars = [];
    const seenChar = new Set();
    for (const ch of hanziWord) {
      if (!seenChar.has(ch)) {
        seenChar.add(ch);
        orderedUniqueChars.push(ch);
      }
    }

    const result = [];
    for (const c of orderedUniqueChars) {
      const expectedPy = readings.get(c);
      let row = null;
      if (db && expectedPy) {
        try {
          row = await db.getFirstAsync(
            `SELECT ${DICT_ROW_SELECT} FROM dictionary
             WHERE simplified = ? AND (pinyin = ? OR trim(pinyin) = trim(?) OR lower(trim(pinyin)) = lower(trim(?)))`,
            [c, expectedPy, expectedPy, expectedPy]
          );
        } catch (e) {
          console.warn('Quiz composition strict match failed', e);
        }
      }
      if (!row && db) {
        try {
          row = await db.getFirstAsync(
            `SELECT ${DICT_ROW_SELECT} FROM dictionary WHERE simplified = ? ORDER BY length(pinyin) ASC LIMIT 1`,
            [c]
          );
        } catch (e) {
          console.warn('Quiz composition fallback query failed', e);
        }
      }

      if (row) {
        const eng = await resolveCedictEnglish(db, row.english);
        result.push({
          id: dictionaryRowId(row),
          char: row.simplified,
          pinyin: expectedPy || row.pinyin,
          def: slashSplitterFirstTwo(eng),
          hsk: wordToHskMap.get(row.simplified) || 999,
        });
      } else {
        const v = VOCAB_DB.find((x) => x.word === c);
        if (v) {
          result.push({
            id: String(v.id),
            char: v.word,
            pinyin: expectedPy || v.pinyin,
            def: slashSplitterFirstTwo(v.def),
            hsk: v.hsk ?? 999,
          });
        }
      }
    }
    result.sort((a, b) => hanziWord.indexOf(a.char) - hanziWord.indexOf(b.char));
    return result;
  };

  const theme = COLORS[themeName] || COLORS.light;

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.background)
      .catch((error) => console.warn('Could not set window background', error));
  }, [theme.background]);

  const refreshLevelStats = async () => {
    if (!db) return;
    try {
      const stats = await getLevelStats(db, getTodayString(), vocabById);
      setLevelStats(stats);
    } catch (e) {
      console.warn('getLevelStats failed', e);
    }
  };

  const refreshUserStats = async () => {
    if (!db) return;
    try {
      const stats = await fetchUserStats(db);
      setUserStats(stats);
    } catch (e) {
      console.warn('fetchUserStats failed', e);
    }
  };

  useEffect(() => {
    if (db) {
      refreshLevelStats();
      refreshUserStats();
    }
  }, [db, todayStats.date]);

  useEffect(() => {
    if (view !== 'quiz') setIsCramMode(false);
  }, [view]);

  useEffect(() => {
    if (!isFinished || isCramMode || quizMode === 'review_all') return;
    if (quizMode !== 'learn' && quizMode !== 'review') return;
    if (quizMode === 'learn' && learnPhase !== 'QUIZ') return;
    if (sessionStreakRecordedRef.current) return;
    sessionStreakRecordedRef.current = true;
    recordStudySessionComplete()
      .then((next) => setStreak(next))
      .catch((e) => console.warn('recordStudySessionComplete failed', e));
  }, [isFinished, isCramMode, quizMode, learnPhase]);

  // --- INITIALIZATION ---
  useEffect(() => { 
    init();
  }, []);

  const init = async () => {
    try {
      // 1. Open local SQLite database (copy/unpack + open)
      try {
        const dbInstance = await openDatabase();
        setDb(dbInstance);

        // Back-fill `dictionary.hsk_level` from VOCAB_DB on first launch so
        // Learn-phase queries can filter by HSK level. Cheap no-op once it's
        // already been done.
        try {
          await populateHskLevels(
            dbInstance,
            VOCAB_DB.map((v) => ({ char: v.word, hsk: v.hsk }))
          );
        } catch (hskError) {
          console.warn('Failed to populate dictionary.hsk_level', hskError);
        }
      } catch (dbError) {
        console.error('Failed to open SQLite database', dbError);
        Alert.alert('Database Error', 'Could not open local dictionary database.');
      }
      
      // 2. Load Local Data & Check Streak
      const [thmName, sett, capStr, stats] = await Promise.all([
        AsyncStorage.getItem(THEME_KEY),
        AsyncStorage.getItem(SETTINGS_KEY),
        AsyncStorage.getItem(REVIEW_CAP_KEY),
        AsyncStorage.getItem(DAILY_STATS_KEY),
      ]);
      
      if (thmName === 'bamboo') {
        await AsyncStorage.setItem(THEME_KEY, 'green');
        setThemeName('green');
      } else if (thmName && COLORS[thmName]) {
        setThemeName(thmName);
      }
      if (sett) setDailyGoal(JSON.parse(sett));
      if (capStr) {
        try {
          const c = JSON.parse(capStr);
          const n = typeof c === 'number' ? c : parseInt(String(c), 10);
          if (!isNaN(n) && n > 0) setReviewCap(n);
        } catch {
          const n = parseInt(capStr, 10);
          if (!isNaN(n) && n > 0) setReviewCap(n);
        }
      }
      setUnlockedLevels(await loadUnlockedLevels());
      
      const { currentStreak, lastStudyDate } = await loadStudyStreak();
      setStreak(resolveDisplayStreak(currentStreak, lastStudyDate));

      let storedStats;
      try {
        storedStats = JSON.parse(stats);
      } catch (error) {
        console.warn('Invalid daily counts', error);
      }
      setDailyStats(dailyStatsForToday(storedStats));

    } catch (e) { 
      console.error(e); 
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (searchQuery.trim() === '') {
      setDebouncedDictQuery('');
      return undefined;
    }
    const id = setTimeout(() => setDebouncedDictQuery(searchQuery), 300);
    return () => clearTimeout(id);
  }, [searchQuery]);

  useEffect(() => {
    if (!db || view !== 'dictionary') return;

    let cancelled = false;

    const runSearch = async () => {
      const q = debouncedDictQuery.trim();

      if (q.length === 0) {
        setVisibleCount(50);
        setDictionaryResults(
          VOCAB_DB.slice(0, 50).map((v) => ({
            id: v.id,
            char: v.word,
            pinyin: v.pinyin,
            def: cleanDefinition(v.def),
            hsk: v.hsk,
          }))
        );
        return;
      }

      try {
        let rows;
        if (searchMode === 'zh') {
          rows = await searchDictionaryZh(db, q, vocabFreqByWord, 300, vocabCharComponentBoost);
        } else {
          const ftsQuery = q.split(/\s+/).filter(Boolean).map((t) => `"${t}"`).join(' ');
          const matchString = `english : ${ftsQuery}`;

          const exact1 = q;
          const exact2 = `${q}/%`;
          const exact3 = `%/${q}/%`;
          const exact4 = `%/${q}`;

          rows = await db.getAllAsync(
            `SELECT ${DICT_ROW_SELECT_ALIASED},
              (CASE
                WHEN d.english = ? THEN 1
                WHEN d.english LIKE ? THEN 1
                WHEN d.english LIKE ? THEN 1
                WHEN d.english LIKE ? THEN 1
                ELSE 2
              END) AS exact_match
             FROM dictionary_fts
             ${DICT_FTS_JOIN}
             WHERE dictionary_fts MATCH ?
             ORDER BY exact_match ASC, LENGTH(d.simplified) ASC, LENGTH(d.english) ASC, bm25(dictionary_fts)
             LIMIT 300`,
            [exact1, exact2, exact3, exact4, matchString]
          );
          rows = await resolveDictionaryRowsEnglish(db, rows);
        }

        // 1. Map and assign HSK levels
        const mapped = rows.map((r) => ({
          id: dictionaryRowId(r),
          char: r.simplified,
          pinyin: r.pinyin,
          def: cleanDefinition(r.english),
          hsk: wordToHskMap.get(r.simplified) || null,
          priority: r.exact_match || r.priority || 2,
        }));

        if (searchMode === 'en') {
          mapped.sort((a, b) => {
            const getScore = (item) => {
              let score = 0;
              const def = (item.def || '').toLowerCase();
              const qClean = q.trim().toLowerCase();

              const meanings = def.split('•').map((m) => m.trim());

              let baseScore = 0;

              if (meanings.includes(qClean)) baseScore = 100;
              else if (meanings.some((m) => m.match(new RegExp(`\\b${qClean}\\b`)))) baseScore = 80;
              else if (def.includes(qClean)) baseScore = 30;

              const hskLvl = item.hsk ? item.hsk : 999;
              const rootBoost = meanings.length;

              if (hskLvl !== 999 && baseScore >= 30) {
                score = baseScore + 500 + (10 - hskLvl) + rootBoost;
              } else {
                score = baseScore + rootBoost;
              }
              return score;
            };

            const scoreA = getScore(a);
            const scoreB = getScore(b);

            if (scoreA !== scoreB) return scoreB - scoreA;

            const hskA = a.hsk ? a.hsk : 999;
            const hskB = b.hsk ? b.hsk : 999;
            if (hskA !== hskB) return hskA - hskB;

            return a.char.length - b.char.length;
          });
        }

        if (cancelled) return;

        setVisibleCount(50);
        setDictionaryResults(mapped);
      } catch (searchError) {
        console.error('FTS search failed', searchError);
        if (!cancelled) {
          setVisibleCount(50);
          setDictionaryResults([]);
        }
      }
    };

    runSearch();

    return () => {
      cancelled = true;
    };
  }, [db, view, debouncedDictQuery, searchMode, wordToHskMap, vocabFreqByWord, vocabCharComponentBoost]);

  useEffect(() => {
    if (view !== 'dictionary') setSelectedWord(null);
  }, [view]);

  useEffect(() => {
    if (!db || !selectedWord?.char) {
      setWordDetailRelated([]);
      return;
    }

    let cancelled = false;

    const mapRowsToRelatedItems = (list) =>
      list.map((r) => ({
        id: dictionaryRowId(r),
        char: r.simplified,
        pinyin: r.pinyin,
        def: cleanDefinition(r.english),
        hsk: wordToHskMap.get(r.simplified) || 999,
      }));

    const sortRelatedItems = (items) => {
      items.sort((a, b) => {
        const hskA = a.hsk ? a.hsk : 999;
        const hskB = b.hsk ? b.hsk : 999;

        if (hskA !== hskB) return hskA - hskB;

        return a.char.length - b.char.length;
      });
      return items;
    };

    const dedupeRelatedByChar = (items) => {
      const seen = new Set();
      return items.filter((it) => {
        if (seen.has(it.char)) return false;
        seen.add(it.char);
        return true;
      });
    };

    const loadRelated = async () => {
      try {
        const word = selectedWord.char;

        if (word.length === 1) {
          const pattern = `%${word}%`;
          const rows = await db.getAllAsync(
            `SELECT ${DICT_ROW_SELECT} FROM dictionary WHERE simplified LIKE ? AND simplified != ? LIMIT 15`,
            [pattern, word]
          );
          let mappedRelated = mapRowsToRelatedItems(rows);
          sortRelatedItems(mappedRelated);
          if (!cancelled) setWordDetailRelated(mappedRelated);
          return;
        }

        const orderedUniqueChars = [];
        const seenChar = new Set();
        for (const ch of word) {
          if (!seenChar.has(ch)) {
            seenChar.add(ch);
            orderedUniqueChars.push(ch);
          }
        }

        let mappedConstituents = [];
        if (orderedUniqueChars.length > 0) {
          const placeholders = orderedUniqueChars.map(() => '?').join(', ');
          const results = await db.getAllAsync(
            `SELECT ${DICT_ROW_SELECT} FROM dictionary WHERE simplified IN (${placeholders})`,
            orderedUniqueChars
          );
          const readings = wordReadings(word, selectedWord.pinyin);
          mappedConstituents = results.map((r) => ({
            id: dictionaryRowId(r),
            char: r.simplified,
            pinyin: readings.get(r.simplified) || r.pinyin,
            def: cleanDefinition(r.english),
            hsk: wordToHskMap.get(r.simplified) || 999,
          }));
          mappedConstituents.sort((a, b) => word.indexOf(a.char) - word.indexOf(b.char));
        }

        const containPattern = `%${word}%`;
        const largerRows = await db.getAllAsync(
          `SELECT ${DICT_ROW_SELECT} FROM dictionary WHERE simplified LIKE ? AND simplified != ? AND LENGTH(simplified) > ? LIMIT 15`,
          [containPattern, word, word.length]
        );
        let largerMapped = mapRowsToRelatedItems(largerRows);
        sortRelatedItems(largerMapped);

        const mappedRelated = dedupeRelatedByChar([...mappedConstituents, ...largerMapped]);
        if (!cancelled) setWordDetailRelated(mappedRelated);
      } catch (e) {
        console.error('Related words query failed', e);
        if (!cancelled) setWordDetailRelated([]);
      }
    };

    loadRelated();

    return () => {
      cancelled = true;
    };
  }, [db, selectedWord, wordToHskMap]);

  // --- ACTIONS ---
  const handleBackup = async (action) => {
    if (backupInFlight.current) return;
    if (!db) {
      Alert.alert('Database unavailable', 'Please reopen Hanzi and try again.');
      return;
    }
    backupInFlight.current = true;
    setBackupBusy(true);
    try {
      if (action === 'export') {
        await exportProgress(db, {
          dailyStats, unlockedLevels,
          settings: { theme: themeName, dailyLearnGoal: dailyGoal, dailyReviewCap: reviewCap },
        });
        return;
      }

      const backup = await pickBackup();
      if (!backup) return;
      const confirmed = await new Promise((resolve) => {
        Alert.alert('Import Progress', 'This will replace your current study progress and settings. Continue?', [
          { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Import', style: 'destructive', onPress: () => resolve(true) },
        ], { cancelable: false });
      });
      if (!confirmed) return;

      const restored = await restoreProgress(db, backup, vocabById);
      setLevelStats(restored.levelStats);
      setUserStats(restored.userStats);
      setStreak(resolveDisplayStreak(restored.streak.currentStreak, restored.streak.lastStudyDate));
      setDailyStats(restored.dailyStats);
      setUnlockedLevels(restored.unlockedLevels);
      setThemeName(restored.settings.theme);
      setDailyGoal(restored.settings.dailyLearnGoal);
      setReviewCap(restored.settings.dailyReviewCap);
      Alert.alert('Import complete', 'Your study progress and settings have been restored.');
    } catch (error) {
      const importing = action === 'import';
      const fallback = importing
        ? 'Could not read or restore this backup. Check the file and available storage.'
        : 'Could not create or share the backup. Check available storage and try again.';
      Alert.alert(importing ? 'Import failed' : 'Export failed', error instanceof BackupError ? error.message : fallback);
    } finally {
      backupInFlight.current = false;
      setBackupBusy(false);
    }
  };

  const changeTheme = async (newTheme) => {
    setThemeName(newTheme);
    await AsyncStorage.setItem(THEME_KEY, newTheme);
  };

  const updateDailyGoal = async (amount) => {
    setDailyGoal(amount);
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(amount));
  };

  const updateReviewCap = async (amount) => {
    setReviewCap(amount);
    await AsyncStorage.setItem(REVIEW_CAP_KEY, JSON.stringify(amount));
  };

  const unlockLevelEarly = (level) => {
    const title = formatHskLevelTitle(level);
    Alert.alert(
        `Unlock ${title}?`,
        `You haven't finished the previous level yet. Do you want to unlock ${title} and study both at the same time?`,
        [
            { text: "Cancel", style: "cancel" },
            { text: "Yes, Unlock", onPress: () => {
                const newUnlocked = [...unlockedLevels, level];
                setUnlockedLevels(newUnlocked);
                AsyncStorage.setItem(UNLOCKED_LEVELS_KEY, JSON.stringify(newUnlocked));
            }}
        ]
    );
  };

  const resetLevelProgress = (level) => {
    const title = formatHskLevelTitle(level);
    Alert.alert(
      `Reset ${title}?`,
      "This will delete all progress for this level." + (level > 1 ? " It may re-lock if the previous level isn't complete." : ""),
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Reset", 
          style: "destructive", 
          onPress: async () => {
            const dataHsk = vocabHskForDisplayLevel(level);
            const vocabIdsForBand = VOCAB_DB.filter((w) => w.hsk === dataHsk).map((w) => w.id);

            if (!db) {
              Alert.alert('Reset failed', 'Database is not ready. Try again in a moment.');
              return;
            }
            try {
              await resetUserProgressForHskBand(db, dataHsk, vocabIdsForBand);
            } catch (e) {
              console.warn('user_progress delete failed', e);
              Alert.alert('Reset failed', 'Could not reset this level. Please try again.');
              return;
            }

            let newUnlocked = [...unlockedLevels];
            if (level > 1) {
              const prevDisplay = level - 1;
              const dataHskPrev = vocabHskForDisplayLevel(prevDisplay);
              const totalPrev = VOCAB_DB.filter((w) => w.hsk === dataHskPrev).length;
              let learnedPrev = 0;
              try {
                const row = await db.getFirstAsync(
                  'SELECT COUNT(*) AS c FROM user_progress WHERE hsk_level = ?',
                  [dataHskPrev]
                );
                learnedPrev = row?.c ?? 0;
              } catch (e) {
                console.warn('count prev level failed', e);
              }
              const isPrevComplete = totalPrev > 0 && learnedPrev >= totalPrev;

              if (!isPrevComplete) {
                newUnlocked = newUnlocked.filter((l) => l !== level);
              }
            }

            setUnlockedLevels(newUnlocked);
            AsyncStorage.setItem(UNLOCKED_LEVELS_KEY, JSON.stringify(newUnlocked));
            await refreshLevelStats();
            await refreshUserStats();

            Alert.alert(
              'Success',
              level > 1 && !newUnlocked.includes(level)
                ? `${formatHskLevelTitle(level)} progress has been reset. This level is locked again until you complete ${formatHskLevelTitle(level - 1)}.`
                : `${formatHskLevelTitle(level)} progress has been reset.`
            );
          }
        }
      ]
    );
  };

  const resetDailyStats = () => {
    Alert.alert(
      "Reset Daily Progress?",
      "This will reset today's Learn and Review counts for all levels.",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Reset", 
          style: "destructive", 
          onPress: () => {
            const newStats = dailyStatsForToday();
            setDailyStats(newStats);
            AsyncStorage.setItem(DAILY_STATS_KEY, JSON.stringify(newStats));
            Alert.alert("Reset Complete");
          }
        }
      ]
    );
  };

  // --- QUIZ ENGINE ---

  const resetQuizState = (opts = {}) => {
    quizLaunchSeqRef.current++;
    compositionSeqRef.current++;
    cardPhaseRef.current = 'ready';
    const { keepQueue = false, keepCramMode = false } = opts;
    if (!keepQueue) setQuizQueue([]);
    if (!keepCramMode) setIsCramMode(false);
    setFailedQueue([]);
    setTotalQuestions(0);
    setCurrentIndex(0);
    setScore(0);
    setIsFinished(false);
    setIsAnswered(false);
    setSelectedOptionId(null);
    setShowResult(false);
    setIsCorrect(false);
    setResultComposition([]);
    savingSessionRef.current = false;
    sessionStreakRecordedRef.current = false;
    sessionFirstAttemptRef.current = new Map();
  };

  const exitQuiz = () => {
    resetQuizState();
    setView('menu');
  };

  const getSessionFirstTryStats = () => {
    const map = sessionFirstAttemptRef.current;
    let hits = 0;
    let total = 0;
    for (const passed of map.values()) {
      total += 1;
      if (passed) hits += 1;
    }
    const percent = total > 0 ? Math.round((hits / total) * 100) : 0;
    return { hits, total, percent };
  };

  const handleFactoryReset = () => {
    Alert.alert(
      'Are you sure?',
      'This will permanently delete all your progress, stats, and streaks.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Everything',
          style: 'destructive',
          onPress: async () => {
            if (!db) {
              Alert.alert('Error', 'Database is not ready. Try again in a moment.');
              return;
            }
            try {
              await factoryResetDatabase(db);
              const streakJson = JSON.stringify({ last_study_date: null, current_streak: 0 });
              await AsyncStorage.multiSet([
                [STUDY_STREAK_KEY, streakJson],
                [UNLOCKED_LEVELS_KEY, JSON.stringify([...DEFAULT_UNLOCKED_LEVELS])],
                [DAILY_STATS_KEY, JSON.stringify(dailyStatsForToday())],
              ]);
            } catch (e) {
              console.error(e);
              Alert.alert('Reset failed', e.message || String(e));
              return;
            }
            setUserStats({ wordsLearned: 0, accuracy: 0 });
            setStreak(0);
            setUnlockedLevels([...DEFAULT_UNLOCKED_LEVELS]);
            setDailyStats(dailyStatsForToday());
            setLevelStats({ learnedByLevel: {}, dueByLevel: {} });
            resetQuizState();
            setView('menu');
            Alert.alert('Reset complete', 'All local progress has been cleared.');
          },
        },
      ]
    );
  };

  // Pulls new words from VOCAB_DB (minus SQLite user_progress), then intro slides → quiz.
  const initLearnSession = async (level, ignoreLimit = false) => {
    if (!unlockedLevels.includes(level) && level > 1) {
      Alert.alert(
        'Level locked',
        'Complete the previous HSK band on the home screen, or tap this card and choose “Unlock”.',
      );
      return;
    }

    if (!db) {
      Alert.alert('Loading', 'Dictionary is still loading. Please try again in a moment.');
      return;
    }

    setSelectedLevel(level);
    setQuizMode('learn');
    setLearnBatch([]);
    setSlideIndex(0);
    setLearnPhase('LOADING');
    resetQuizState();
    const launch = quizLaunchSeqRef.current;
    setView('quiz');

    try {
      const todayCount = dailyStatsForToday(dailyStats).levelCounts[level] || 0;
      const remainingDaily = Math.max(0, dailyGoal - todayCount);
      const limit = ignoreLimit ? 20 : remainingDaily;

      if (limit <= 0 && !ignoreLimit) {
        setView('menu');
        Alert.alert(
          "Daily Goal Reached",
          `You have learned ${todayCount} new words for ${formatHskLevelTitle(level)} today!`,
          [
            { text: "Review Instead", onPress: () => startQuiz(level, 'review') },
            { text: "Learn Anyway", onPress: () => initLearnSession(level, true) },
            { text: "OK", style: "cancel" }
          ]
        );
        return;
      }

      const newWords = await fetchNewLearnWords(db, vocabHskForDisplayLevel(level), limit, VOCAB_DB);
      if (launch !== quizLaunchSeqRef.current) return;

      if (!newWords || newWords.length === 0) {
        setLearnPhase('DONE');
        return;
      }

      const mapped = newWords.map((w) => ({
        id: w.id,
        char: w.word,
        pinyin: w.pinyin,
        def: cleanDefinition(w.def),
        hsk: w.hsk,
      }));

      const fullQueue = shuffleArray(mapped);
      const sessionQueue = fullQueue.slice(0, SESSION_WORD_CAP);
      setLearnBatch(sessionQueue);
      setLearnPhase('SLIDES');
    } catch (e) {
      if (launch !== quizLaunchSeqRef.current) return;
      console.error('Failed to init learn session', e);
      Alert.alert('Error', 'Could not load new words. Please try again.');
      setView('menu');
      setLearnPhase('DONE');
    }
  };

  // Called when the user taps "Start Quiz" on the last intro slide.
  // learnBatch keeps slide order; quizQueue is a fresh Fisher–Yates shuffle of that batch.
  const startLearnQuiz = () => {
    if (learnBatch.length === 0) return;
    resetQuizState({ keepQueue: true });
    const fullQueue = shuffleArray(learnBatch);
    const sessionQueue = fullQueue.slice(0, SESSION_WORD_CAP);
    setQuizQueue(sessionQueue);
    setTotalQuestions(sessionQueue.length);
    setLearnPhase('QUIZ');
  };

  const startQuiz = async (level, mode, ignoreLimit = false) => {
    if (!unlockedLevels.includes(level) && level > 1) {
      Alert.alert(
        'Level locked',
        'Complete the previous HSK band on the home screen, or tap this card and choose “Unlock”.',
      );
      return;
    }

    if (mode === 'learn') {
      initLearnSession(level, ignoreLimit);
      return;
    }

    if (!db) {
      Alert.alert('Loading', 'Dictionary is still loading. Please try again in a moment.');
      return;
    }

    const launch = ++quizLaunchSeqRef.current;

    let fullQueue = [];

    if (mode === 'cram') {
      try {
        const hsk = vocabHskForDisplayLevel(level);
        const cram = await fetchCramWords(db, 50, hsk, vocabById);
        if (launch !== quizLaunchSeqRef.current) return;
        fullQueue = cram.map((w) => ({ ...w, def: cleanDefinition(w.def) }));
      } catch (e) {
        if (launch !== quizLaunchSeqRef.current) return;
        console.error('fetchCramWords', e);
        Alert.alert('Error', 'Could not load practice words.');
        return;
      }
    } else if (mode === 'review_all') {
      const hsk = vocabHskForDisplayLevel(level);
      fullQueue = VOCAB_DB.filter((c) => c.hsk === hsk)
        .map((w) => ({ ...w, char: w.word, def: cleanDefinition(w.def) }))
        .sort(() => Math.random() - 0.5);
    } else if (mode === 'review') {
      try {
        const hsk = vocabHskForDisplayLevel(level);
        const remaining = remainingReviews(dailyStatsForToday(dailyStats), reviewCap);
        if (!remaining) {
          Alert.alert('Daily review cap reached', 'You have finished today?s reviews across all levels.');
          return;
        }
        const due = await fetchDueReviews(db, Math.min(SESSION_WORD_CAP, remaining), hsk, getTodayString(), vocabById);
        if (launch !== quizLaunchSeqRef.current) return;
        fullQueue = shuffleArray(due.map((w) => ({ ...w, def: cleanDefinition(w.def) })));
      } catch (e) {
        if (launch !== quizLaunchSeqRef.current) return;
        console.error('fetchDueReviews', e);
        Alert.alert('Error', 'Could not load reviews.');
        return;
      }
    }

    if (fullQueue.length === 0) {
      const msg =
        mode === 'review'
          ? 'No reviews due right now!'
          : mode === 'cram'
            ? 'No words to practice yet. Learn some words first!'
            : 'Nothing to study right now.';
      Alert.alert('No Cards', msg);
      return;
    }

    resetQuizState({ keepQueue: true, keepCramMode: mode === 'cram' });
    setSelectedLevel(level);
    setQuizMode(mode);
    setIsCramMode(mode === 'cram');
    const sessionQueue = fullQueue;
    setQuizQueue(sessionQueue);
    setFailedQueue([]);
    setTotalQuestions(sessionQueue.length);
    setCurrentIndex(0);
    setScore(0);
    setIsFinished(false);
    setIsAnswered(false);
    setSelectedOptionId(null);
    setShowResult(false);
    setIsCorrect(false);
    setResultComposition([]);
    setLearnPhase('DONE');
    setView('quiz');
  };

  useEffect(() => {
    if (view !== 'quiz' || quizQueue.length === 0 || isFinished) return;

    optionsGenRunId.current += 1;
    const runId = optionsGenRunId.current;

    if (currentIndex < quizQueue.length) {
      cardPhaseRef.current = 'ready';
      generateOptions(quizQueue[currentIndex], runId);
    } else {
      handleEndOfQueue();
    }
  }, [currentIndex, quizQueue, view, isFinished, selectedLevel]);

  const handleEndOfQueue = async () => {
    if (failedQueue.length > 0) {
      Alert.alert(
        "Round Complete", 
        `You missed ${failedQueue.length} words. Let's retry them until they are perfect!`,
        [{ text: "Start Retry", onPress: () => {
            setQuizQueue(failedQueue);
            setFailedQueue([]);
            setCurrentIndex(0);
            setShowResult(false);
            setIsAnswered(false);
            setSelectedOptionId(null);
            setResultComposition([]);
        }}]
      );
    } else {
      if (quizMode === 'cram' || quizMode === 'review_all') {
        setIsFinished(true);
        return;
      }
      if (savingSessionRef.current) return;
      savingSessionRef.current = true;
      const attempts = sessionFirstAttemptRef.current;
      try {
        await applySessionFirstTryAccuracy(db, attempts, quizMode, vocabHskForDisplayLevel(selectedLevel));
      } catch (error) {
        savingSessionRef.current = false;
        console.warn('Session save failed', error);
        Alert.alert('Could not save session', 'Your progress was not changed.', [
          { text: 'Discard', onPress: exitQuiz },
          { text: 'Retry', onPress: handleEndOfQueue },
        ], { cancelable: false });
        return;
      }

      const next = countCompletedSession(dailyStats, quizMode, selectedLevel, attempts.size);
      setDailyStats(next);
      try {
        await AsyncStorage.setItem(DAILY_STATS_KEY, JSON.stringify(next));
      } catch (error) {
        console.warn('Daily counts save failed', error);
        Alert.alert('Progress saved', 'Daily counts may reset when you reopen the app.');
      }
      await Promise.all([refreshUserStats(), refreshLevelStats()]);
      setIsFinished(true);
    }
  };

  const generateOptions = (correct, runId) => {
    const dataHsk = vocabHskForDisplayLevel(selectedLevel);
    const levelPool = VOCAB_DB.filter((c) => c.hsk === dataHsk);
    const validPool = levelPool.length >= 12 ? levelPool : VOCAB_DB;

    const modes = ['GUESS_ENGLISH', 'GUESS_CHAR', 'GUESS_PINYIN'];
    const questionMode = modes[Math.floor(Math.random() * modes.length)];
    setCardQuestionMode(questionMode);

    const mappedPool = validPool.map((w) => ({ ...w, char: w.word ?? w.char }));
    const options = generateQuizOptions(correct, mappedPool, questionMode);

    if (runId !== optionsGenRunId.current) return;
    setCurrentOptions(options);
  };

  const handleAnswer = (optionId) => {
    if (isAnswered || cardPhaseRef.current !== 'ready') return;
    cardPhaseRef.current = 'answered';

    const correctChar = quizQueue[currentIndex];
    const wordKey = String(correctChar.id);
    const gotIt = String(optionId) === String(correctChar.id);
    const isFirstAttempt = !sessionFirstAttemptRef.current.has(wordKey);

    setSelectedOptionId(optionId);
    setIsAnswered(true);
    setIsCorrect(gotIt);
    setShowResult(true);
    setResultComposition([]);
    const surface = correctChar.word || correctChar.char;
    const request = ++compositionSeqRef.current;
    fetchQuizWordComposition(surface, correctChar.pinyin)
      .then((rows) => {
        if (request === compositionSeqRef.current) setResultComposition(rows);
      })
      .catch(() => {
        if (request === compositionSeqRef.current) setResultComposition([]);
      });

    if (isFirstAttempt) {
      sessionFirstAttemptRef.current.set(wordKey, gotIt);
      if (gotIt) {
        setScore((s) => s + 1);
      }
    }

    if (!gotIt) {
      setFailedQueue((prev) => {
        if (prev.some((w) => String(w.id) === wordKey)) return prev;
        return [...prev, correctChar];
      });
    }
  };

  const handleQuizContinue = () => {
    if (!isAnswered || cardPhaseRef.current !== 'answered') return;
    cardPhaseRef.current = 'advancing';
    compositionSeqRef.current++;
    setShowResult(false);
    setResultComposition([]);
    setSelectedOptionId(null);
    setIsAnswered(false);
    setCurrentIndex((i) => i + 1);
  };

  // --- RENDERERS ---
  const settingsModal = (
    <Modal visible={showSettings} animationType="slide" transparent>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { flex: 1, maxHeight: '92%', marginTop: 48, backgroundColor: theme.bg }]}>
          <SettingsScreen
            backupBusy={backupBusy}
            onExport={() => handleBackup('export')}
            onImport={() => handleBackup('import')}
            onClose={() => setShowSettings(false)}
            theme={theme}
            themeName={themeName}
            dailyGoal={dailyGoal}
            updateDailyGoal={updateDailyGoal}
            reviewCap={reviewCap}
            updateReviewCap={updateReviewCap}
            changeTheme={changeTheme}
            resetLevelProgress={resetLevelProgress}
            resetDailyStats={resetDailyStats}
            onOpenAbout={() => setShowAboutModal(true)}
            onFactoryReset={handleFactoryReset}
          />
        </View>
      </View>
    </Modal>
  );

  let screen;
  if (isLoading) {
    screen = (
      <View style={{flex:1, justifyContent:'center', alignItems:'center', backgroundColor: theme.background}}>
         <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  } else if (view === 'dictionary') {
    screen = (
      <DictionaryScreen
        theme={theme}
        dictionaryResults={dictionaryResults}
        visibleCount={visibleCount}
        searchMode={searchMode}
        searchQuery={searchQuery}
        selectedWord={selectedWord}
        wordDetailRelated={wordDetailRelated}
        speak={speak}
        setSelectedWord={setSelectedWord}
        setSearchQuery={setSearchQuery}
        setSearchMode={setSearchMode}
        onBack={() => { setSelectedWord(null); setView('menu'); }}
        onLoadMore={() => setVisibleCount((prev) => prev + 50)}
      />
    );
  } else if (view === 'quiz') {
    screen = (
      <QuizScreen
        theme={theme}
        selectedLevel={selectedLevel}
        quizMode={quizMode}
        isCramMode={isCramMode}
        quizQueue={quizQueue}
        currentIndex={currentIndex}
        failedQueue={failedQueue}
        cardQuestionMode={cardQuestionMode}
        currentOptions={currentOptions}
        selectedOptionId={selectedOptionId}
        isAnswered={isAnswered}
        showResult={showResult}
        isCorrect={isCorrect}
        resultComposition={resultComposition}
        isFinished={isFinished}
        totalQuestions={totalQuestions}
        todayStats={todayStats}
        dailyGoal={dailyGoal}
        streak={streak}
        getSessionFirstTryStats={getSessionFirstTryStats}
        exitQuiz={exitQuiz}
        speak={speak}
        handleAnswer={handleAnswer}
        handleQuizContinue={handleQuizContinue}
        learn={{ learnPhase, learnBatch, slideIndex, setSlideIndex, startLearnQuiz }}
      />
    );
  } else {
    screen = (
      <DashboardScreen
        theme={theme}
        todayStats={todayStats}
        streak={streak}
        userStats={userStats}
        levelStats={levelStats}
        unlockedLevels={unlockedLevels}
        dailyGoal={dailyGoal}
        reviewCap={reviewCap}
        unlockLevelEarly={unlockLevelEarly}
        startQuiz={startQuiz}
        showAboutModal={showAboutModal}
        settingsModal={settingsModal}
        onCloseAbout={() => setShowAboutModal(false)}
        onOpenDictionary={() => setView('dictionary')}
        onOpenSettings={() => setShowSettings(true)}
      />
    );
  }

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics} style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={theme.barStyle} />
      {screen}
    </SafeAreaProvider>
  );
}
