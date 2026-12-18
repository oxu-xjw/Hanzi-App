import { CheckCircle2, ChevronLeft, Trophy, Volume2, XCircle } from 'lucide-react-native';
import { Dimensions, Modal, Pressable, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatHskLevelTitle } from '../constants/config';
import ThemeBackdrop from '../components/ThemeBackdrop';
import { pressFeedback, styles } from '../styles/appStyles';
import { cleanDefinition, formatPinyinForDisplay, resolveQuizWordPinyin } from '../utils/quizHelpers';
import LearnScreen from './LearnScreen';

export default function QuizScreen({
  theme, selectedLevel, quizMode, isCramMode, quizQueue, currentIndex, failedQueue,
  cardQuestionMode, currentOptions, selectedOptionId, isAnswered, showResult,
  isCorrect, resultComposition, isFinished, totalQuestions, todayStats, dailyGoal,
  streak, getSessionFirstTryStats, exitQuiz, speak, handleAnswer, handleQuizContinue,
  learn,
}) {
  const { learnPhase, learnBatch, slideIndex } = learn;
  const inLearnIntro = quizMode === 'learn' && learnPhase !== 'QUIZ';
  const card = quizQueue[currentIndex];
  // While the user is in the Learn intro phases (LOADING / SLIDES / DONE)
  // there is no active quiz card yet — that's fine, render the intro UI
  // instead of waiting for a card.
  if (!card && !isFinished && !inLearnIntro) {
    return <View style={{flex:1, backgroundColor: theme.background}} />;
  }

  const headerProgress = (() => {
    if (quizMode === 'learn' && learnPhase === 'SLIDES' && learnBatch.length > 0) {
      return `${slideIndex + 1} / ${learnBatch.length}`;
    }
    if (quizMode === 'learn' && (learnPhase === 'LOADING' || learnPhase === 'DONE')) {
      return '';
    }
    return `${currentIndex + 1} / ${quizQueue.length}`;
  })();

  const learnPhaseLabel =
    quizMode === 'learn' && learnPhase === 'SLIDES'
      ? 'INTRO SLIDES'
      : isCramMode || quizMode === 'cram'
      ? 'PRACTICE'
      : quizMode === 'review_all'
      ? 'MASTER REVIEW'
      : quizMode === 'learn'
      ? 'LEARN NEW'
      : 'REVIEW';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.quizHeader, { borderBottomColor: theme.border, backgroundColor: theme.card }]}>
        <Pressable accessibilityLabel="Back to levels" onPress={exitQuiz} style={pressFeedback(styles.iconBtn)}>
          <ChevronLeft color={theme.text} />
        </Pressable>
        <View style={{alignItems:'center'}}>
           <Text style={{fontWeight:'bold', color: theme.text}}>{formatHskLevelTitle(selectedLevel)}</Text>
           <Text style={{fontSize: 11, letterSpacing: 1.1, marginTop: 3, color: theme.primary, fontWeight: '600'}}>
              {learnPhaseLabel}
           </Text>
        </View>
        <Text style={{ minWidth: 44, textAlign: 'right', color: theme.subtext, fontVariant: ['tabular-nums'] }}>
          {isFinished ? '' : headerProgress}
        </Text>
      </View>

      {quizMode === 'learn' && (
        learnPhase === 'LOADING' ||
        (learnPhase === 'DONE' && learnBatch.length === 0) ||
        (learnPhase === 'SLIDES' && learnBatch.length > 0)
      ) ? (
        <LearnScreen
          {...learn}
          theme={theme}
          selectedLevel={selectedLevel}
          exitQuiz={exitQuiz}
          speak={speak}
        />
      ) : isFinished ? (
        <View style={{flex:1, justifyContent:'center', alignItems:'center', padding: 30}}>
           <ThemeBackdrop theme={theme} />
           <Trophy size={48} strokeWidth={1.5} color={theme.gold} />
           <Text style={{fontSize: 28, fontWeight:'bold', color: theme.text, marginTop: 20}}>Session complete</Text>

           {(() => {
             const { total, percent } = getSessionFirstTryStats();
             if (total <= 0) return null;
             return (
               <Text style={{ fontSize: 20, fontWeight: '700', color: theme.text, marginTop: 16 }}>
                 Accuracy: {percent}%
               </Text>
             );
           })()}

           {quizMode === 'learn' && (todayStats.levelCounts[selectedLevel] || 0) >= dailyGoal && (
               <View style={{backgroundColor: theme.footer, padding: 12, borderRadius: 12, marginTop: 10, alignItems:'center'}}>
                  <Text style={{color: theme.footerText, fontWeight:'bold', fontSize: 16}}>Daily Goal Met!</Text>
                  <Text style={{color: theme.footerText, fontSize: 12}}>Streak: {streak} days</Text>
               </View>
           )}

           <Text style={{fontSize: 18, color: theme.subtext, marginTop: 20, marginBottom: 40, textAlign: 'center' }}>
              {isCramMode || quizMode === 'cram'
                ? 'Practice session finished. Your review schedule was not changed.'
                : quizMode === 'review_all'
                  ? 'Review session finished.'
                  : `You mastered ${totalQuestions} words.`}
           </Text>
           <Pressable onPress={exitQuiz} style={pressFeedback([styles.btnPrimary, { backgroundColor: theme.primary, width:'100%' }])}>
             <Text style={[styles.btnText, { color: theme.onPrimary }]}>Back to Menu</Text>
           </Pressable>
        </View>
      ) : (
        <View style={{ flex: 1, backgroundColor: theme.background }}>
          <ThemeBackdrop theme={theme} style={{ top: 36 }} />
          <ScrollView
            style={styles.quizScroll}
            contentContainerStyle={styles.quizScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={[styles.quizMetaRow, { alignItems: 'center', gap: 16 }]}>
              <View style={[styles.progressTrack, { flex: 1, marginTop: 0, backgroundColor: theme.border }]}>
                <View style={[styles.progressBar, {
                  width: `${((currentIndex + 1) / quizQueue.length) * 100}%`,
                  backgroundColor: theme.primary,
                }]} />
              </View>
              <Text style={{ fontSize: 13, color: theme.subtext }}>Mistakes: {failedQueue.length}</Text>
            </View>

            {cardQuestionMode === 'GUESS_ENGLISH' && (
              <>
                <Pressable
                  onPress={() => speak(card.char, resolveQuizWordPinyin(card))}
                  disabled={showResult}
                  style={pressFeedback(styles.quizPromptSection)}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                    <Text style={[styles.hanzi, { color: theme.text }]} adjustsFontSizeToFit numberOfLines={2}>{card.char}</Text>
                    <View style={[styles.audio, { backgroundColor: theme.wash }]} pointerEvents="none">
                      <Volume2 size={20} color={theme.primary} />
                    </View>
                  </View>
                </Pressable>
                <View style={styles.quizOptionsSection}>
                  {currentOptions.map((opt) => {
                    let bg = theme.optionBg;
                    let border = theme.border;
                    let textColor = theme.text;
                    if (isAnswered) {
                      if (opt.id === card.id) {
                        bg = theme.successBg;
                        textColor = theme.success;
                        border = theme.success;
                      } else if (opt.id === selectedOptionId) {
                        bg = theme.errorBg;
                        textColor = theme.error;
                        border = theme.error;
                      } else {
                        bg = theme.bg;
                        textColor = theme.subtext;
                      }
                    }
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        activeOpacity={0.88}
                        onPress={() => handleAnswer(opt.id)}
                        disabled={isAnswered}
                        style={[styles.quizOptionBtn, { backgroundColor: bg, borderColor: border }]}
                      >
                        <Text style={[styles.quizOptionText, { color: textColor }]} numberOfLines={3}>
                          {cleanDefinition(opt.def)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            {cardQuestionMode === 'GUESS_CHAR' && (
              <>
                <Pressable
                  onPress={() => speak(card.char, resolveQuizWordPinyin(card))}
                  disabled={showResult}
                  style={pressFeedback(styles.quizPromptSection)}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      alignItems: 'flex-end',
                      justifyContent: 'center',
                      gap: 8,
                      paddingHorizontal: 8,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 28,
                        textAlign: 'center',
                        color: theme.text,
                        fontWeight: '600',
                        flexShrink: 1,
                      }}
                      adjustsFontSizeToFit
                      numberOfLines={3}
                    >
                      {cleanDefinition(card.def)}
                    </Text>
                    <View style={[styles.audio, { backgroundColor: theme.wash }]} pointerEvents="none">
                      <Volume2 size={20} color={theme.primary} />
                    </View>
                  </View>
                </Pressable>
                <View style={[styles.quizOptionsSection, styles.quizCharOptionsGrid]}>
                  {currentOptions.map((opt) => {
                    let bg = theme.optionBg;
                    let border = theme.border;
                    let textColor = theme.text;
                    if (isAnswered) {
                      if (opt.id === card.id) {
                        bg = theme.successBg;
                        textColor = theme.success;
                        border = theme.success;
                      } else if (opt.id === selectedOptionId) {
                        bg = theme.errorBg;
                        textColor = theme.error;
                        border = theme.error;
                      } else {
                        bg = theme.bg;
                        textColor = theme.subtext;
                      }
                    }
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        activeOpacity={0.88}
                        onPress={() => handleAnswer(opt.id)}
                        disabled={isAnswered}
                        style={[
                          styles.quizOptionBtn,
                          styles.quizOptionBtnGrid,
                          { backgroundColor: bg, borderColor: border },
                        ]}
                      >
                        <Text
                          numberOfLines={3}
                          adjustsFontSizeToFit
                          style={{
                            fontSize: 40,
                            lineHeight: 54,
                            textAlign: 'center',
                            color: textColor,
                            fontWeight: '500',
                            paddingVertical: 6,
                            paddingHorizontal: 4,
                          }}
                        >
                          {opt.char}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            {cardQuestionMode === 'GUESS_PINYIN' && (
              <>
                <Pressable
                  onPress={() => speak(card.char, resolveQuizWordPinyin(card))}
                  disabled={showResult}
                  style={pressFeedback(styles.quizPromptSection)}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                    <Text style={[styles.hanzi, { color: theme.text }]} adjustsFontSizeToFit numberOfLines={2}>{card.char}</Text>
                    <View style={[styles.audio, { backgroundColor: theme.wash }]} pointerEvents="none">
                      <Volume2 size={20} color={theme.primary} />
                    </View>
                  </View>
                  <Text
                    style={{
                      fontSize: 16,
                      lineHeight: 24,
                      color: theme.subtext,
                      marginTop: 10,
                      textAlign: 'center',
                      paddingHorizontal: 16,
                    }}
                    numberOfLines={4}
                  >
                    {cleanDefinition(card.def)}
                  </Text>
                </Pressable>
                <View style={styles.quizOptionsSection}>
                  {currentOptions.map((opt) => {
                    let bg = theme.optionBg;
                    let border = theme.border;
                    let textColor = theme.text;
                    if (isAnswered) {
                      if (opt.id === card.id) {
                        bg = theme.successBg;
                        textColor = theme.success;
                        border = theme.success;
                      } else if (opt.id === selectedOptionId) {
                        bg = theme.errorBg;
                        textColor = theme.error;
                        border = theme.error;
                      } else {
                        bg = theme.bg;
                        textColor = theme.subtext;
                      }
                    }
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        activeOpacity={0.88}
                        onPress={() => handleAnswer(opt.id)}
                        disabled={isAnswered}
                        style={[
                          styles.quizOptionBtn,
                          styles.quizOptionBtnPinyin,
                          { backgroundColor: bg, borderColor: border },
                        ]}
                      >
                        <Text
                          style={[styles.quizOptionPinyinText, { color: textColor }]}
                          numberOfLines={3}
                          adjustsFontSizeToFit
                          minimumFontScale={0.72}
                        >
                          {formatPinyinForDisplay(opt.pinyin)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}
          </ScrollView>

          <Modal
            visible={showResult}
            transparent
            animationType="fade"
            onRequestClose={handleQuizContinue}
          >
            <View style={styles.quizResultOverlay}>
              <SafeAreaView style={{ flex: 1, justifyContent: 'flex-end' }} edges={['bottom']}>
              <View style={[styles.quizResultSheet, { backgroundColor: theme.card }]}>
                <View style={[styles.row, {
                  justifyContent: 'center', paddingVertical: 16,
                  backgroundColor: isCorrect ? theme.successBg : theme.errorBg,
                }]}>
                  {isCorrect ? <CheckCircle2 size={21} color={theme.success} /> : <XCircle size={21} color={theme.error} />}
                  <Text style={{ fontSize: 18, fontWeight: '600', color: isCorrect ? theme.success : theme.error }}>
                    {isCorrect ? 'Correct' : 'Incorrect'}
                  </Text>
                </View>
                <ScrollView
                  style={{ maxHeight: Dimensions.get('window').height * 0.55 }}
                  contentContainerStyle={{ padding: 20, paddingBottom: 8 }}
                  keyboardShouldPersistTaps="handled"
                >
                  <Pressable onPress={() => speak(card.char, resolveQuizWordPinyin(card))} style={pressFeedback({ alignItems: 'center', marginBottom: 8 })}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                      <Text style={[styles.quizResultBigChar, { color: theme.text, marginBottom: 0, flexShrink: 1 }]} adjustsFontSizeToFit numberOfLines={2}>{card.char}</Text>
                      <View style={[styles.audio, { backgroundColor: theme.wash }]} pointerEvents="none">
                        <Volume2 size={20} color={theme.primary} />
                      </View>
                    </View>
                    <Text
                      style={[styles.pinyin, { color: theme.primary, marginTop: 6 }]}
                      numberOfLines={3}
                      adjustsFontSizeToFit
                      minimumFontScale={0.72}
                    >
                      {formatPinyinForDisplay(resolveQuizWordPinyin(card))}
                    </Text>
                  </Pressable>
                  <Text style={[styles.definition, { color: theme.text, marginBottom: 24 }]}>
                    {cleanDefinition(card.def)}
                  </Text>
                  {resultComposition.length > 0 && (
                    <>
                      <Text style={[styles.eyebrow, { color: theme.subtext, marginBottom: 6 }]}>
                        Character breakdown
                      </Text>
                      {resultComposition.map((row, idx) => (
                        <Pressable
                          key={`${row.char}-${idx}`}
                          onPress={() => speak(row.char, row.pinyin)}
                          style={pressFeedback({
                            paddingVertical: 14,
                            borderTopWidth: 1,
                            borderTopColor: theme.border,
                          })}
                        >
                          <View
                            style={{
                              flexDirection: 'row',
                              flexWrap: 'wrap',
                              alignItems: 'flex-end',
                              marginBottom: 4,
                              justifyContent: 'flex-start',
                              gap: 8,
                            }}
                          >
                            <Text style={{ fontSize: 25, fontWeight: '500', color: theme.text }}>
                              {row.char}
                            </Text>
                            <Text style={{ fontSize: 17, color: theme.primary }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.72}>
                              {formatPinyinForDisplay(row.pinyin)}
                            </Text>
                            <Volume2 size={20} color={theme.subtext} style={{ opacity: 0.9 }} pointerEvents="none" />
                          </View>
                          <Text style={{ fontSize: 15, lineHeight: 22, color: theme.subtext }} numberOfLines={3}>
                            {row.def}
                          </Text>
                        </Pressable>
                      ))}
                    </>
                  )}
                </ScrollView>
                <View style={{ paddingHorizontal: 20, paddingBottom: 24, paddingTop: 8 }}>
                  {(() => {
                    const { total, percent } = getSessionFirstTryStats();
                    if (total <= 0) return null;
                    return (
                      <Text
                        style={{
                          fontSize: 14,
                          color: theme.subtext,
                          textAlign: 'center',
                          marginBottom: 10,
                        }}
                      >
                        Accuracy: {percent}%
                      </Text>
                    );
                  })()}
                  <Pressable
                    onPress={handleQuizContinue}
                    style={pressFeedback([styles.btnPrimary, { backgroundColor: theme.primary, width: '100%' }])}
                  >
                    <Text style={[styles.btnText, { color: theme.onPrimary }]}>Continue</Text>
                  </Pressable>
                </View>
              </View>
              </SafeAreaView>
            </View>
          </Modal>
        </View>
      )}
    </SafeAreaView>
  );
}
