import { describe, expect, it } from 'vitest';
import {
  DraftJournal,
  JOURNAL_INTERVAL_MS,
  SAVED_REQUEST_VERSION,
  newHttpRequest,
  parseSavedRequest,
  serializeRequest,
  updateRequestDraft,
  withUrl,
  type JournalTimer,
} from './index.js';

describe('saved request text', () => {
  it('Given a request, when it is serialized and parsed, then it comes back the same and marked saved', () => {
    const request = withUrl(newHttpRequest(), 'https://example.com/a?x=1');
    const parsed = parseSavedRequest(serializeRequest(request));
    expect(parsed).toEqual({ ...request, saved: true });
  });

  it('Given a request with an authorization draft, when it is serialized, then no secret is written into the text', () => {
    const request = updateRequestDraft(newHttpRequest(), {
      kind: 'auth',
      auth: { type: 'bearer', fields: { token: 'top-secret' } },
    });
    expect(request.auth).toEqual({ type: 'bearer', fields: { token: 'top-secret' } });
    const text = serializeRequest(request);
    expect(text).not.toContain('top-secret');
    expect(parseSavedRequest(text)).not.toHaveProperty('auth');
  });

  it('Given an older text that lacks later fields, when parsed, then those fields take their defaults', () => {
    const text = JSON.stringify({ version: SAVED_REQUEST_VERSION, request: { method: 'PUT', url: 'https://x.test' } });
    expect(parseSavedRequest(text)).toMatchObject({ method: 'PUT', url: 'https://x.test', headers: [], saved: true });
  });

  it('Given text that is not a saved request, when parsed, then nothing is returned', () => {
    for (const bad of [
      'not json',
      'null',
      '[]',
      '{"version":2,"request":{}}',
      '{"version":1}',
      '{"version":1,"request":5}',
      '{"version":1,"request":{"method":1,"url":"u"}}',
      '{"version":1,"request":{"method":"GET","url":null}}',
    ]) {
      expect(parseSavedRequest(bad)).toBeUndefined();
    }
  });
});

class FakeTimer implements JournalTimer {
  public readonly pending = new Map<number, () => void>();
  public delays: number[] = [];
  private next = 1;

  public set(action: () => void, delayMs: number): unknown {
    this.delays.push(delayMs);
    const handle = this.next++;
    this.pending.set(handle, action);
    return handle;
  }

  public clear(handle: unknown): void {
    this.pending.delete(handle as number);
  }

  public fire(): void {
    for (const [handle, action] of [...this.pending]) {
      this.pending.delete(handle);
      action();
    }
  }
}

describe('draft journal', () => {
  const make = (): { journal: DraftJournal; timer: FakeTimer; written: string[] } => {
    const timer = new FakeTimer();
    const written: string[] = [];
    return {
      journal: new DraftJournal((snapshot) => written.push(snapshot), timer),
      timer,
      written,
    };
  };

  it('Given edits in a burst, when the interval passes, then only the newest snapshot is written, once', () => {
    const { journal, timer, written } = make();
    journal.record('a');
    journal.record('b');
    journal.record('c');
    expect(written).toEqual([]);
    expect(timer.delays).toEqual([JOURNAL_INTERVAL_MS]);
    timer.fire();
    expect(written).toEqual(['c']);
  });

  it('Given a write, when more edits follow, then a new interval starts', () => {
    const { journal, timer, written } = make();
    journal.record('a');
    timer.fire();
    journal.record('b');
    timer.fire();
    expect(written).toEqual(['a', 'b']);
  });

  it('Given a pending snapshot, when the window loses the focus, then it is written at once and the timer is cleared', () => {
    const { journal, timer, written } = make();
    journal.record('a');
    journal.flush();
    expect(written).toEqual(['a']);
    expect(timer.pending.size).toBe(0);
    journal.flush();
    expect(written).toEqual(['a']);
  });

  it('Given a pending snapshot, when the journal is discarded, then nothing is written', () => {
    const { journal, timer, written } = make();
    journal.record('a');
    journal.discard();
    timer.fire();
    journal.flush();
    journal.discard();
    expect(written).toEqual([]);
  });

  it('Given an interval, when set explicitly, then that delay is used', () => {
    const timer = new FakeTimer();
    new DraftJournal(() => undefined, timer, 50).record('a');
    expect(timer.delays).toEqual([50]);
  });
});
