import { Platform, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor } from '@/constants/theme';
import { useFontScale } from '@/context/font-scale-context';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'header' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

interface BaseSize {
  fontSize: number;
  lineHeight?: number;
  fontWeight?: '500' | '600' | '700';
}

// Base (unscaled) sizes - the actual rendered size is base * the user's
// font-scale preference (Settings > Appearance), not a fixed value, per
// the "let me pick the exact size" request.
const BASE_SIZES: Record<NonNullable<ThemedTextProps['type']>, BaseSize> = {
  small: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  smallBold: { fontSize: 14, lineHeight: 20, fontWeight: '700' },
  header: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  default: { fontSize: 16, lineHeight: 24, fontWeight: '500' },
  title: { fontSize: 56, lineHeight: 60, fontWeight: '600' },
  subtitle: { fontSize: 32, lineHeight: 44, fontWeight: '600' },
  link: { fontSize: 14, lineHeight: 30 },
  linkPrimary: { fontSize: 14, lineHeight: 30 },
  code: { fontSize: 12 },
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const { scale } = useFontScale();
  const base = BASE_SIZES[type];

  return (
    <Text
      style={[
        { color: theme[themeColor ?? 'text'] },
        {
          fontSize: base.fontSize * scale,
          lineHeight: base.lineHeight ? base.lineHeight * scale : undefined,
          fontWeight: base.fontWeight,
        },
        type === 'linkPrimary' && { color: '#3c87f7' },
        type === 'code' && {
          fontFamily: Fonts.mono,
          fontWeight: Platform.select({ android: '700' as const }) ?? '500',
        },
        style,
      ]}
      {...rest}
    />
  );
}
