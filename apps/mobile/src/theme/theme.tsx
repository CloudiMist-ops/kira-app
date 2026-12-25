import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_THEME, themeSchema, type ThemeSettings } from '@olw/core';
import { File, Paths } from 'expo-file-system';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { buildColors, type Colors } from './palettes';

type Theme = {
  colors: Colors;
  settings: ThemeSettings;
  wallpaper: string | null;
  /** Applies and remembers on this phone. The Theme Studio also saves the settings to the account. */
  apply: (settings: ThemeSettings) => void;
  setWallpaper: (pickedUri: string | null) => Promise<void>;
};
const Context = createContext<Theme | null>(null);
const KEY = 'theme';
const WALLPAPER_KEY = 'wallpaper';

/** iOS moves the app's folder on every update, so only the file name is remembered. */
const locate = (name: string) => (Platform.OS === 'web' ? name : new File(Paths.document, name).uri);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(DEFAULT_THEME);
  const [wallpaper, setWallpaperUri] = useState<string | null>(null);
  const system = useColorScheme();

  useEffect(() => {
    AsyncStorage.multiGet([KEY, WALLPAPER_KEY]).then(([theme, paper]) => {
      const parsed = themeSchema.safeParse(JSON.parse(theme?.[1] ?? '{}'));
      if (parsed.success) setSettings(parsed.data);
      if (paper?.[1]) setWallpaperUri(locate(paper[1]));
    }).catch(() => {}); // a damaged setting must never stop the app; the default theme is used
  }, []);

  // Tells the browser which language is on screen, so it does not translate parts of the page by itself.
  useEffect(() => { if (Platform.OS === 'web') document.documentElement.lang = settings.lang; }, [settings.lang]);

  const value = useMemo<Theme>(() => ({
    settings,
    wallpaper,
    colors: buildColors(settings, settings.mode === 'system' ? system === 'dark' : settings.mode === 'dark'),
    apply(next) {
      setSettings(next);
      void AsyncStorage.setItem(KEY, JSON.stringify(next));
    },
    async setWallpaper(picked) {
      const old = await AsyncStorage.getItem(WALLPAPER_KEY);
      if (picked === null) await AsyncStorage.removeItem(WALLPAPER_KEY);
      else if (Platform.OS === 'web') await AsyncStorage.setItem(WALLPAPER_KEY, picked);
      else {
        const name = `wallpaper-${Date.now()}.jpg`;
        await new File(picked).copy(new File(Paths.document, name));
        await AsyncStorage.setItem(WALLPAPER_KEY, name);
      }
      if (old && Platform.OS !== 'web') {
        const file = new File(Paths.document, old);
        if (file.exists) file.delete();
      }
      const saved = await AsyncStorage.getItem(WALLPAPER_KEY);
      setWallpaperUri(saved ? locate(saved) : null);
    },
  }), [settings, wallpaper, system]);

  return <Context value={value}>{children}</Context>;
}

export function useTheme() {
  const value = use(Context);
  if (!value) throw new Error('ThemeProvider is missing');
  return value;
}
