import type { ReactNode } from 'react';
import { useI18n } from './i18n.js';

/** The hue (0 to 359) of a tag: the same text always gets the same colour, whatever its case. */
export function tagHue(tag: string): number {
  const lower = tag.toLowerCase();
  let hash = 0;
  for (let index = 0; index < lower.length; index += 1) hash = (hash * 31 + lower.charCodeAt(index)) % 360;
  return hash;
}

export interface TagChipProps {
  readonly tag: string;
  /** Shows a remove button when given. */
  readonly onRemove?: (() => void) | undefined;
}

/** A coloured tag; the colour comes from the text of the tag. */
export function TagChip({ tag, onRemove }: TagChipProps): ReactNode {
  const { t } = useI18n();
  const hue = tagHue(tag);
  return (
    <span
      data-tag={tag}
      data-hue={hue}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 'var(--space-1)',
        padding: '0 var(--space-2)',
        borderRadius: 10,
        fontSize: 11,
        background: `hsl(${String(hue)} 70% 88%)`,
        color: `hsl(${String(hue)} 60% 22%)`,
        border: `1px solid hsl(${String(hue)} 50% 60%)`,
      }}
    >
      {tag}
      {onRemove === undefined ? null : (
        <button type="button" aria-label={t('tags.remove', { tag })} onClick={onRemove}>
          ×
        </button>
      )}
    </span>
  );
}
