import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { StyleSheet, View, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export default function AboutScreen() {
  const theme = useTheme();
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={[styles.header, { borderColor: theme.border }]}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Ionicons name="chevron-back" size={22} color={theme.text} />
          </Pressable>
          <ThemedText type="header">About Kwellix</ThemedText>
          <View style={{ width: 22 }} />
        </View>
        <View style={styles.content}>
          <Image
            // eslint-disable-next-line @typescript-eslint/no-require-imports -- same require() pattern the template itself uses for local image assets, which don't have TS module declarations
            source={require('../../../assets/images/icon.png')}
            style={styles.logo}
            contentFit="contain"
            alt="Kwellix logo"
          />
          <ThemedText type="title" style={styles.title}>
            Kwellix
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.tagline}>
            A shared AI answer bank for student coding help. Ask once, and benefit from every
            attempt that came before you — good and bad.
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.tagline}>
            For debugging and understanding — not for submitting as your own work.
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.version}>
            Version 1.0.0
          </ThemedText>
        </View>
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
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four, gap: Spacing.two },
  logo: { width: 72, height: 72, marginBottom: Spacing.two },
  title: { textAlign: 'center' },
  tagline: { textAlign: 'center', maxWidth: 300 },
  version: { marginTop: Spacing.four },
});
