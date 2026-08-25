import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type FontScaleOption = 'small' | 'default' | 'large' | 'xlarge';

const STORAGE_KEY = 'kwellix:font-scale';

export const FONT_SCALE_MAP: Record<FontScaleOption, number> = {
  small: 0.9,
  default: 1,
  large: 1.15,
  xlarge: 1.3,
};

export const FONT_SCALE_LABELS: Record<FontScaleOption, string> = {
  small: 'Small',
  default: 'Default',
  large: 'Large',
  xlarge: 'Extra large',
};

interface FontScaleValue {
  option: FontScaleOption;
  scale: number;
  setOption: (option: FontScaleOption) => void;
}

const FontScaleContext = createContext<FontScaleValue | null>(null);

export function FontScaleProvider({ children }: { children: ReactNode }) {
  const [option, setOptionState] = useState<FontScaleOption>('default');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
      if (stored && stored in FONT_SCALE_MAP) {
        setOptionState(stored as FontScaleOption);
      }
    });
  }, []);

  function setOption(next: FontScaleOption) {
    setOptionState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {
      /* preference just won't persist across restarts - not worth surfacing */
    });
  }

  return (
    <FontScaleContext.Provider value={{ option, scale: FONT_SCALE_MAP[option], setOption }}>
      {children}
    </FontScaleContext.Provider>
  );
}

export function useFontScale() {
  const ctx = useContext(FontScaleContext);
  if (!ctx) {
    throw new Error('useFontScale must be used within FontScaleProvider');
  }
  return ctx;
}
