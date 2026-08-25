import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const FAQ: { question: string; answer: string }[] = [
  {
    question: 'What is Kwellix for?',
    answer:
      'Debugging and understanding coding problems - not a source to submit as your own assignment.',
  },
  {
    question: 'How does the shared answer bank work?',
    answer:
      'When you ask a question, Kwellix checks if something similar was asked before (by anyone) and has AI synthesize the best answer from every past attempt - including ones a different student rejected, since that might be exactly what you need.',
  },
  {
    question: "Why did I get a different answer than someone else's similar question?",
    answer:
      'Answers earn trust from real behavior over time - ones that keep working get leaned on more, ones that keep needing correction get phased out. Nothing is ever deleted, just weighted.',
  },
  {
    question: 'Can other students see my questions?',
    answer:
      'Only the server can match across students, and only ever shares a synthesized answer - never your raw question, name, or identity. You can also exclude any question from the shared bank from its history entry.',
  },
];

export default function HelpScreen() {
  const theme = useTheme();
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={[styles.header, { borderColor: theme.border }]}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Ionicons name="chevron-back" size={22} color={theme.text} />
          </Pressable>
          <ThemedText type="header">Help center</ThemedText>
          <View style={{ width: 22 }} />
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          {FAQ.map((item) => (
            <View key={item.question} style={styles.item}>
              <ThemedText type="smallBold">{item.question}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {item.answer}
              </ThemedText>
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
  },
  content: { padding: Spacing.three, gap: Spacing.four },
  item: { gap: Spacing.one },
});
