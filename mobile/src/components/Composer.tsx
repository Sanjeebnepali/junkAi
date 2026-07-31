import { Ionicons } from '@expo/vector-icons';
import { forwardRef } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const CATEGORIES: { value: string; label: string }[] = [
  { value: 'python', label: 'Python' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'data structures', label: 'Data Structures' },
  { value: 'web dev', label: 'Web Dev' },
  { value: 'java', label: 'Java' },
];

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  category: string | null;
  onCategoryChange: (category: string | null) => void;
}

export const Composer = forwardRef<TextInput, ComposerProps>(function Composer(
  { value, onChange, onSubmit, disabled, category, onCategoryChange },
  ref,
) {
  const theme = useTheme();
  const placeholder = category ? `Ask a ${category} question...` : 'Ask a coding question...';
  const canSubmit = !disabled && value.trim().length > 0;

  return (
    <View style={styles.dock}>
      <View style={[styles.inputShell, { borderColor: theme.border, backgroundColor: theme.paperMuted }]}>
        <TextInput
          ref={ref}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={theme.textSecondary}
          multiline
          style={[styles.input, { color: theme.text }]}
          editable={!disabled}
        />
        <Pressable
          onPress={onSubmit}
          disabled={!canSubmit}
          style={({ pressed }) => [
            styles.sendBtn,
            {
              backgroundColor: theme.ink,
              opacity: canSubmit ? 1 : 0.3,
              transform: [{ scale: pressed && canSubmit ? 0.9 : 1 }],
            },
            canSubmit && styles.sendBtnShadow,
          ]}>
          {disabled ? (
            <ActivityIndicator size="small" color={theme.paper} />
          ) : (
            <Ionicons name="arrow-up" size={18} color={theme.paper} />
          )}
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}>
        {CATEGORIES.map((option) => {
          const active = category === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onCategoryChange(active ? null : option.value)}
              style={[
                styles.chip,
                {
                  borderColor: active ? theme.ink : theme.border,
                  backgroundColor: active ? theme.ink : theme.paper,
                },
              ]}>
              <ThemedText type="small" style={{ color: active ? theme.paper : theme.text }}>
                {option.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </ScrollView>

      <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
        For debugging and understanding — not for submitting as your own work.
      </ThemedText>
    </View>
  );
});

const styles = StyleSheet.create({
  dock: { gap: Spacing.two },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderWidth: 1,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.two,
  },
  input: {
    flex: 1,
    fontSize: 15,
    maxHeight: 120,
    paddingVertical: Spacing.one,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnShadow: Platform.select({
    ios: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
    },
    android: { elevation: 4 },
    default: {},
  }),
  chipRow: { gap: Spacing.two, paddingHorizontal: Spacing.half },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  note: { textAlign: 'center', fontSize: 10 },
});
