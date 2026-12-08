import { nativeTheme } from 'electron';

/** How the operating system looks now; the theme follows it while "Sync with system" is on. */
export function appearance(): 'light' | 'dark' {
  return nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
}
