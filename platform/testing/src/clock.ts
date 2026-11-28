/** A clock the test moves by hand. */
export class FakeClock {
  private current: number;

  public constructor(start = '2026-01-01T00:00:00.000Z') {
    this.current = Date.parse(start);
  }

  public now = (): Date => new Date(this.current);

  public advance(ms: number): void {
    this.current += ms;
  }
}
