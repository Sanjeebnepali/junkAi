/**
 * Kwellix's palette, mirrored from the web app's globals.css
 * (--color-paper/--color-ink/etc). Keeps the template's original key names
 * (text/background/backgroundElement/textSecondary) since ThemedView/
 * ThemedText already consume exactly those, and adds paper/ink/border as
 * more explicit aliases for Kwellix-specific components.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#f2f2f2',
    backgroundSelected: '#d4d4d4',
    textSecondary: '#6b6b6b',
    paper: '#ffffff',
    paperMuted: '#f2f2f2',
    ink: '#000000',
    inkFaint: '#6b6b6b',
    border: '#d4d4d4',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#141414',
    backgroundSelected: '#3a3a3a',
    textSecondary: '#8a8a8a',
    paper: '#000000',
    paperMuted: '#141414',
    ink: '#ffffff',
    inkFaint: '#8a8a8a',
    border: '#3a3a3a',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomInset = Platform.select({ ios: 24, android: 16 }) ?? 0;
export const MaxContentWidth = 720;
