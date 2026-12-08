import { useEffect, type ReactNode } from 'react';

/** The themes of the application; every one defines every colour token in tokens.css. */
export const THEMES = [
  { id: 'light', scheme: 'light' },
  { id: 'light-contrast', scheme: 'light' },
  { id: 'dark', scheme: 'dark' },
  { id: 'dark-contrast', scheme: 'dark' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

/** How the operating system looks right now. */
export type Appearance = 'light' | 'dark';

/** What the user chose in Settings > Themes. */
export interface ThemeChoice {
  /** Follow the operating system between the light and the dark theme. */
  readonly sync: boolean;
  readonly light: string;
  readonly dark: string;
  /** The one theme used when the sync is off. */
  readonly fixed: string;
}

export function isThemeId(value: string): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

/** The theme to show: the light or dark choice by the system appearance, or the fixed theme. An unknown name falls back to the plain theme of the appearance. */
export function resolveTheme(choice: ThemeChoice, appearance: Appearance): ThemeId {
  const wanted = choice.sync ? choice[appearance] : choice.fixed;
  return isThemeId(wanted) ? wanted : appearance;
}

/** Puts the theme on the root element, where tokens.css reads it, so a change applies at once. */
export function ThemeProvider({
  theme,
  children,
}: {
  readonly theme: ThemeId;
  readonly children: ReactNode;
}): ReactNode {
  useEffect(() => {
    document.documentElement.dataset['theme'] = theme;
  }, [theme]);
  return children;
}
