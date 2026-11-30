/** True on macOS, where Cmd is the main modifier and Option and Control have their own meaning. */
export function isMac(platform: string = navigator.platform): boolean {
  return platform.toLowerCase().startsWith('mac');
}
