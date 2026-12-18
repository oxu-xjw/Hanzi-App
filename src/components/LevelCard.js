import { BookOpen, GraduationCap, Lock, RefreshCw, Star } from 'lucide-react-native';
import { Alert, Pressable, Text, View } from 'react-native';
import { VOCAB_DB } from '../../data';
import { formatHskLevelTitle, vocabHskForDisplayLevel } from '../constants/config';
import { pressFeedback, styles } from '../styles/appStyles';
import { remainingReviews } from '../utils/studyProgress';

export default function LevelCard({
  level, theme, levelStats, unlockedLevels, todayStats, dailyGoal, reviewCap,
  unlockLevelEarly, startQuiz,
}) {
  const dataHsk = vocabHskForDisplayLevel(level);
  const total = VOCAB_DB.filter((c) => c.hsk === dataHsk).length;
  const learned = levelStats.learnedByLevel[dataHsk] || 0;
  const lockedByProgression = !unlockedLevels.includes(level) && level > 1;
  const canAccessContent = !lockedByProgression;
  const progress = total > 0 ? (learned / total) * 100 : 0;
  const dueCount = levelStats.dueByLevel[dataHsk] || 0;
  const reviewCount = Math.min(dueCount, remainingReviews(todayStats, reviewCap));
  const learnedToday = todayStats.levelCounts[level] || 0;
  const remainingQuota = Math.max(0, dailyGoal - learnedToday);
  const totalUnlearned = total - learned;
  const learnCount = Math.min(totalUnlearned, remainingQuota);

  // MASTER REVIEW CONDITION: Only show if 100% learned
  const showMasterReview = learned >= total && total > 0;

  const sealColor = canAccessContent ? theme.primary : theme.subtext;
  const learnInk = learnCount > 0 ? theme.onPrimary : theme.subtext;
  const reviewInk = reviewCount > 0 ? theme.reviewBtn : theme.subtext;

  return (
    <View style={[styles.card, { backgroundColor: canAccessContent ? theme.card : theme.bg, borderColor: theme.border }]}>
      <Pressable style={pressFeedback()} onPress={!canAccessContent ? () => unlockLevelEarly(level) : undefined}>
        <View style={styles.cardHeader}>
          <View style={[styles.seal, { borderColor: sealColor }]}>
            <Text style={[styles.sealText, { color: sealColor }]}>{'一二三四五六七'[level - 1]}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: canAccessContent ? theme.text : theme.subtext }]}>
              {formatHskLevelTitle(level)}
            </Text>
            <Text style={[styles.cardSubtitle, { color: theme.subtext }]}>{learned} / {total} learned</Text>
          </View>
          {canAccessContent ? (
            <Text style={[styles.cardSubtitle, { color: theme.primary }]}>{learnedToday} / {dailyGoal} today</Text>
          ) : (
            <View style={styles.lockContainer}>
              <Lock size={15} color={theme.lock} />
              <Text style={{ fontSize: 13, color: theme.subtext }}>Tap to unlock</Text>
            </View>
          )}
        </View>
        <View style={[styles.progressTrack, { backgroundColor: theme.border }]}>
          <View style={[styles.progressBar, { width: `${progress}%`, backgroundColor: sealColor }]} />
        </View>
      </Pressable>

      {canAccessContent && (
        <View>
          <View style={styles.actionRow}>
            <Pressable
              style={pressFeedback([styles.actionBtn, { backgroundColor: learnCount > 0 ? theme.learnBtn : theme.bg }])}
              onPress={() => learnCount > 0 ? startQuiz(level, 'learn') : Alert.alert("Goal Met", "You hit your daily goal for this level!")}
            >
              <BookOpen size={16} color={learnInk} />
              <Text style={[styles.actionBtnText, { color: learnInk }]}>Learn · {learnCount}</Text>
            </Pressable>
            <Pressable
              style={pressFeedback([styles.actionBtn, { backgroundColor: reviewCount > 0 ? theme.successBg : theme.bg }])}
              onPress={() => dueCount > 0 ? startQuiz(level, 'review') : Alert.alert('No Reviews', 'No words due for review right now.')}
            >
              <RefreshCw size={16} color={reviewInk} />
              <Text style={[styles.actionBtnText, { color: reviewInk }]}>Review · {reviewCount}</Text>
            </Pressable>
          </View>
          <Pressable
            style={pressFeedback(styles.actionBtnOutline)}
            onPress={() => learned > 0
              ? startQuiz(level, 'cram')
              : Alert.alert('Nothing to practice', 'Learn some words first to unlock Practice mode.')}
          >
            <Star size={15} color={theme.subtext} />
            <Text style={[styles.actionBtnText, { color: learned > 0 ? theme.text : theme.subtext }]}>
              Practice · {Math.min(learned, 50)}
            </Text>
          </Pressable>
          {showMasterReview && (
            <Pressable style={pressFeedback([styles.btnPrimary, styles.row, { backgroundColor: theme.masterBtn }])}
              onPress={() => startQuiz(level, 'review_all')}>
              <GraduationCap size={17} color={theme.card} />
              <Text style={[styles.actionBtnText, { color: theme.card }]}>Master Review (All {total})</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}
