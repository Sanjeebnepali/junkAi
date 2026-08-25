import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedRef,
  useAnimatedScrollHandler,
  type SharedValue,
} from 'react-native-reanimated';

import { BucketControl, type BucketOption } from '@/components/BucketControl';
import { FeedbackButtons } from '@/components/FeedbackButtons';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ChatMessage } from '@/types/chat';

function formatSourceProviderLabel(
  sourceProvider: ChatMessage['sourceProvider'],
  matchCount?: number,
): string {
  if (sourceProvider === 'internal_synthesis') {
    return typeof matchCount === 'number'
      ? `Synthesized from ${matchCount} prior answer${matchCount === 1 ? '' : 's'}`
      : 'Synthesized from prior answers';
  }
  return 'Freshly generated';
}

/** Collapsed by default, same reasoning as the web dashboard's version - proof is available on tap, not forced into every answer bubble. */
function BankEvidenceBadge({ evidence }: { evidence: ChatMessage['bankEvidence'] }) {
  const [expanded, setExpanded] = useState(false);
  if (!evidence) return null;
  const { totalPriorAttempts, workedCount, workedSnippet, notWorkedSnippets } = evidence;

  return (
    <View style={styles.evidence}>
      <Pressable onPress={() => setExpanded((prev) => !prev)}>
        <ThemedText type="small" themeColor="textSecondary">
          {expanded ? '▾' : '▸'} {totalPriorAttempts} other{totalPriorAttempts === 1 ? '' : 's'} hit this before
          {workedCount > 0 ? ` · ${workedCount} got it working` : ''}
        </ThemedText>
      </Pressable>

      {expanded && (
        <View style={styles.evidenceDetail}>
          {workedSnippet && (
            <ThemedText type="small">✅ Worked ({workedCount}): {workedSnippet}</ThemedText>
          )}
          {notWorkedSnippets.map((snippet, index) => (
            <ThemedText key={index} type="small" themeColor="textSecondary">
              ❌ Didn&apos;t work: {snippet}
            </ThemedText>
          ))}
        </View>
      )}
    </View>
  );
}

interface ChatThreadProps {
  messages: ChatMessage[];
  onEdit: (text: string) => void;
  /** Mirrors scroll offset out to the parent so the header can react to it (see index.tsx) - scrolling should feel like it's doing something, not just moving a static list. */
  scrollY?: SharedValue<number>;
  /** Every bucket seen so far in this conversation - passed through to each turn's BucketControl. */
  conversationBuckets: BucketOption[];
  onBucketChange: (questionId: string, targetBucketId: string | null) => Promise<void>;
}

export function ChatThread({
  messages,
  onEdit,
  scrollY,
  conversationBuckets,
  onBucketChange,
}: ChatThreadProps) {
  const scrollRef = useAnimatedRef<Animated.ScrollView>();

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [messages, scrollRef]);

  const scrollHandler = useAnimatedScrollHandler((event) => {
    if (scrollY) {
      // Mutating .value is Reanimated's intended API for shared values,
      // not a real immutability violation - the lint rule doesn't know that.
      // eslint-disable-next-line react-hooks/immutability
      scrollY.value = event.contentOffset.y;
    }
  });

  const lastUserIndex = messages.reduce(
    (acc, message, index) => (message.role === 'user' ? index : acc),
    -1,
  );

  return (
    <Animated.ScrollView
      ref={scrollRef}
      onScroll={scrollHandler}
      scrollEventThrottle={16}
      style={styles.thread}
      contentContainerStyle={styles.threadContent}
      overScrollMode="always"
      showsVerticalScrollIndicator={false}
      bounces>
      {messages.map((message, index) => (
        <ChatBubble
          key={message.id}
          message={message}
          isLastUser={index === lastUserIndex}
          onEdit={onEdit}
          conversationBuckets={conversationBuckets}
          onBucketChange={onBucketChange}
        />
      ))}
    </Animated.ScrollView>
  );
}

interface ChatBubbleProps {
  message: ChatMessage;
  isLastUser: boolean;
  onEdit: (text: string) => void;
  conversationBuckets: BucketOption[];
  onBucketChange: (questionId: string, targetBucketId: string | null) => Promise<void>;
}

function ChatBubble({
  message,
  isLastUser,
  onEdit,
  conversationBuckets,
  onBucketChange,
}: ChatBubbleProps) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'user';
  // Local consts, not repeated message.* property access - narrows fully
  // inside the onChange closure below, which a property access wouldn't.
  const { questionId, bucketId, bucketLabel } = message;

  async function handleCopy() {
    await Clipboard.setStringAsync(message.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1000);
  }

  return (
    <View style={[styles.row, isUser ? styles.rowUser : styles.rowAssistant]}>
      {!isUser && (
        <ThemedText type="small" themeColor="textSecondary" style={styles.sender}>
          KWELLIX
        </ThemedText>
      )}
      <View
        style={[
          styles.bubble,
          isUser
            ? { backgroundColor: theme.ink, borderBottomRightRadius: 4 }
            : { backgroundColor: theme.paperMuted, borderColor: theme.border, borderWidth: 1, borderBottomLeftRadius: 4 },
        ]}>
        <ThemedText style={isUser ? { color: theme.paper } : undefined}>
          {message.pending ? '…' : message.text}
        </ThemedText>
      </View>

      {!isUser && !message.pending && message.sourceProvider && (
        <ThemedText type="small" themeColor="textSecondary">
          {formatSourceProviderLabel(message.sourceProvider, message.matchCount)}
        </ThemedText>
      )}

      {!isUser && !message.pending && message.bankEvidence && (
        <BankEvidenceBadge evidence={message.bankEvidence} />
      )}

      {isUser && (
        <View style={styles.actions}>
          <Pressable onPress={handleCopy}>
            <ThemedText type="small" themeColor="textSecondary">
              {copied ? 'Copied' : 'Copy'}
            </ThemedText>
          </Pressable>
          {isLastUser && (
            <Pressable onPress={() => onEdit(message.text)}>
              <ThemedText type="small" themeColor="textSecondary">
                Edit
              </ThemedText>
            </Pressable>
          )}
        </View>
      )}

      {!isUser && questionId && message.answerId && !message.pending && (
        <>
          <FeedbackButtons questionId={questionId} answerId={message.answerId} />
          {bucketId && bucketLabel && (
            <BucketControl
              bucketId={bucketId}
              bucketLabel={bucketLabel}
              conversationBuckets={conversationBuckets}
              onChange={(targetBucketId) => onBucketChange(questionId, targetBucketId)}
            />
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  thread: { flex: 1 },
  threadContent: { gap: Spacing.four, paddingVertical: Spacing.two },
  row: { gap: Spacing.one, maxWidth: '88%' },
  rowUser: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  rowAssistant: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  sender: { letterSpacing: 1, fontSize: 10 },
  bubble: { borderRadius: Spacing.three, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  actions: { flexDirection: 'row', gap: Spacing.two },
  evidence: { gap: Spacing.one },
  evidenceDetail: { gap: Spacing.one, paddingTop: Spacing.one },
});
