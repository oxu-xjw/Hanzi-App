import { Flame, Search, Settings } from 'lucide-react-native';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ABOUT_CC_CEDICT, ABOUT_MIT_LICENSE, ABOUT_PRIVACY_BODY, HSK_DISPLAY_LEVELS } from '../constants/config';
import ThemeBackdrop from '../components/ThemeBackdrop';
import { pressFeedback, styles } from '../styles/appStyles';
import LevelCard from '../components/LevelCard';

export default function DashboardScreen({
  theme, todayStats, streak, userStats, levelStats, unlockedLevels,
  dailyGoal, reviewCap, unlockLevelEarly, startQuiz, settingsModal,
  showAboutModal, onCloseAbout, onOpenDictionary, onOpenSettings,
}) {
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <ThemeBackdrop theme={theme} />
      {settingsModal}

      <Modal
        visible={showAboutModal}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={onCloseAbout}
      >
        <SafeAreaView style={[styles.aboutModalSafe, { backgroundColor: theme.background }]}>
          <ThemeBackdrop theme={theme} />
          <View style={[styles.aboutModalHeader, { borderBottomColor: theme.border }]}>
            <Text style={[styles.aboutModalTitle, { color: theme.text }]}>About</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close about"
              onPress={onCloseAbout}
              hitSlop={12}
              style={pressFeedback(styles.aboutCloseHeaderBtn)}
            >
              <Text style={[styles.aboutCloseHeaderText, { color: theme.primary }]}>Close</Text>
            </Pressable>
          </View>
          <ScrollView
            style={styles.aboutModalScroll}
            contentContainerStyle={styles.aboutModalScrollContent}
            showsVerticalScrollIndicator
          >
            <Text style={[styles.aboutHeading, { color: theme.text }]}>Privacy Policy</Text>
            <Text style={[styles.aboutBody, { color: theme.text }]}>{ABOUT_PRIVACY_BODY}</Text>

            <Text style={[styles.aboutHeading, styles.aboutHeadingSpacing, { color: theme.text }]}>
              Credits & Open Source
            </Text>
            <Text style={[styles.aboutBody, { color: theme.text }]}>{ABOUT_CC_CEDICT}</Text>

            <Text style={[styles.aboutSubheading, { color: theme.text }]}>HSK vocabulary</Text>
            <Text style={[styles.aboutBody, styles.aboutMono, { color: theme.text }]} selectable>
              {ABOUT_MIT_LICENSE}
            </Text>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close about"
              onPress={onCloseAbout}
              style={pressFeedback([styles.aboutCloseFooterBtn, { backgroundColor: theme.primary }])}
            >
              <Text style={[styles.aboutCloseFooterText, { color: theme.onPrimary }]}>Close</Text>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.menuHeader}>
          <View style={styles.row}>
            <View style={[styles.seal, { borderColor: theme.primary, backgroundColor: theme.primary }]}>
              <Text style={[styles.sealText, { color: theme.onPrimary }]}>字</Text>
            </View>
            <Text style={[styles.menuTitle, { color: theme.text }]}>Hanzi</Text>
          </View>
          <View style={styles.row}>
            <Pressable accessibilityRole="button" accessibilityLabel="Dictionary" onPress={onOpenDictionary}
              style={pressFeedback([styles.iconBtn, { backgroundColor: theme.card }])}>
              <Search color={theme.text} size={21} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={onOpenSettings}
              style={pressFeedback([styles.iconBtn, { backgroundColor: theme.card }])}>
              <Settings color={theme.text} size={21} />
            </Pressable>
          </View>
        </View>

        <View style={[styles.statsDashboard, { borderColor: theme.border }]}>
          <View style={styles.statColumn}>
            <View style={styles.streakValue}>
              <Flame size={18} strokeWidth={1.7} color={theme.primary} />
              <Text style={[styles.statValue, { color: theme.text }]}>{streak}</Text>
            </View>
            <Text style={[styles.statLabel, { color: theme.subtext }]}>Day streak</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
          <View style={styles.statColumn}>
            <Text style={[styles.statValue, { color: theme.text }]}>{userStats.wordsLearned}</Text>
            <Text style={[styles.statLabel, { color: theme.subtext }]}>Words learned</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
          <View style={styles.statColumn}>
            <Text style={[styles.statValue, { color: theme.text }]}>{userStats.accuracy}%</Text>
            <Text style={[styles.statLabel, { color: theme.subtext }]}>Accuracy</Text>
          </View>
        </View>

        <View style={[styles.menuHeader, { marginTop: 18 }]}>
          <Text style={[styles.eyebrow, { color: theme.subtext }]}>Study levels</Text>
          <Text style={{ color: theme.primary, fontWeight: '600' }}>
            {Object.values(todayStats.levelCounts).reduce((a, b) => a + b, 0)} learned today
          </Text>
        </View>
        <View style={{ gap: 12 }}>
          {HSK_DISPLAY_LEVELS.map((l) => (
            <LevelCard
              key={l}
              level={l}
              theme={theme}
              levelStats={levelStats}
              unlockedLevels={unlockedLevels}
              todayStats={todayStats}
              dailyGoal={dailyGoal}
              reviewCap={reviewCap}
              unlockLevelEarly={unlockLevelEarly}
              startQuiz={startQuiz}
            />
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
