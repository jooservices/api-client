import { EditorView } from '@codemirror/view';
import { act, fireEvent } from '@testing-library/react';

/** The CodeMirror editor that an element belongs to, if any. */
function editorOf(element: HTMLElement): EditorView | null {
  const host = element.closest<HTMLElement>('.cm-editor');
  return host === null ? null : EditorView.findFromDOM(host);
}

/** The CodeMirror editor of a field; a plain element has none, which is a mistake of the test. */
export function viewOf(element: HTMLElement): EditorView {
  const editor = editorOf(element);
  if (editor === null) throw new Error('The element is not a CodeMirror field.');
  return editor;
}

/** Types into a field of the request builder: a CodeMirror input (URL, keys, values) or a plain input. */
export function setField(element: HTMLElement, value: string): void {
  const editor = editorOf(element);
  if (editor === null) fireEvent.change(element, { target: { value } });
  else {
    act(() => {
      editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } });
    });
  }
}

/** Selects a range of the text of a CodeMirror field. */
export function selectInField(element: HTMLElement, from: number, to: number): void {
  const editor = viewOf(element);
  act(() => {
    editor.dispatch({ selection: { anchor: from, head: to } });
  });
}

/** Presses the right mouse button on a field; true when the browser's own menu would still open. */
export function rightClick(element: HTMLElement): boolean {
  const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 4, clientY: 5 });
  act(() => {
    element.dispatchEvent(event);
  });
  return !event.defaultPrevented;
}

/** What a field of the request builder holds. */
export function fieldValue(element: HTMLElement): string {
  const editor = editorOf(element);
  return editor === null ? (element as HTMLInputElement).value : editor.state.doc.toString();
}
