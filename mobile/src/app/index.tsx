import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { BucketOption } from '@/components/BucketControl';
import { ChatThread } from '@/components/ChatThread';
import { Composer } from '@/components/Composer';
import { HistoryPanel } from '@/components/HistoryPanel';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TryAsking } from '@/components/TryAsking';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/hooks/use-theme';
import {
  askQuestion,
  deleteAllQuestions,
  deleteQuestion,
  getConversation,
  getQuestionHistory,
  moveBucket,
  setQuestionShareable,
} from '@/lib/api';
import type { ChatMessage } from '@/types/chat';
import type { HistoryQuestion } from '@/types/api';

function generateLocalId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function historyItemToMessages(item: HistoryQuestion): ChatMessage[] {
  return [
    { id: `${item.id}-q`, role: 'user', text: item.text },
    ...item.answers.map((answer) => ({
      id: answer.id,
      role: 'assistant' as const,
      text: answer.text,
      questionId: item.id,
      answerId: answer.id,
      sourceProvider: answer.sourceProvider ?? undefined,
      conversationId: item.conversationId ?? undefined,
      bucketId: item.bucketId ?? undefined,
      bucketLabel: item.bucketLabel ?? undefined,
    })),
  ];
}

// Every bucket seen so far in the currently loaded thread, deduped by id -
// what BucketControl's expandable list offers as "other buckets in this chat".
function collectConversationBuckets(messages: ChatMessage[]): BucketOption[] {
  const buckets: BucketOption[] = [];
  const seenIds = new Set<string>();
  for (const message of messages) {
    if (message.bucketId && message.bucketLabel && !seenIds.has(message.bucketId)) {
      seenIds.add(message.bucketId);
      buckets.push({ id: message.bucketId, label: message.bucketLabel });
    }
  }
  return buckets;
}

export default function DashboardScreen() {
  const { session } = useAuth();
  const theme = useTheme();
  const inputRef = useRef<TextInput>(null);

  const [history, setHistory] = useState<HistoryQuestion[]>([]);
  const [activeQuestionIds, setActiveQuestionIds] = useState<string[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const scrollY = useSharedValue(0);

  // The header gains a shadow as the thread scrolls, so scrolling reads as
  // moving content under a real surface rather than a static, inert list.
  const headerAnimatedStyle = useAnimatedStyle(() => ({
    shadowOpacity: interpolate(scrollY.value, [0, 24], [0, 0.2], Extrapolation.CLAMP),
    elevation: interpolate(scrollY.value, [0, 24], [0, 6], Extrapolation.CLAMP),
  }));

  useEffect(() => {
    if (!session) return;
    getQuestionHistory()
      .then((result) => setHistory(result.questions))
      .catch((error) => console.error('fetching history failed', error));
  }, [session]);

  if (!session) {
    return <Redirect href="/login" />;
  }

  async function handleAsk() {
    const askedText = question.trim();
    if (!askedText) return;

    const userMessage: ChatMessage = { id: generateLocalId(), role: 'user', text: askedText };
    const pendingId = generateLocalId();
    setMessages((prev) => [...prev, userMessage, { id: pendingId, role: 'assistant', text: '', pending: true }]);
    setQuestion('');
    setSending(true);

    function resolvePending(patch: Partial<ChatMessage>) {
      setMessages((prev) =>
        prev.map((message) => (message.id === pendingId ? { ...message, ...patch, pending: false } : message)),
      );
    }

    try {
      const result = await askQuestion({
        question: askedText,
        category: category ?? undefined,
        conversationId: conversationId ?? undefined,
      });
      resolvePending({
        text: result.answer,
        questionId: result.questionId,
        answerId: result.answerId,
        sourceProvider: result.sourceProvider,
        matchCount: result.matchCount,
        conversationId: result.conversationId,
        bucketId: result.bucketId,
        bucketLabel: result.bucketLabel,
        bankEvidence: result.bankEvidence,
      });
      setActiveQuestionIds((prev) => [...prev, result.questionId]);
      setConversationId(result.conversationId);

      const createdAt = new Date().toISOString();
      setHistory((prev) => [
        {
          id: result.questionId,
          text: askedText,
          category,
          createdAt,
          isShareable: true,
          conversationId: result.conversationId,
          bucketId: result.bucketId,
          bucketLabel: result.bucketLabel,
          answers: [
            {
              id: result.answerId,
              text: result.answer,
              isSynthesized: result.isSynthesized,
              status: 'accepted',
              createdAt,
              sourceProvider: result.sourceProvider,
            },
          ],
        },
        ...prev,
      ]);
    } catch (error) {
      console.error('ask failed', error);
      resolvePending({ text: '⚠ Something went wrong getting an answer. Please try again.' });
    }
    setSending(false);
  }

  async function handleToggleShareable(questionId: string, nextIsShareable: boolean) {
    const result = await setQuestionShareable(questionId, nextIsShareable);
    setHistory((prev) =>
      prev.map((item) => (item.id === result.questionId ? { ...item, isShareable: result.isShareable } : item)),
    );
  }

  async function handleBucketChange(questionId: string, targetBucketId: string | null) {
    const result = await moveBucket({ questionId, targetBucketId });
    setMessages((prev) =>
      prev.map((message) =>
        message.questionId === questionId
          ? { ...message, bucketId: result.bucketId, bucketLabel: result.bucketLabel }
          : message,
      ),
    );
    setHistory((prev) =>
      prev.map((item) =>
        item.id === questionId
          ? { ...item, bucketId: result.bucketId, bucketLabel: result.bucketLabel }
          : item,
      ),
    );
  }

  // A conversationId means this question's session is persisted - reload
  // every question in it (not just the one tapped) so the bucket list has
  // real sibling buckets to offer, same as a live multi-question session
  // would. Pre-migration items have no conversationId, so they fall back
  // to loading just the single question, as before.
  async function handleSelectHistory(item: HistoryQuestion) {
    setCategory(item.category);

    if (item.conversationId) {
      try {
        const result = await getConversation(item.conversationId);
        setConversationId(item.conversationId);
        setActiveQuestionIds(result.questions.map((question) => question.id));
        setMessages(result.questions.flatMap(historyItemToMessages));
        return;
      } catch (error) {
        console.error('fetching conversation failed', error);
      }
    }

    setConversationId(null);
    setActiveQuestionIds([item.id]);
    setMessages(historyItemToMessages(item));
  }

  function handleNewQuestion() {
    setActiveQuestionIds([]);
    setCategory(null);
    setMessages([]);
    setConversationId(null);
    setQuestion('');
  }

  async function handleDeleteQuestion(questionId: string) {
    await deleteQuestion(questionId);
    setHistory((prev) => prev.filter((item) => item.id !== questionId));
    if (activeQuestionIds.includes(questionId)) {
      handleNewQuestion();
    }
  }

  async function handleClearHistory() {
    await deleteAllQuestions();
    setHistory([]);
    handleNewQuestion();
  }

  function handleEditMessage(text: string) {
    setQuestion(text);
    inputRef.current?.focus();
  }

  const idle = messages.length === 0;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Animated.View
          style={[
            styles.header,
            { borderColor: theme.border, backgroundColor: theme.paper, shadowColor: theme.ink },
            headerAnimatedStyle,
          ]}>
          <Pressable onPress={() => setPanelOpen(true)} hitSlop={12}>
            <Ionicons name="menu" size={22} color={theme.text} />
          </Pressable>
          <ThemedText type="header">Kwellix</ThemedText>
          <View style={{ width: 22 }} />
        </Animated.View>

        <KeyboardAvoidingView
          style={styles.stage}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 70 : 0}>
          {idle ? (
            <View style={styles.idleContent}>
              <View style={styles.hero}>
                <ThemedText type="title" style={styles.wordmark}>
                  Kwellix
                </ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.tagline}>
                  Ask once. Benefit from every attempt before you — good and bad.
                </ThemedText>
              </View>
              <TryAsking onSelect={handleEditMessage} />
            </View>
          ) : (
            <ChatThread
              messages={messages}
              onEdit={handleEditMessage}
              scrollY={scrollY}
              conversationBuckets={collectConversationBuckets(messages)}
              onBucketChange={handleBucketChange}
            />
          )}

          <Composer
            ref={inputRef}
            value={question}
            onChange={setQuestion}
            onSubmit={handleAsk}
            disabled={sending}
            category={category}
            onCategoryChange={setCategory}
          />
        </KeyboardAvoidingView>
      </SafeAreaView>

      <HistoryPanel
        visible={panelOpen}
        onClose={() => setPanelOpen(false)}
        historyItems={history}
        activeQuestionIds={activeQuestionIds}
        onSelectHistory={handleSelectHistory}
        onNewQuestion={handleNewQuestion}
        onToggleShareable={handleToggleShareable}
        onDeleteQuestion={handleDeleteQuestion}
        onClearHistory={handleClearHistory}
        userEmail={session.user.email ?? null}
        userName={typeof session.user.user_metadata.full_name === 'string' ? session.user.user_metadata.full_name : null}
        avatarUrl={typeof session.user.user_metadata.avatar_url === 'string' ? session.user.user_metadata.avatar_url : null}
      />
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
    paddingVertical: Spacing.three,
    borderBottomWidth: 1,
    zIndex: 1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
  },
  stage: {
    flex: 1,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
    gap: Spacing.three,
  },
  idleContent: { flex: 1, justifyContent: 'center', gap: Spacing.six },
  hero: { alignItems: 'center', gap: Spacing.two },
  wordmark: { letterSpacing: -1 },
  tagline: { textAlign: 'center', maxWidth: 300, fontSize: 18, lineHeight: 26 },
});
