import { THEMES, type ThemePalette } from '@nearslot/shared';
import { useAppStore } from '@/store/useAppStore';

export function useTheme(): ThemePalette {
  const themeId = useAppStore((s) => s.themeId);
  const appearance = useAppStore((s) => s.appearance);
  return THEMES[themeId][appearance];
}
