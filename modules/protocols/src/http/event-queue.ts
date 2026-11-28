/**
 * A queue between a callback API and an async iterator. `onDrain` fires when the consumer has caught up so the
 * producer (a socket) can be paused while the queue is full: memory stays bounded.
 */
export class EventQueue<T> implements AsyncIterable<T> {
  private readonly items: T[] = [];
  private waiting: ((result: IteratorResult<T>) => void) | undefined;
  private closed = false;
  public onDrain: () => void = () => undefined;

  public get size(): number {
    return this.items.length;
  }

  public push(item: T): void {
    if (this.closed) return;
    if (this.waiting === undefined) {
      this.items.push(item);
      return;
    }
    const resolve = this.waiting;
    this.waiting = undefined;
    resolve({ value: item, done: false });
  }

  public close(): void {
    this.closed = true;
    if (this.waiting === undefined) return;
    const resolve = this.waiting;
    this.waiting = undefined;
    resolve({ value: undefined, done: true });
  }

  public [Symbol.asyncIterator](): AsyncIterator<T> {
    return {
      next: () => this.next(),
    };
  }

  private next(): Promise<IteratorResult<T>> {
    const item = this.items.shift();
    if (item !== undefined) {
      if (this.items.length === 0) this.onDrain();
      return Promise.resolve({ value: item, done: false });
    }
    if (this.closed) return Promise.resolve({ value: undefined, done: true });
    return new Promise((resolve) => {
      this.waiting = resolve;
    });
  }
}
