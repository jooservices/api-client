import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHUNK_CHARS, loadRest, sliceEnd, type SliceSink } from './chunked-text.js';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const sinkOf = (initial: string): SliceSink & { readonly value: () => string } => {
  let held = initial;
  return {
    get length() {
      return held.length;
    },
    append: (slice) => {
      held += slice;
    },
    value: () => held,
  };
};

describe('slices', () => {
  it('Given a short text, when sliced, then the first slice is all of it', () => {
    expect(sliceEnd('abc\ndef', 0)).toBe(7);
  });

  it('Given a long text, when sliced, then a slice ends after the first line break past a full chunk', () => {
    const line = `${'x'.repeat(99)}\n`;
    const text = line.repeat(Math.ceil((CHUNK_CHARS * 2.5) / 100));
    const first = sliceEnd(text, 0);
    expect(first).toBeGreaterThanOrEqual(CHUNK_CHARS);
    expect(first).toBeLessThan(CHUNK_CHARS + 101);
    expect(text[first - 1]).toBe('\n');
  });

  it('Given a long text without line breaks, when sliced, then it is one slice', () => {
    expect(sliceEnd('y'.repeat(CHUNK_CHARS * 2), 0)).toBe(CHUNK_CHARS * 2);
  });
});

describe('loading the rest', () => {
  const text = `${'z'.repeat(99)}\n`.repeat(Math.ceil((CHUNK_CHARS * 3.2) / 100));

  it('Given the first slice in the sink, when the rest loads, then it arrives one slice per tick with progress until it is whole', () => {
    const sink = sinkOf(text.slice(0, sliceEnd(text, 0)));
    const progress: number[] = [];
    loadRest(text, sink, (loaded) => progress.push(loaded));
    expect(sink.value().length).toBeLessThan(text.length);
    vi.runAllTimers();
    expect(sink.value()).toBe(text);
    expect(progress.length).toBeGreaterThanOrEqual(3);
    expect(progress.at(-1)).toBe(text.length);
  });

  it('Given a sink that already holds everything, when the rest loads, then nothing happens', () => {
    const sink = sinkOf(text);
    const progress = vi.fn();
    loadRest(text, sink, progress);
    vi.runAllTimers();
    expect(progress).not.toHaveBeenCalled();
  });

  it('Given loading in progress, when it is stopped, then no further slice arrives', () => {
    const sink = sinkOf(text.slice(0, sliceEnd(text, 0)));
    const stop = loadRest(text, sink, () => undefined);
    vi.advanceTimersByTime(1);
    const held = sink.value().length;
    stop();
    vi.runAllTimers();
    expect(sink.value().length).toBe(held);
  });
});
