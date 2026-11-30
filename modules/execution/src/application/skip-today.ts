/** The calendar day of an instant in local time, as `YYYY-MM-DD`. */
function dayOf(now: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** "Do not ask again for this request today": the answer holds until the local midnight, then the question returns. */
export class SkipToday {
  private readonly days = new Map<string, string>();

  public skip(requestKey: string, now: Date): void {
    this.days.set(requestKey, dayOf(now));
  }

  public isSkipped(requestKey: string, now: Date): boolean {
    return this.days.get(requestKey) === dayOf(now);
  }
}
