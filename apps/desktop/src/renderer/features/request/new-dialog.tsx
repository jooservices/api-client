import { NEW_ITEMS, type NewItem } from '@api-client/requests';
import { Dialog, useI18n } from '@api-client/ui';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

const COLUMNS = 4;

export interface NewDialogProps {
  /** Called with the id of the chosen item; only available items can be chosen. */
  readonly onChoose: (id: string) => void;
  readonly onClose: () => void;
}

function Grid({
  items,
  start,
  highlighted,
  onHighlight,
  onChoose,
  refs,
}: {
  readonly items: readonly NewItem[];
  readonly start: number;
  readonly highlighted: number;
  readonly onHighlight: (index: number) => void;
  readonly onChoose: (item: NewItem) => void;
  readonly refs: { readonly current: (HTMLButtonElement | null)[] };
}): ReactNode {
  return (
    <div role="group" style={{ display: 'grid', gridTemplateColumns: `repeat(${String(COLUMNS)}, 1fr)` }}>
      {items.map((item, offset) => {
        const index = start + offset;
        return (
          <button
            key={item.id}
            type="button"
            ref={(node) => {
              refs.current[index] = node;
            }}
            tabIndex={index === highlighted ? 0 : -1}
            aria-disabled={!item.available}
            aria-describedby="new-description"
            data-autofocus={index === 0 ? true : undefined}
            onFocus={() => {
              onHighlight(index);
            }}
            onMouseEnter={() => {
              onHighlight(index);
            }}
            onClick={() => {
              onChoose(item);
            }}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

const MOVES: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowLeft: -1,
  ArrowDown: COLUMNS,
  ArrowUp: -COLUMNS,
};

/** The New dialog: a keyboard-navigable grid of request types and element types, with the description of the highlighted one. */
export function NewDialog({ onChoose, onClose }: NewDialogProps): ReactNode {
  const { t } = useI18n();
  const [highlighted, setHighlighted] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const requests = NEW_ITEMS.filter((item) => item.group === 'request');
  const elements = NEW_ITEMS.filter((item) => item.group === 'element');
  const choose = (item: NewItem): void => {
    if (item.available) onChoose(item.id);
  };
  const move = (event: KeyboardEvent): void => {
    const step = MOVES[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const next = Math.min(Math.max(highlighted + step, 0), NEW_ITEMS.length - 1);
    refs.current[next]?.focus();
  };
  return (
    <Dialog title={t('header.new')} onEscape={onClose}>
      <div role="presentation" onKeyDown={move}>
        <h3>{t('newDialog.requestTypes')}</h3>
        <Grid
          items={requests}
          start={0}
          highlighted={highlighted}
          onHighlight={setHighlighted}
          onChoose={choose}
          refs={refs}
        />
        <h3>{t('newDialog.otherElements')}</h3>
        <Grid
          items={elements}
          start={requests.length}
          highlighted={highlighted}
          onHighlight={setHighlighted}
          onChoose={choose}
          refs={refs}
        />
      </div>
      <p id="new-description" aria-live="polite">
        {NEW_ITEMS[highlighted]?.description}
        {NEW_ITEMS[highlighted]?.available === false ? t('newDialog.availableLater') : ''}
      </p>
    </Dialog>
  );
}
