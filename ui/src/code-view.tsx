import { javascript } from '@codemirror/lang-javascript';
import { html } from '@codemirror/lang-html';
import { json } from '@codemirror/lang-json';
import { xml } from '@codemirror/lang-xml';
import { bracketMatching, defaultHighlightStyle, foldGutter, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  MatchDecorator,
  ViewPlugin,
  lineNumbers,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadRest, sliceEnd } from './chunked-text.js';
import { foldByIndent, LARGE_TEXT_CHARS } from './fold-by-indent.js';

export type CodeLanguage = 'json' | 'xml' | 'html' | 'javascript' | 'text';

export interface CodeViewProps {
  readonly text: string;
  readonly language: CodeLanguage;
  readonly label: string;
  readonly wrap: boolean;
  /** Called with the address of a link that was clicked. */
  readonly onOpenLink: (url: string) => void;
  /** A range to select and scroll into view (a search match). */
  readonly reveal?: { readonly from: number; readonly to: number } | undefined;
}

const LANGUAGES: Readonly<Record<CodeLanguage, () => Extension>> = {
  json: () => json(),
  xml: () => xml(),
  html: () => html(),
  javascript: () => javascript(),
  text: () => [],
};

const LINK = new MatchDecorator({
  regexp: /https?:\/\/[^\s"'<>)\]}]+/g,
  decoration: Decoration.mark({ class: 'cm-link', attributes: { role: 'link' } }),
});

const links = ViewPlugin.fromClass(
  class {
    public decorations: DecorationSet;
    public constructor(view: EditorView) {
      this.decorations = LINK.createDeco(view);
    }
    public update(update: ViewUpdate): void {
      this.decorations = LINK.updateDeco(update, this.decorations);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

const theme = EditorView.theme({
  '&': {
    height: '100%',
    maxHeight: '60vh',
    fontSize: '13px',
    background: 'var(--color-bg)',
    color: 'var(--color-text)',
  },
  '.cm-scroller': { overflow: 'auto', fontFamily: 'ui-monospace, Menlo, Consolas, monospace' },
  '.cm-link': { color: 'var(--color-accent)', textDecoration: 'underline', cursor: 'pointer' },
});

interface Editor {
  readonly view: EditorView;
  readonly wrapping: Compartment;
  readonly clicks: Compartment;
}

/** A click on a link of the body goes to `open`; a click anywhere else is left to the editor. */
const linkClicks = (open: (url: string) => void): Extension =>
  EditorView.domEventHandlers({
    click: (event) => {
      const link = (event.target as HTMLElement).closest('.cm-link');
      if (link === null) return false;
      open(link.textContent);
      return true;
    },
  });

function createEditor(text: string, language: CodeLanguage, label: string): Editor {
  const wrapping = new Compartment();
  const clicks = new Compartment();
  const view = new EditorView({
    state: EditorState.create({
      doc: text.slice(0, sliceEnd(text, 0)),
      extensions: [
        lineNumbers(),
        foldGutter(),
        bracketMatching(),
        syntaxHighlighting(defaultHighlightStyle),
        text.length > LARGE_TEXT_CHARS ? foldByIndent : LANGUAGES[language](),
        EditorState.readOnly.of(true),
        EditorView.contentAttributes.of({ 'aria-label': label, 'aria-readonly': 'true' }),
        wrapping.of([]),
        clicks.of([]),
        links,
        theme,
      ],
    }),
  });
  return { view, wrapping, clicks };
}

/**
 * A read-only code viewer (CodeMirror 6): line numbers, folding, bracket matching, optional wrapping and clickable
 * links. Only the visible lines are rendered, so large bodies stay responsive.
 */
export function CodeView({ text, language, label, wrap, onOpenLink, reveal }: CodeViewProps): ReactNode {
  const { view, wrapping, clicks } = useMemo(() => createEditor(text, language, label), [text, language, label]);
  const [progress, setProgress] = useState({ view, loaded: view.state.doc.length });
  const loaded = progress.view === view ? progress.loaded : view.state.doc.length;
  useEffect(
    () => () => {
      view.destroy();
    },
    [view],
  );
  useEffect(
    () =>
      loadRest(
        text,
        {
          get length() {
            return view.state.doc.length;
          },
          append: (slice) => {
            view.dispatch({ changes: { from: view.state.doc.length, insert: slice } });
          },
        },
        (done) => {
          setProgress({ view, loaded: done });
        },
      ),
    [view, text],
  );
  useEffect(() => {
    view.dispatch({ effects: wrapping.reconfigure(wrap ? EditorView.lineWrapping : []) });
  }, [view, wrapping, wrap]);
  useEffect(() => {
    view.dispatch({ effects: clicks.reconfigure(linkClicks(onOpenLink)) });
  }, [view, clicks, onOpenLink]);
  useEffect(() => {
    if (reveal === undefined || reveal.to > loaded) return;
    view.dispatch({
      selection: { anchor: reveal.from, head: reveal.to },
      effects: EditorView.scrollIntoView(reveal.from, { y: 'center' }),
    });
  }, [view, reveal, loaded]);
  return (
    <div
      ref={(node) => {
        node?.replaceChildren(view.dom);
      }}
    />
  );
}
