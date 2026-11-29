/** A buffer of the last `capacity` items; the oldest is dropped when it is full and the drops are counted. */
export class BoundedBuffer<T> {
  private items: T[] = [];
  private lost = 0;

  public constructor(private readonly capacity: number) {}

  public add(item: T): void {
    this.items.push(item);
    if (this.items.length > this.capacity) {
      this.items.shift();
      this.lost += 1;
    }
  }

  public all(): readonly T[] {
    return this.items;
  }

  /** How many items were dropped to stay within the capacity since the buffer was created or cleared. */
  public get dropped(): number {
    return this.lost;
  }

  public clear(): void {
    this.items = [];
    this.lost = 0;
  }
}
