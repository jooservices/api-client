import type { ContentSummary, GuestDataMover } from './ports.js';

/**
 * The number of items a guest would lose: every collection, folder, request, element and header preset. Documents are
 * not counted: every new workspace starts with a README that the user did not write, so counting documents would show
 * work that was never done.
 */
export function unsavedItemCount(summary: ContentSummary): number {
  return summary.collections + summary.folders + summary.requests + summary.elements + summary.headerPresets;
}

/** How much work a guest session holds, for the chip in the header ("Guest · N unsaved items"). */
export class UnsavedItemsQuery {
  public constructor(private readonly mover: Pick<GuestDataMover, 'summarize'>) {}

  public count(guestId: string): number {
    return unsavedItemCount(this.mover.summarize(guestId));
  }
}
