/** A large text is given to the editor in slices of about this many characters so no single frame is blocked. */
export const CHUNK_CHARS = 512 * 1024;

/** The end of the slice that starts at `from`: the next line break after a full chunk, or the end of the text. */
export function sliceEnd(text: string, from: number): number {
  const lineBreak = text.indexOf('\n', from + CHUNK_CHARS);
  return lineBreak === -1 ? text.length : lineBreak + 1;
}

/** What receives the slices: the length it holds and a way to add the next one. */
export interface SliceSink {
  readonly length: number;
  append(slice: string): void;
}

/**
 * Appends the rest of `text` after the part the sink already holds, one slice per timer tick, and reports how much is
 * loaded after each slice. Returns the function that stops the loading.
 */
export function loadRest(text: string, sink: SliceSink, onProgress: (loaded: number) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const step = (): void => {
    const from = sink.length;
    const to = sliceEnd(text, from);
    sink.append(text.slice(from, to));
    onProgress(to);
    if (to < text.length) timer = setTimeout(step, 0);
  };
  if (sink.length < text.length) timer = setTimeout(step, 0);
  return () => {
    clearTimeout(timer);
  };
}
