// jsdom has no matchMedia: a controllable one, so components that react to the window width can be tested.
const listeners = new Set<(event: MediaQueryListEvent) => void>();
let matches = false;

export function setCompactViewport(value: boolean): void {
  matches = value;
  for (const listener of listeners) listener({ matches } as MediaQueryListEvent);
}

if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string): MediaQueryList =>
      ({
        media: query,
        get matches() {
          return matches;
        },
        addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
        removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) =>
          listeners.delete(listener),
      }) as unknown as MediaQueryList,
  });
}

// jsdom has no layout; CodeMirror measures text through these two methods of a Range.
if (typeof Range !== 'undefined') {
  const rect: DOMRect = { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) };
  Range.prototype.getBoundingClientRect = () => rect;
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
}
