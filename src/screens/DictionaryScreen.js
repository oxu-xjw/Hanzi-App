import { ChevronLeft, Search, Volume2, X } from 'lucide-react-native';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ThemeBackdrop from '../components/ThemeBackdrop';
import { pressFeedback, styles } from '../styles/appStyles';
import { formatPinyinForDisplay } from '../utils/quizHelpers';

export default function DictionaryScreen({
  theme, dictionaryResults, visibleCount, searchMode, searchQuery,
  selectedWord, wordDetailRelated, speak, onBack, onLoadMore,
  setSelectedWord, setSearchQuery, setSearchMode,
}) {
  return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
          <ThemeBackdrop theme={theme} />
          <FlatList
            style={{ flex: 1 }}
            data={dictionaryResults.slice(0, visibleCount)}
            keyExtractor={(item) => String(item.id)}
            initialNumToRender={12}
            maxToRenderPerBatch={16}
            windowSize={8}
            updateCellsBatchingPeriod={50}
            removeClippedSubviews={Platform.OS === 'android'}
            keyboardShouldPersistTaps="handled"
            onEndReached={onLoadMore}
            onEndReachedThreshold={0.5}
            ListHeaderComponent={
              <>
                <View style={styles.menuHeader}>
                    <Pressable accessibilityLabel="Back" onPress={onBack} style={pressFeedback([styles.iconBtn, { backgroundColor: theme.card }])}>
                        <ChevronLeft color={theme.text} size={24} />
                    </Pressable>
                    <Text style={[styles.modalTitle, { color: theme.text }]}>Dictionary</Text>
                    <View style={{width: 44}} />
                </View>
                <View style={{ marginBottom: 10 }}>
                    <View style={[styles.row, { backgroundColor: theme.card, borderColor: theme.border, borderWidth: 1, borderRadius: 10, paddingHorizontal: 14 }]}>
                      <Search size={18} color={theme.subtext} />
                      <TextInput
                        style={[styles.input, { color: theme.text }]}
                        placeholder={searchMode === 'zh' ? 'Search Hanzi or Pinyin…' : 'Search English definitions…'}
                        placeholderTextColor={theme.subtext}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                      />
                    </View>
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                      <Pressable
                        onPress={() => setSearchMode('zh')}
                        style={pressFeedback([
                          styles.dictModeBtn,
                          {
                            backgroundColor: searchMode === 'zh' ? theme.primary : theme.card,
                            borderColor: searchMode === 'zh' ? theme.primary : theme.border,
                          },
                        ])}
                      >
                        <Text
                          style={[
                            styles.dictModeBtnText,
                            { color: searchMode === 'zh' ? theme.onPrimary : theme.text },
                          ]}
                        >
                          汉字 → English
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setSearchMode('en')}
                        style={pressFeedback([
                          styles.dictModeBtn,
                          {
                            backgroundColor: searchMode === 'en' ? theme.primary : theme.card,
                            borderColor: searchMode === 'en' ? theme.primary : theme.border,
                          },
                        ])}
                      >
                        <Text
                          style={[
                            styles.dictModeBtnText,
                            { color: searchMode === 'en' ? theme.onPrimary : theme.text },
                          ]}
                        >
                          English → 汉字
                        </Text>
                      </Pressable>
                    </View>
                </View>
              </>
            }
            contentContainerStyle={[styles.page, { gap: 10 }]}
            renderItem={({ item }) => (
                <View style={[styles.entry, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <Pressable
                    style={pressFeedback({ flex: 1, minWidth: 0 })}
                    onPress={() => setSelectedWord(item)}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          marginBottom: 4,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 26,
                            fontWeight: '500',
                            marginRight: 8,
                            flexShrink: 1,
                            color: theme.text,
                          }}
                          adjustsFontSizeToFit
                          numberOfLines={2}
                        >
                          {item.char}
                        </Text>
                        <Text
                          style={{
                            fontSize: 17,
                            color: theme.primary,
                            marginRight: 8,
                            flexShrink: 1,
                          }}
                          adjustsFontSizeToFit
                          numberOfLines={3}
                          minimumFontScale={0.72}
                        >
                          {formatPinyinForDisplay(item.pinyin)}
                        </Text>
                        {typeof item.hsk === 'number' && item.hsk >= 1 && item.hsk !== 999 && (
                            <View
                              style={{
                                backgroundColor: theme.wash,
                                paddingHorizontal: 6,
                                paddingVertical: 2,
                                borderRadius: 4,
                                marginTop: 2,
                              }}
                            >
                              <Text style={{ fontSize: 12, color: theme.primary, fontWeight: 'bold' }}>
                                {item.hsk <= 6 ? `HSK ${item.hsk}` : 'HSK 7-9'}
                              </Text>
                            </View>
                          )}
                      </View>
                      <Text
                        numberOfLines={2}
                        ellipsizeMode="tail"
                        style={{
                          fontSize: 15,
                          lineHeight: 22,
                          color: theme.subtext,
                        }}
                      >
                        {item.def}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityLabel="Play pronunciation"
                    hitSlop={12}
                    onPress={() => speak(item.char, item.pinyin)}
                    style={pressFeedback([styles.audio, { backgroundColor: theme.wash }])}
                  >
                    <Volume2 size={20} color={theme.primary} />
                  </Pressable>
                </View>
            )}
          />

          <Modal
            visible={selectedWord != null}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={() => setSelectedWord(null)}
          >
            <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom', 'left', 'right']}>
              <ThemeBackdrop theme={theme} />
              <View style={{ flex: 1 }}>
                <View style={[styles.menuHeader, { paddingHorizontal: 24, marginBottom: 4 }]}>
                  <View style={{ width: 44 }} />
                  <Text style={[styles.modalTitle, { color: theme.text }]}>Word details</Text>
                  <Pressable accessibilityLabel="Close word details" onPress={() => setSelectedWord(null)} style={pressFeedback([styles.iconBtn, { backgroundColor: theme.card }])}>
                    <X color={theme.text} size={22} />
                  </Pressable>
                </View>
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={[styles.page, { gap: 12 }]}
                >
                  <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityHint="Speak word"
                      onPress={() => selectedWord && speak(selectedWord.char, selectedWord.pinyin)}
                      style={pressFeedback({ width: '100%', alignItems: 'center', gap: 8 })}
                    >
                      <Text
                        style={[styles.hanzi, { width: '100%', color: theme.text }]}
                        adjustsFontSizeToFit
                        numberOfLines={1}
                        minimumFontScale={0.2}
                      >
                        {selectedWord?.char}
                      </Text>
                      <View style={styles.row}>
                        <Text style={[styles.pinyin, { color: theme.primary }]} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.72}>
                          {selectedWord?.pinyin ? formatPinyinForDisplay(selectedWord.pinyin) : ''}
                        </Text>
                        <View style={[styles.audio, { backgroundColor: theme.wash }]} pointerEvents="none">
                          <Volume2 size={20} color={theme.primary} />
                        </View>
                      </View>
                    </Pressable>
                    <Text style={[styles.definition, { color: theme.text, marginTop: 16 }]}>{selectedWord?.def}</Text>
                  </View>
                  {wordDetailRelated.length > 0 && (
                    <Text style={[styles.eyebrow, { color: theme.subtext, marginTop: 12 }]}>Characters & related words</Text>
                  )}
                  {wordDetailRelated.map((item, idx) => (
                    <View
                      key={`${item.char}-${idx}`}
                      style={[styles.entry, { backgroundColor: theme.card, borderColor: theme.border }]}
                    >
                      <TouchableOpacity
                        activeOpacity={0.88}
                        onPress={() => setSelectedWord(item)}
                        style={{ flex: 1, minWidth: 0 }}
                      >
                        <View
                          style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            alignItems: 'flex-end',
                            marginBottom: 4,
                          }}
                        >
                          <Text style={{ fontSize: 23, fontWeight: '500', marginRight: 8, color: theme.text }}>
                            {item.char}
                          </Text>
                          <Text style={{ fontSize: 16, color: theme.primary, flexShrink: 1 }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.72}>
                            {formatPinyinForDisplay(item.pinyin)}
                          </Text>
                        </View>
                        <Text numberOfLines={3} style={{ fontSize: 14, color: theme.text, flexShrink: 1 }}>
                          {item.def}
                        </Text>
                      </TouchableOpacity>
                      <Pressable
                        accessibilityLabel="Play pronunciation"
                        hitSlop={10}
                        onPress={() => speak(item.char, item.pinyin)}
                        style={pressFeedback([styles.audio, { backgroundColor: theme.wash }])}
                      >
                        <Volume2 size={20} color={theme.primary} />
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              </View>
              <View style={{ paddingHorizontal: 20, paddingVertical: 12 }}>
                <Pressable
                  onPress={() => setSelectedWord(null)}
                  style={pressFeedback([styles.btnPrimary, { backgroundColor: theme.primary, width: '100%' }])}
                >
                  <Text style={[styles.btnText, { color: theme.onPrimary }]}>Close</Text>
                </Pressable>
              </View>
            </SafeAreaView>
          </Modal>
      </SafeAreaView>
  );
}
