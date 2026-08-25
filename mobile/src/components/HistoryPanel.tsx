import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { HistoryQuestion } from '@/types/api';

const PANEL_WIDTH = 300;
const OFFSCREEN_X = -(PANEL_WIDTH + 40);
const DELETE_ARM_MS = 3000;

interface HistoryPanelProps {
  visible: boolean;
  onClose: () => void;
  historyItems: HistoryQuestion[];
  activeQuestionIds: string[];
  onSelectHistory: (question: HistoryQuestion) => void;
  onNewQuestion: () => void;
  onToggleShareable: (questionId: string, nextIsShareable: boolean) => Promise<void>;
  onDeleteQuestion: (questionId: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
  userEmail: string | null;
  userName: string | null;
  avatarUrl: string | null;
}

export function HistoryPanel({
  visible,
  onClose,
  historyItems,
  activeQuestionIds,
  onSelectHistory,
  onNewQuestion,
  onToggleShareable,
  onDeleteQuestion,
  onClearHistory,
  userEmail,
  userName,
  avatarUrl,
}: HistoryPanelProps) {
  const theme = useTheme();
  const translateX = useSharedValue(OFFSCREEN_X);
  const backdropOpacity = useSharedValue(0);

  // Left-to-right slide, not RN Modal's built-in "slide" (which only ever
  // animates vertically, bottom-to-top) - this is a sidebar, so it enters
  // from the left edge.
  useEffect(() => {
    /* eslint-disable react-hooks/immutability -- Reanimated shared values are mutated by design */
    if (visible) {
      translateX.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) });
      backdropOpacity.value = withTiming(1, { duration: 220 });
    } else {
      translateX.value = withTiming(OFFSCREEN_X, { duration: 220, easing: Easing.in(Easing.cubic) });
      backdropOpacity.value = withTiming(0, { duration: 180 });
    }
    /* eslint-enable react-hooks/immutability */
  }, [visible, translateX, backdropOpacity]);

  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateX: translateX.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdropOpacity.value }));

  const initial = (userName || userEmail || '?').charAt(0).toUpperCase();

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'auto' : 'none'}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      <Animated.View
        style={[
          styles.panel,
          { backgroundColor: theme.paper, borderColor: theme.border },
          panelStyle,
        ]}>
        <SafeAreaView edges={['top', 'bottom', 'left']} style={styles.panelInner}>
          <View style={styles.header}>
            <ThemedText type="header">Kwellix</ThemedText>
            <Pressable onPress={onClose} hitSlop={8}>
              <ThemedText themeColor="textSecondary">Close</ThemedText>
            </Pressable>
          </View>

          <Pressable
            onPress={() => {
              onNewQuestion();
              onClose();
            }}
            style={[styles.newQuestionBtn, { borderColor: theme.border, backgroundColor: theme.paperMuted }]}>
            <ThemedText type="smallBold">+ New question</ThemedText>
          </Pressable>

          <View style={styles.labelRow}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
              HISTORY
            </ThemedText>
            {historyItems.length > 0 && (
              <Pressable
                onPress={() => {
                  Alert.alert('Clear all history?', 'This removes every question from your history. This can’t be undone.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Clear all', style: 'destructive', onPress: () => onClearHistory() },
                  ]);
                }}
                hitSlop={8}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.clearAll}>
                  Clear all
                </ThemedText>
              </Pressable>
            )}
          </View>
          <ScrollView
            style={styles.list}
            overScrollMode="always"
            showsVerticalScrollIndicator={false}
            bounces>
            {historyItems.map((item) => (
              <HistoryRow
                key={item.id}
                item={item}
                isActive={activeQuestionIds.includes(item.id)}
                onSelect={() => {
                  onSelectHistory(item);
                  onClose();
                }}
                onToggleShareable={onToggleShareable}
                onDelete={onDeleteQuestion}
              />
            ))}
          </ScrollView>

          <Pressable
            onPress={() => {
              onClose();
              router.push('/settings');
            }}
            style={[styles.accountRow, { borderColor: theme.border }]}>
            <View style={[styles.avatar, { backgroundColor: theme.ink }]}>
              {avatarUrl ? (
                <Image source={{ uri: avatarUrl }} style={styles.avatarImage} contentFit="cover" alt="Your avatar" />
              ) : (
                <ThemedText type="smallBold" style={{ color: theme.paper }}>
                  {initial}
                </ThemedText>
              )}
            </View>
            <View style={styles.accountText}>
              <ThemedText type="small" numberOfLines={1}>
                {userName || userEmail || '…'}
              </ThemedText>
              {userName && (
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {userEmail}
                </ThemedText>
              )}
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
          </Pressable>
        </SafeAreaView>
      </Animated.View>
    </View>
  );
}

interface HistoryRowProps {
  item: HistoryQuestion;
  isActive: boolean;
  onSelect: () => void;
  onToggleShareable: (questionId: string, nextIsShareable: boolean) => Promise<void>;
  onDelete: (questionId: string) => Promise<void>;
}

function HistoryRow({ item, isActive, onSelect, onToggleShareable, onDelete }: HistoryRowProps) {
  const theme = useTheme();
  const [pending, setPending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [armed, setArmed] = useState(false);
  const [optimisticShareable, setOptimisticShareable] = useState<boolean | null>(null);
  const isShareable = optimisticShareable ?? item.isShareable;
  const armTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (armTimeout.current) clearTimeout(armTimeout.current);
    };
  }, []);

  function disarm() {
    if (armTimeout.current) {
      clearTimeout(armTimeout.current);
      armTimeout.current = null;
    }
    setArmed(false);
  }

  async function handleToggle() {
    const next = !isShareable;
    setOptimisticShareable(next);
    setPending(true);
    try {
      await onToggleShareable(item.id, next);
    } catch {
      // Request failed - drop back to the real (unchanged) server state
      // instead of leaving the toggle showing a change that didn't stick.
    } finally {
      setOptimisticShareable(null);
      setPending(false);
    }
  }

  async function handleActionPress() {
    // Long-pressing arms the delete state (see handleActionLongPress) - a
    // normal tap while armed fires the delete instead of the usual
    // shareable toggle, no confirmation dialog needed since arming is
    // already a deliberate second step.
    if (armed) {
      disarm();
      setDeleting(true);
      try {
        await onDelete(item.id);
      } catch {
        setDeleting(false);
      }
      return;
    }
    await handleToggle();
  }

  function handleActionLongPress() {
    if (deleting) return;
    setArmed(true);
    armTimeout.current = setTimeout(() => setArmed(false), DELETE_ARM_MS);
  }

  return (
    <View
      style={[
        styles.historyRow,
        { backgroundColor: isActive ? theme.paperMuted : 'transparent', borderColor: theme.border },
        deleting && styles.historyRowDeleting,
      ]}>
      <Pressable style={styles.historyRowMain} onPress={onSelect} disabled={deleting}>
        <ThemedText type="small" numberOfLines={2}>
          {item.text}
        </ThemedText>
        <View style={styles.historyMeta}>
          <ThemedText type="small" themeColor="textSecondary">
            {item.category ?? 'uncategorized'}
          </ThemedText>
          {item.answers.length > 1 && (
            <ThemedText type="small" themeColor="textSecondary">
              · {item.answers.length} answers
            </ThemedText>
          )}
          {!isShareable && (
            <ThemedText type="small" themeColor="textSecondary">
              · Excluded
            </ThemedText>
          )}
        </View>
      </Pressable>
      <Pressable
        onPress={handleActionPress}
        onLongPress={handleActionLongPress}
        disabled={pending || deleting}
        style={[
          styles.shareToggle,
          pending && styles.shareTogglePending,
          armed && { backgroundColor: theme.paperMuted, borderColor: '#cf222e' },
        ]}
        hitSlop={4}>
        {armed ? (
          <Ionicons name="trash-outline" size={15} color="#cf222e" />
        ) : (
          <ThemedText type="small">{isShareable ? '👁' : '🚫'}</ThemedText>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(0,0,0,0.4)' },
  panel: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: PANEL_WIDTH,
    borderRightWidth: 1,
  },
  panelInner: { flex: 1, padding: Spacing.three, gap: Spacing.three },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  newQuestionBtn: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { letterSpacing: 1, fontSize: 10 },
  clearAll: { fontSize: 11, textDecorationLine: 'underline' },
  list: { flex: 1 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: Spacing.one,
    marginBottom: Spacing.half,
  },
  historyRowDeleting: { opacity: 0.35 },
  historyRowMain: { flex: 1, padding: Spacing.two, gap: Spacing.half },
  historyMeta: { flexDirection: 'row', gap: Spacing.half, flexWrap: 'wrap' },
  shareToggle: { padding: Spacing.two, borderWidth: 1, borderColor: 'transparent', borderRadius: Spacing.one },
  shareTogglePending: { opacity: 0.4 },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderTopWidth: 1,
    paddingTop: Spacing.three,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: { width: '100%', height: '100%' },
  accountText: { flex: 1, gap: 1 },
});
