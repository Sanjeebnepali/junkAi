import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const UNLINK_VALUE = '__unlink__';

export interface BucketOption {
  id: string;
  label: string;
}

interface BucketControlProps {
  bucketId: string;
  bucketLabel: string;
  /** Every bucket seen so far in this conversation, including the current one - see index.tsx. */
  conversationBuckets: BucketOption[];
  onChange: (targetBucketId: string | null) => Promise<void>;
}

// Hand-rolled expand/collapse list, not a picker library - no picker
// dependency is used anywhere else in this app, and this matches
// ChatThread's existing minimal Pressable+ThemedText style for Copy/Edit.
export function BucketControl({
  bucketId,
  bucketLabel,
  conversationBuckets,
  onChange,
}: BucketControlProps) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState(false);

  const otherBuckets = conversationBuckets.filter((bucket) => bucket.id !== bucketId);

  async function handleSelect(value: string) {
    setExpanded(false);
    if (value === bucketId) return;

    setPending(true);
    try {
      await onChange(value === UNLINK_VALUE ? null : value);
    } catch {
      // Best-effort - nothing changed server-side, so just leave the
      // control showing the last-known bucket.
    } finally {
      setPending(false);
    }
  }

  return (
    <View style={styles.container}>
      <Pressable onPress={() => setExpanded((prev) => !prev)} disabled={pending} hitSlop={4}>
        <ThemedText type="small" themeColor="textSecondary">
          {pending ? 'Moving…' : `🔗 ${bucketLabel}`}
        </ThemedText>
      </Pressable>

      {expanded && (
        <View
          style={[
            styles.options,
            { backgroundColor: theme.paperMuted, borderColor: theme.border },
          ]}>
          {otherBuckets.map((bucket) => (
            <Pressable key={bucket.id} onPress={() => handleSelect(bucket.id)} style={styles.option}>
              <ThemedText type="small">{bucket.label}</ThemedText>
            </Pressable>
          ))}
          <Pressable onPress={() => handleSelect(UNLINK_VALUE)} style={styles.option}>
            <ThemedText type="small">Not related</ThemedText>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.half },
  options: { borderWidth: 1, borderRadius: Spacing.one, overflow: 'hidden' },
  option: { paddingVertical: Spacing.one, paddingHorizontal: Spacing.two },
});
