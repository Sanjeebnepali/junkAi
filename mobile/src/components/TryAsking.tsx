import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// Only 3 here (the web app shows 8) - a phone screen doesn't have the width
// to wrap 8 chips without breaking the idle-state layout. Kept diverse
// across languages rather than trimming the web list's first 3 verbatim.
const EXAMPLE_QUESTIONS: readonly string[] = [
  'Why does my Python recursion hit a stack overflow?',
  'How do I fix a CORS error in React?',
  "What's the difference between let and const in JavaScript?",
];

interface TryAskingProps {
  onSelect: (question: string) => void;
}

export function TryAsking({ onSelect }: TryAskingProps) {
  const theme = useTheme();

  return (
    <View style={styles.wrap}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
        TRY ASKING
      </ThemedText>
      <View style={styles.row}>
        {EXAMPLE_QUESTIONS.map((question) => (
          <Pressable
            key={question}
            onPress={() => onSelect(question)}
            style={[styles.chip, { borderColor: theme.border }]}>
            <ThemedText type="small" themeColor="textSecondary">
              {question}
            </ThemedText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two, alignItems: 'center' },
  label: { letterSpacing: 1, textTransform: 'uppercase', fontSize: 10 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    justifyContent: 'center',
  },
  chip: {
    maxWidth: 260,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
