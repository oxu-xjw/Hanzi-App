import { GraduationCap, Volume2 } from 'lucide-react-native';
import { ActivityIndicator, Pressable, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { formatHskLevelTitle } from '../constants/config';
import ThemeBackdrop from '../components/ThemeBackdrop';
import { pressFeedback, styles } from '../styles/appStyles';
import { formatPinyinForDisplay } from '../utils/quizHelpers';

export default function LearnScreen({
  theme, selectedLevel, learnPhase, learnBatch, slideIndex,
  setSlideIndex, startLearnQuiz, exitQuiz, speak,
}) {
  if (learnPhase === 'LOADING') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30, backgroundColor: theme.background }}>
        <ThemeBackdrop theme={theme} />
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{ marginTop: 16, color: theme.subtext }}>Preparing new words…</Text>
      </View>
    );
  }

  if (learnPhase === 'DONE' && learnBatch.length === 0) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30, backgroundColor: theme.background }}>
        <ThemeBackdrop theme={theme} />
        <GraduationCap size={72} color={theme.gold} />
        <Text style={{ fontSize: 22, fontWeight: 'bold', color: theme.text, marginTop: 20, textAlign: 'center' }}>
          No new words for {formatHskLevelTitle(selectedLevel)}
        </Text>
        <Text style={{ fontSize: 15, color: theme.subtext, marginTop: 10, textAlign: 'center' }}>
          {"You've already started every word at this level. Try a Review session instead!"}
        </Text>
        <Pressable
          onPress={exitQuiz}
          style={pressFeedback([styles.btnPrimary, { backgroundColor: theme.primary, marginTop: 32, width: '100%' }])}
        >
          <Text style={[styles.btnText, { color: theme.onPrimary }]}>Back to Menu</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, padding: 20, gap: 16, backgroundColor: theme.background }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.flashcard, { backgroundColor: theme.card, borderColor: theme.border }]}
        showsVerticalScrollIndicator
      >
        <ThemeBackdrop theme={theme} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Play pronunciation of ${learnBatch[slideIndex].char}`}
          onPress={() => speak(learnBatch[slideIndex].char, learnBatch[slideIndex].pinyin)}
          style={pressFeedback({ alignItems: 'center', gap: 14 })}
        >
          <Text style={[styles.hanzi, { color: theme.text }]} adjustsFontSizeToFit numberOfLines={2}>
            {learnBatch[slideIndex].char}
          </Text>
          <Text style={[styles.pinyin, { color: theme.primary }]} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.72}>
            {formatPinyinForDisplay(learnBatch[slideIndex].pinyin)}
          </Text>
          <View style={[styles.audio, { backgroundColor: theme.wash }]}>
            <Volume2 size={21} color={theme.primary} />
          </View>
        </Pressable>
        <View style={{ width: 36, height: 1, backgroundColor: theme.border, marginVertical: 24, alignSelf: 'center' }} />
        <Text style={[styles.definition, { color: theme.text }]}>{learnBatch[slideIndex].def}</Text>
      </ScrollView>

      <View style={{ gap: 10 }}>
        {slideIndex > 0 && (
          <TouchableOpacity
            activeOpacity={0.88}
            style={[styles.btnPrimary, { backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border }]}
            onPress={() => setSlideIndex(slideIndex - 1)}
          >
            <Text style={[styles.btnText, { color: theme.text }]}>Previous</Text>
          </TouchableOpacity>
        )}
        {slideIndex < learnBatch.length - 1 ? (
          <TouchableOpacity
            activeOpacity={0.88}
            style={[styles.btnPrimary, { backgroundColor: theme.primary }]}
            onPress={() => setSlideIndex(slideIndex + 1)}
          >
            <Text style={[styles.btnText, { color: theme.onPrimary }]}>Next Word</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            activeOpacity={0.88}
            style={[styles.btnPrimary, { backgroundColor: theme.success }]}
            onPress={startLearnQuiz}
          >
            <Text style={[styles.btnText, { color: theme.onPrimary }]}>Start Quiz</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}
