export interface JournalTimer {
  set(action: () => void, delayMs: number): unknown;
  clear(handle: unknown): void;
}

export const JOURNAL_INTERVAL_MS = 3000;

/**
 * Persists the unsaved drafts of a profile often enough to survive a crash without writing on every keystroke: the
 * newest snapshot is written at most once per interval while it keeps changing, and at once when the window loses the
 * focus or closes (`flush`).
 */
export class DraftJournal {
  private latest: string | undefined;
  private handle: unknown;

  public constructor(
    private readonly write: (snapshot: string) => void,
    private readonly timer: JournalTimer,
    private readonly intervalMs: number = JOURNAL_INTERVAL_MS,
  ) {}

  /** The newest snapshot of the drafts; it is written within one interval. */
  public record(snapshot: string): void {
    this.latest = snapshot;
    if (this.handle === undefined) {
      this.handle = this.timer.set(() => {
        this.handle = undefined;
        this.flush();
      }, this.intervalMs);
    }
  }

  /** Writes the newest snapshot now if it has not been written yet. */
  public flush(): void {
    if (this.handle !== undefined) {
      this.timer.clear(this.handle);
      this.handle = undefined;
    }
    const snapshot = this.latest;
    if (snapshot === undefined) return;
    this.latest = undefined;
    this.write(snapshot);
  }

  /** Drops what is pending without writing it (the profile signed out or locked). */
  public discard(): void {
    if (this.handle !== undefined) this.timer.clear(this.handle);
    this.handle = undefined;
    this.latest = undefined;
  }
}
