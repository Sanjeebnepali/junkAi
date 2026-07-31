import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { sendFeedback } from '@/lib/api';
import type { FeedbackAction } from '@/types/api';

interface FeedbackButtonsProps {
  questionId: string;
  answerId: string;
}

type CorrectionState = 'idle' | 'open' | 'pending' | 'success' | 'error';

export function FeedbackButtons({ questionId, answerId }: FeedbackButtonsProps) {
  const theme = useTheme();
  const [vote, setVote] = useState<'up' | 'down' | null>(null);
  const [votePending, setVotePending] = useState<'up' | 'down' | null>(null);
  const [correctionState, setCorrectionState] = useState<CorrectionState>('idle');
  const [correctionText, setCorrectionText] = useState('');

  async function handleVote(action: Extract<FeedbackAction, 'upvote' | 'downvote'>) {
    const nextVote = action === 'upvote' ? 'up' : 'down';
    setVotePending(nextVote);
    try {
      await sendFeedback({ questionId, answerId, action });
      setVote(nextVote);
      if (action === 'downvote') {
        setCorrectionState('open');
      }
    } catch {
      /* soft-fail, same as the web app - a vote that didn't register isn't worth interrupting the student over */
    }
    setVotePending(null);
  }

  async function handleSubmitCorrection() {
    const text = correctionText.trim();
    if (!text) return;

    setCorrectionState('pending');
    try {
      await sendFeedback({ questionId, answerId, action: 'correction', correctionText: text });
      setCorrectionState('success');
      setCorrectionText('');
    } catch {
      setCorrectionState('error');
    }
  }

  const showCorrectionForm =
    correctionState === 'open' || correctionState === 'pending' || correctionState === 'error';

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Pressable
          onPress={() => handleVote('upvote')}
          disabled={votePending !== null}
          style={[
            styles.voteBtn,
            { borderColor: vote === 'up' ? theme.ink : theme.border },
          ]}>
          <ThemedText>👍</ThemedText>
        </Pressable>
        <Pressable
          onPress={() => handleVote('downvote')}
          disabled={votePending !== null}
          style={[
            styles.voteBtn,
            { borderColor: vote === 'down' ? theme.ink : theme.border },
          ]}>
          <ThemedText>👎</ThemedText>
        </Pressable>
      </View>

      {showCorrectionForm && (
        <View style={styles.correctionBox}>
          <TextInput
            value={correctionText}
            onChangeText={setCorrectionText}
            placeholder="What should the answer have said?"
            placeholderTextColor={theme.textSecondary}
            multiline
            editable={correctionState !== 'pending'}
            style={[styles.correctionInput, { borderColor: theme.border, color: theme.text }]}
          />
          <View style={styles.row}>
            <Pressable
              onPress={handleSubmitCorrection}
              disabled={correctionState === 'pending' || correctionText.trim().length === 0}
              style={[styles.saveBtn, { backgroundColor: theme.ink }]}>
              <ThemedText type="small" style={{ color: theme.paper }}>
                {correctionState === 'pending' ? 'Saving...' : 'Save correction'}
              </ThemedText>
            </Pressable>
            {correctionState === 'error' && (
              <ThemedText type="small" themeColor="textSecondary">
                Couldn&apos;t save. Try again.
              </ThemedText>
            )}
          </View>
        </View>
      )}

      {correctionState === 'success' && (
        <ThemedText type="small" themeColor="textSecondary">
          ✓ Correction saved
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.one, alignItems: 'center' },
  voteBtn: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  correctionBox: { gap: Spacing.one },
  correctionInput: {
    borderWidth: 1,
    borderRadius: Spacing.one,
    padding: Spacing.two,
    fontSize: 13,
    minHeight: 48,
  },
  saveBtn: {
    borderRadius: 6,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
});
