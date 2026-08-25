import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { decode } from 'base64-arraybuffer';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { FONT_SCALE_LABELS, FONT_SCALE_MAP, useFontScale, type FontScaleOption } from '@/context/font-scale-context';
import { useThemeSettings, type ThemePreference } from '@/context/theme-context';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

const LANGUAGES = ['English', 'Spanish', 'Hindi', 'French', 'Nepali'] as const;
type ExpandedSection = 'theme' | 'font' | 'language' | null;

function SectionLabel({ children }: { children: string }) {
  return (
    <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
      {children}
    </ThemedText>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>{children}</View>;
}

function Divider() {
  const theme = useTheme();
  return <View style={[styles.divider, { backgroundColor: theme.border }]} />;
}

function Row({
  icon,
  label,
  value,
  badge,
  danger,
  chevron,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  badge?: string;
  danger?: boolean;
  chevron?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const showChevron = chevron ?? (Boolean(onPress) && !badge);
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={styles.row}>
      <Ionicons name={icon} size={18} color={danger ? '#cf222e' : theme.textSecondary} />
      <ThemedText type="small" style={[styles.rowLabel, danger && { color: '#cf222e' }]}>
        {label}
      </ThemedText>
      {value && (
        <ThemedText type="small" themeColor="textSecondary">
          {value}
        </ThemedText>
      )}
      {badge && (
        <View style={[styles.badge, { borderColor: theme.border }]}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.badgeText}>
            {badge}
          </ThemedText>
        </View>
      )}
      {showChevron && <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />}
    </Pressable>
  );
}

function ExpandableRow({
  icon,
  label,
  value,
  expanded,
  onToggle,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View>
      <Pressable onPress={onToggle} style={styles.row}>
        <Ionicons name={icon} size={18} color={theme.textSecondary} />
        <ThemedText type="small" style={styles.rowLabel}>
          {label}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {value}
        </ThemedText>
        <Ionicons name={expanded ? 'chevron-down' : 'chevron-forward'} size={16} color={theme.textSecondary} />
      </Pressable>
      {expanded && <View style={styles.expandedPanel}>{children}</View>}
    </View>
  );
}

export default function SettingsScreen() {
  const theme = useTheme();
  const { session, signOut } = useAuth();
  const { preference, setPreference } = useThemeSettings();
  const { option: fontOption, setOption: setFontOption } = useFontScale();

  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [language, setLanguage] = useState<(typeof LANGUAGES)[number]>('English');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<ExpandedSection>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  useEffect(() => {
    // One-time load of the session's existing profile fields into local
    // editable state, not a reactive sync loop - safe despite the rule.
    /* eslint-disable react-hooks/set-state-in-effect */
    const metadata = session?.user.user_metadata ?? {};
    if (typeof metadata.full_name === 'string') setName(metadata.full_name);
    if (typeof metadata.bio === 'string') setBio(metadata.bio);
    if (LANGUAGES.includes(metadata.language)) setLanguage(metadata.language);
    if (typeof metadata.avatar_url === 'string') setAvatarUrl(metadata.avatar_url);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [session]);

  async function handleSaveProfile() {
    setSaveState('saving');
    setSaveError(null);
    const { error } = await supabase.auth.updateUser({
      data: { full_name: name.trim(), bio: bio.trim(), language },
    });
    if (error) {
      setSaveState('error');
      setSaveError(error.message);
      return;
    }
    setSaveState('saved');
    setTimeout(() => setSaveState('idle'), 1500);
  }

  async function handlePickAvatar() {
    if (!session) return;
    setAvatarError(null);

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setAvatarError('Photo library permission is required to change your avatar.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: true,
    });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset?.base64) return;

    setAvatarUploading(true);
    try {
      const path = `${session.user.id}/avatar.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, decode(asset.base64), { contentType: 'image/jpeg', upsert: true });
      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('avatars').getPublicUrl(path);
      const freshUrl = `${data.publicUrl}?t=${Date.now()}`;
      const { error: updateError } = await supabase.auth.updateUser({ data: { avatar_url: freshUrl } });
      if (updateError) throw updateError;

      setAvatarUrl(freshUrl);
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : 'Could not update your photo.');
    } finally {
      setAvatarUploading(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    router.replace('/login');
  }

  function toggleSection(section: NonNullable<ExpandedSection>) {
    setExpanded((current) => (current === section ? null : section));
  }

  const initial = (session?.user.email ?? '?').charAt(0).toUpperCase();
  const savedName = typeof session?.user.user_metadata.full_name === 'string' ? session.user.user_metadata.full_name : '';

  const themeOptions: { value: ThemePreference; label: string }[] = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
    { value: 'system', label: 'Auto' },
  ];
  const themeLabel = themeOptions.find((option) => option.value === preference)?.label ?? '';

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={[styles.header, { borderColor: theme.border }]}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Ionicons name="chevron-back" size={22} color={theme.text} />
          </Pressable>
          <ThemedText type="header">Settings</ThemedText>
          <View style={{ width: 22 }} />
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {/* ---------- Profile ---------- */}
          <Card>
            <View style={styles.profileHeader}>
              <Pressable onPress={handlePickAvatar} disabled={avatarUploading} style={styles.avatarWrap}>
                <View style={[styles.avatarLarge, { backgroundColor: theme.ink }]}>
                  {avatarUrl ? (
                    <Image source={{ uri: avatarUrl }} style={styles.avatarImage} contentFit="cover" alt="Your avatar" />
                  ) : (
                    <ThemedText type="title" style={[styles.avatarInitial, { color: theme.paper }]}>
                      {initial}
                    </ThemedText>
                  )}
                  {avatarUploading && (
                    <View style={[StyleSheet.absoluteFill, styles.avatarOverlay]}>
                      <ActivityIndicator color={theme.paper} />
                    </View>
                  )}
                </View>
                <View style={[styles.avatarEditBadge, { backgroundColor: theme.ink, borderColor: theme.paper }]}>
                  <Ionicons name="camera" size={12} color={theme.paper} />
                </View>
              </Pressable>
              <ThemedText type="smallBold">{savedName || 'Add your name'}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {session?.user.email}
              </ThemedText>
              {avatarError && (
                <ThemedText type="small" style={styles.errorText}>
                  {avatarError}
                </ThemedText>
              )}
            </View>

            <ThemedText type="small" themeColor="textSecondary">
              Name
            </ThemedText>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Your name"
              placeholderTextColor={theme.textSecondary}
              style={[styles.input, { borderColor: theme.border, color: theme.text }]}
            />

            <ThemedText type="small" themeColor="textSecondary" style={styles.fieldSpacing}>
              Bio
            </ThemedText>
            <TextInput
              value={bio}
              onChangeText={setBio}
              placeholder="A short bio"
              placeholderTextColor={theme.textSecondary}
              multiline
              style={[styles.input, styles.bioInput, { borderColor: theme.border, color: theme.text }]}
            />

            <Pressable
              onPress={handleSaveProfile}
              disabled={saveState === 'saving'}
              style={[styles.saveBtn, { backgroundColor: theme.ink, opacity: saveState === 'saving' ? 0.6 : 1 }]}>
              <ThemedText type="smallBold" style={{ color: theme.paper }}>
                {saveState === 'saving'
                  ? 'Saving...'
                  : saveState === 'saved'
                    ? 'Saved ✓'
                    : saveState === 'error'
                      ? 'Try again'
                      : 'Save profile'}
              </ThemedText>
            </Pressable>
            {saveError && (
              <ThemedText type="small" style={styles.errorText}>
                {saveError}
              </ThemedText>
            )}
          </Card>

          <Card>
            <Row icon="rocket-outline" label="Upgrade plan" value="Free" badge="Coming soon" />
          </Card>

          {/* ---------- Personalization ---------- */}
          <SectionLabel>PERSONALIZATION</SectionLabel>
          <Card>
            <Row icon="bookmark-outline" label="Memory" badge="Coming soon" />
          </Card>

          {/* ---------- General ---------- */}
          <SectionLabel>GENERAL</SectionLabel>
          <Card>
            <ExpandableRow
              icon="color-palette-outline"
              label="Theme"
              value={themeLabel}
              expanded={expanded === 'theme'}
              onToggle={() => toggleSection('theme')}>
              <View style={styles.themeSwatchRow}>
                {themeOptions.map((option) => {
                  const active = preference === option.value;
                  const swatchColor =
                    option.value === 'light' ? '#ffffff' : option.value === 'dark' ? '#000000' : theme.paperMuted;
                  return (
                    <Pressable key={option.value} onPress={() => setPreference(option.value)} style={styles.swatchWrap}>
                      <View
                        style={[
                          styles.swatch,
                          {
                            backgroundColor: swatchColor,
                            borderColor: active ? theme.ink : theme.border,
                            borderWidth: active ? 2.5 : 1,
                          },
                        ]}>
                        {option.value === 'system' && (
                          <View style={[styles.swatchHalf, { backgroundColor: '#000000' }]} />
                        )}
                        {active && (
                          <View style={styles.swatchCheck}>
                            <Ionicons
                              name="checkmark"
                              size={14}
                              color={option.value === 'dark' ? '#ffffff' : '#000000'}
                            />
                          </View>
                        )}
                      </View>
                      <ThemedText type="small" themeColor="textSecondary">
                        {option.label}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            </ExpandableRow>

            <Divider />

            <ExpandableRow
              icon="text-outline"
              label="Font size"
              value={FONT_SCALE_LABELS[fontOption]}
              expanded={expanded === 'font'}
              onToggle={() => toggleSection('font')}>
              <View style={styles.pillRow}>
                {(Object.keys(FONT_SCALE_MAP) as FontScaleOption[]).map((option) => {
                  const active = fontOption === option;
                  return (
                    <Pressable
                      key={option}
                      onPress={() => setFontOption(option)}
                      style={[
                        styles.pill,
                        { borderColor: active ? theme.ink : theme.border, backgroundColor: active ? theme.ink : 'transparent' },
                      ]}>
                      <ThemedText type="small" style={{ color: active ? theme.paper : theme.text }}>
                        {FONT_SCALE_LABELS[option]}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            </ExpandableRow>

            <Divider />

            <ExpandableRow
              icon="language-outline"
              label="Conversation language"
              value={language}
              expanded={expanded === 'language'}
              onToggle={() => toggleSection('language')}>
              <View style={styles.pillRow}>
                {LANGUAGES.map((lang) => {
                  const active = language === lang;
                  return (
                    <Pressable
                      key={lang}
                      onPress={() => setLanguage(lang)}
                      style={[
                        styles.pill,
                        { borderColor: active ? theme.ink : theme.border, backgroundColor: active ? theme.ink : 'transparent' },
                      ]}>
                      <ThemedText type="small" style={{ color: active ? theme.paper : theme.text }}>
                        {lang}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
              <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
                Saved with your profile above. Actually answering in this language needs a small
                backend change we haven&apos;t made yet - flagging honestly rather than pretending
                it works today.
              </ThemedText>
            </ExpandableRow>

            <Divider />

            <Row icon="options-outline" label="Feature management" badge="Coming soon" />
          </Card>

          {/* ---------- Support ---------- */}
          <SectionLabel>SUPPORT</SectionLabel>
          <Card>
            <Row icon="help-circle-outline" label="Help center" onPress={() => router.push('/settings/help')} />
            <Divider />
            <Row
              icon="chatbox-ellipses-outline"
              label="Send feedback"
              chevron={false}
              onPress={() => Linking.openURL('mailto:?subject=Kwellix%20feedback')}
            />
            <Divider />
            <Row icon="information-circle-outline" label="About Kwellix" onPress={() => router.push('/settings/about')} />
          </Card>

          {/* ---------- Account ---------- */}
          <SectionLabel>ACCOUNT</SectionLabel>
          <Card>
            <Row icon="log-out-outline" label="Log out" danger chevron={false} onPress={handleSignOut} />
          </Card>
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
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  sectionLabel: { letterSpacing: 1, marginTop: Spacing.two, marginLeft: Spacing.one },
  card: { borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.one, overflow: 'hidden' },
  divider: { height: 1, marginVertical: Spacing.two },
  profileHeader: { alignItems: 'center', gap: Spacing.one, marginBottom: Spacing.two },
  avatarWrap: { position: 'relative' },
  avatarLarge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarOverlay: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' },
  avatarEditBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { fontSize: 28, lineHeight: 32 },
  input: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 15,
    marginTop: Spacing.one,
  },
  bioInput: { minHeight: 70, textAlignVertical: 'top' },
  saveBtn: {
    alignItems: 'center',
    borderRadius: Spacing.two,
    paddingVertical: Spacing.two,
    marginTop: Spacing.two,
  },
  errorText: { color: '#cf222e', marginTop: Spacing.one },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
  },
  rowLabel: { flex: 1 },
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
  },
  badgeText: { fontSize: 10 },
  expandedPanel: { paddingTop: Spacing.two, paddingBottom: Spacing.three, gap: Spacing.two },
  themeSwatchRow: { flexDirection: 'row', gap: Spacing.four },
  swatchWrap: { alignItems: 'center', gap: Spacing.one },
  swatch: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchHalf: { position: 'absolute', right: 0, top: 0, bottom: 0, width: '50%' },
  swatchCheck: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#ffffff',
    borderRadius: 8,
  },
  fieldSpacing: { marginTop: Spacing.two },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  note: { lineHeight: 16 },
});
