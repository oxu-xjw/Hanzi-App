import { Check, Download, Upload, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  APP_VERSION,
  HSK_DISPLAY_LEVELS,
  LEARN_PRESETS,
  REVIEW_PRESETS,
  SESSION_WORD_CAP,
  formatHskLevelTitle,
} from '../constants/config';
import ThemeBackdrop from '../components/ThemeBackdrop';
import { pressFeedback, styles } from '../styles/appStyles';
import { COLORS } from '../styles/theme';

export default function SettingsScreen({
  backupBusy,
  onExport,
  onImport,
  onClose,
  theme,
  themeName,
  dailyGoal,
  updateDailyGoal,
  reviewCap,
  updateReviewCap,
  changeTheme,
  resetLevelProgress,
  resetDailyStats,
  onOpenAbout,
  onFactoryReset,
}) {
  const [goalTab, setGoalTab] = useState('10');
  const [customValue, setCustomValue] = useState('');
  const [reviewTab, setReviewTab] = useState('20');
  const [reviewCustom, setReviewCustom] = useState('');

  useEffect(() => {
    const n = Number(dailyGoal);
    if (LEARN_PRESETS.includes(n)) {
      setGoalTab(String(n));
      setCustomValue('');
    } else {
      setGoalTab('Custom');
      setCustomValue(String(n));
    }
  }, [dailyGoal]);

  useEffect(() => {
    const n = Number(reviewCap);
    if (REVIEW_PRESETS.includes(n)) {
      setReviewTab(String(n));
      setReviewCustom('');
    } else {
      setReviewTab('Custom');
      setReviewCustom(String(n));
    }
  }, [reviewCap]);

  const handleSetGoalTab = async (tab) => {
    if (tab !== 'Custom') {
      setGoalTab(tab);
      setCustomValue('');
      await updateDailyGoal(Number(tab));
      return;
    }
    setGoalTab('Custom');
    const n = Number(dailyGoal);
    setCustomValue(LEARN_PRESETS.includes(n) ? '' : String(n));
  };

  const handleSaveCustomGoal = async () => {
    const parsed = parseInt(customValue.trim(), 10);
    if (!isNaN(parsed) && parsed > 0) await updateDailyGoal(parsed);
  };

  const handleSetReviewTab = async (tab) => {
    if (tab !== 'Custom') {
      setReviewTab(tab);
      setReviewCustom('');
      await updateReviewCap(Number(tab));
      return;
    }
    setReviewTab('Custom');
    const n = Number(reviewCap);
    setReviewCustom(REVIEW_PRESETS.includes(n) ? '' : String(n));
  };

  const handleSaveReviewCustom = async () => {
    const parsed = parseInt(reviewCustom.trim(), 10);
    if (!isNaN(parsed) && parsed > 0) await updateReviewCap(parsed);
  };

  const accent = theme.primary;
  const section = [styles.settingsSection, { backgroundColor: theme.card, borderColor: theme.border }];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ThemeBackdrop theme={theme} />
      <ScrollView
        pointerEvents={backupBusy ? 'none' : 'auto'}
        style={styles.container}
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <Text style={[styles.modalTitle, { color: theme.text }]}>Settings</Text>
          <Pressable accessibilityLabel="Close settings" onPress={onClose} style={pressFeedback([styles.iconBtn, { backgroundColor: theme.card }])}>
            <X color={theme.text} size={22} />
          </Pressable>
        </View>

        <View style={section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Daily new words limit
          </Text>
          <Text style={[styles.caption, { color: theme.subtext }]}>Per HSK level · Learn sessions</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {['5', '10', '20', 'Custom'].map((goal) => {
              const selected = goalTab === goal;
              return (
                <TouchableOpacity
                  key={goal}
                  onPress={() => handleSetGoalTab(goal)}
                  activeOpacity={0.88}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[styles.settingsGoalBtn, {
                    backgroundColor: selected ? accent : theme.bg,
                    borderColor: selected ? accent : theme.border,
                  }]}
                >
                  <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: selected ? theme.onPrimary : theme.text }}>{goal}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {goalTab === 'Custom' && (
            <TextInput
              style={{
                marginTop: 12,
                borderWidth: 1,
                borderColor: theme.border,
                borderRadius: 8,
                padding: 12,
                fontSize: 16,
                backgroundColor: theme.card,
                color: theme.text,
              }}
              keyboardType="number-pad"
              placeholder="Custom daily amount…"
              placeholderTextColor={theme.subtext}
              value={customValue}
              onChangeText={setCustomValue}
              onEndEditing={handleSaveCustomGoal}
              returnKeyType="done"
              blurOnSubmit
            />
          )}
        </View>

        <View style={section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Daily review cap
          </Text>
          <Text style={[styles.caption, { color: theme.subtext }]}>Across all levels, up to {SESSION_WORD_CAP} cards per session</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {['10', '20', '50', 'Custom'].map((cap) => {
              const selected = reviewTab === cap;
              return (
                <TouchableOpacity
                  key={cap}
                  onPress={() => handleSetReviewTab(cap)}
                  activeOpacity={0.88}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[styles.settingsGoalBtn, {
                    backgroundColor: selected ? accent : theme.bg,
                    borderColor: selected ? accent : theme.border,
                  }]}
                >
                  <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: selected ? theme.onPrimary : theme.text }}>{cap}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {reviewTab === 'Custom' && (
            <TextInput
              style={{
                marginTop: 12,
                borderWidth: 1,
                borderColor: theme.border,
                borderRadius: 8,
                padding: 12,
                fontSize: 16,
                backgroundColor: theme.card,
                color: theme.text,
              }}
              keyboardType="number-pad"
              placeholder="Custom review cap…"
              placeholderTextColor={theme.subtext}
              value={reviewCustom}
              onChangeText={setReviewCustom}
              onEndEditing={handleSaveReviewCustom}
              returnKeyType="done"
              blurOnSubmit
            />
          )}
        </View>

        <View style={section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Paper and ink</Text>
          <Text style={[styles.caption, { color: theme.subtext }]}>Theme · {theme.name}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
            {Object.values(COLORS).map((palette) => {
              const selected = themeName === palette.id;
              return (
                <TouchableOpacity
                  key={palette.id}
                  accessibilityRole="radio"
                  accessibilityLabel={palette.name}
                  accessibilityState={{ checked: selected }}
                  activeOpacity={0.88}
                  onPress={() => changeTheme(palette.id)}
                  style={[styles.swatch, {
                    backgroundColor: palette.bg,
                    borderColor: selected ? palette.primary : theme.border,
                  }]}
                >
                  <View style={[styles.seal, { borderColor: palette.primary, backgroundColor: palette.primary }]}>
                    {selected ? <Check size={19} color={palette.onPrimary} /> : (
                      <Text style={{ fontSize: 14, color: palette.onPrimary }}>{palette.chinese}</Text>
                    )}
                  </View>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: palette.text, fontSize: 12, fontWeight: '500' }}>
                    {palette.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={section}>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Progress backup</Text>
            {backupBusy && <ActivityIndicator size="small" color={accent} />}
          </View>
          <Text style={[styles.caption, { color: theme.subtext }]}>
            Save a JSON copy of your progress, streak and settings, or restore a saved copy.
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={backupBusy}
            onPress={onExport}
            style={pressFeedback([styles.row, { minHeight: 48, borderBottomWidth: 1, borderBottomColor: theme.border }])}
          >
            <Download size={18} color={accent} />
            <Text style={[styles.btnText, { color: accent }]}>Export Progress</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={backupBusy}
            onPress={onImport}
            style={pressFeedback([styles.row, { minHeight: 48 }])}
          >
            <Upload size={18} color={accent} />
            <Text style={[styles.btnText, { color: accent }]}>Import Progress</Text>
          </Pressable>
        </View>

        <View style={section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Reset progress</Text>
          <Text style={[styles.caption, { color: theme.subtext }]}>
            Clear today’s counts or erase progress for an individual level.
          </Text>
          <TouchableOpacity
            onPress={resetDailyStats}
            style={{
              marginBottom: 12,
              paddingVertical: 12,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: theme.border,
              backgroundColor: theme.quizBg,
              alignItems: 'center',
            }}
            activeOpacity={0.88}
          >
            <Text style={{ color: theme.text, textAlign: 'center', fontWeight: '600' }}>Reset {"today's"} Learn and Review counts</Text>
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            {HSK_DISPLAY_LEVELS.map((level) => (
              <TouchableOpacity
                key={level}
                onPress={() => resetLevelProgress(level)}
                activeOpacity={0.88}
                style={{
                  width: '48%',
                  paddingVertical: 12,
                  marginBottom: 10,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: theme.border,
                  backgroundColor: theme.errorBg,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: theme.error, fontWeight: '500' }}>Reset {formatHskLevelTitle(level)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={section}>
          <Text style={[styles.dangerZoneTitle, { color: theme.subtext }]}>Danger zone</Text>
          <Text style={{ fontSize: 14, color: theme.subtext, marginTop: 8, marginBottom: 10 }}>
            Permanently delete all progress, statistics, streak, and unlocked levels on this device.
          </Text>
          <Pressable style={pressFeedback()} accessibilityRole="button" onPress={() => onFactoryReset()} hitSlop={8}>
            <Text style={[styles.factoryResetLink, { color: theme.error }]}>Reset All Data</Text>
          </Pressable>
        </View>

        <View style={section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>About</Text>
          <TouchableOpacity
            style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: theme.border }}
            onPress={() => onOpenAbout()}
            activeOpacity={0.88}
          >
            <Text style={{ fontSize: 16, color: accent, fontWeight: '600' }}>About, Privacy & Credits</Text>
          </TouchableOpacity>
          <Text style={{ textAlign: 'center', color: theme.subtext, fontSize: 12, marginTop: 14 }}>
            Hanzi v{APP_VERSION}
          </Text>
        </View>

        <TouchableOpacity
          style={{
            paddingVertical: 14,
            backgroundColor: theme.text,
            borderRadius: 8,
            alignItems: 'center',
          }}
          onPress={onClose}
          activeOpacity={0.88}
        >
          <Text style={{ color: theme.card, fontSize: 16, fontWeight: 'bold' }}>Close settings</Text>
        </TouchableOpacity>

      </ScrollView>
    </View>
  );
}
