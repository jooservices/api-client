export interface LayoutSizes {
  readonly leftSidebar: number;
  readonly rightRail: number;
}

export const defaultSizes: LayoutSizes = { leftSidebar: 280, rightRail: 48 };

export const LIMITS = { leftSidebar: { min: 160, max: 560 }, rightRail: { min: 40, max: 320 } } as const;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** A new size after a drag or a key press, kept inside the limits of the pane. */
export function resize(sizes: LayoutSizes, pane: keyof LayoutSizes, delta: number): LayoutSizes {
  const { min, max } = LIMITS[pane];
  return { ...sizes, [pane]: clamp(sizes[pane] + delta, min, max) };
}
