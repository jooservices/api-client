// @vitest-environment jsdom
import { createRequest, type HttpRequest } from '@api-client/requests';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { EditorView } from 'codemirror';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FileActionsProvider, type FileActions } from './file-actions.js';
import { RequestEditor } from './request-editor.js';
import { setField } from '../../test-support/fields.js';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

interface Harness {
  readonly latest: () => HttpRequest;
}

function render_(chooseFiles?: (multiple: boolean) => Promise<readonly string[]>, actions?: FileActions): Harness {
  let latest = createRequest('http');
  function Editor(): ReactNode {
    const [request, setRequest] = useState<HttpRequest>({ ...latest, url: 'https://api.example.com/v1' });
    latest = request;
    return (
      <RequestEditor
        request={request}
        customMethods={[]}
        onChange={setRequest}
        onRememberMethod={() => undefined}
        {...(chooseFiles === undefined ? {} : { chooseFiles })}
      />
    );
  }
  render(
    actions === undefined ? (
      <Editor />
    ) : (
      <FileActionsProvider value={actions}>
        <Editor />
      </FileActionsProvider>
    ),
  );
  return { latest: () => latest };
}

const openBody = (): void => {
  fireEvent.click(screen.getByRole('tab', { name: /^Body/ }));
};
const mode = (label: string): void => {
  fireEvent.click(screen.getByRole('radio', { name: label }));
};
const writeIn = (name: string, text: string): void => {
  const view = EditorView.findFromDOM(screen.getByRole('textbox', { name }));
  if (view === null) throw new Error(`No editor ${name}`);
  act(() => {
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
    vi.advanceTimersByTime(200);
  });
};

describe('Body tab modes', () => {
  it('Given a new request, when the Body tab opens, then the mode none is chosen and says that there is no body', () => {
    render_();
    expect(screen.getByRole('tab', { name: 'Body' })).toBeTruthy();
    openBody();
    expect(screen.getByRole('radio', { name: 'none' })).toHaveProperty('checked', true);
    expect(screen.getByText('This request does not have a body')).toBeTruthy();
    expect(screen.getAllByRole('radio').map((radio) => radio.parentElement?.textContent)).toEqual([
      'none',
      'form-data',
      'x-www-form-urlencoded',
      'raw',
      'binary',
      'GraphQL',
    ]);
  });

  it('Given a mode other than none, when it is chosen, then the tab is marked and the headers show the content type and length of the body', () => {
    const harness = render_();
    openBody();
    mode('raw');
    expect(screen.getByRole('tab', { name: 'Body •' })).toBeTruthy();
    expect(harness.latest().body.mode).toBe('raw');
    fireEvent.click(screen.getByRole('tab', { name: /^Headers/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hidden headers' }));
    const table = screen.getByRole('table', { name: 'Hidden headers' });
    expect(within(table).getByText('Content-Type')).toBeTruthy();
    expect(within(table).getByText('text/plain')).toBeTruthy();
    expect(within(table).getByText('Content-Length')).toBeTruthy();
  });

  it('Given a body, when the same mode is clicked again, then its content is kept; another mode starts empty', () => {
    vi.useFakeTimers();
    const harness = render_();
    openBody();
    mode('raw');
    writeIn('Raw body', 'keep me');
    mode('raw');
    expect(harness.latest().body).toMatchObject({ mode: 'raw', text: 'keep me' });
    mode('binary');
    expect(harness.latest().body).toMatchObject({ mode: 'binary', path: '' });
  });
});

describe('x-www-form-urlencoded', () => {
  it('Given the urlencoded mode, when a row is typed, then it is stored in the body', () => {
    const harness = render_();
    openBody();
    mode('x-www-form-urlencoded');
    const table = screen.getByRole('region', { name: 'Form fields' });
    setField(within(table).getByLabelText('Key 1'), 'q');
    setField(within(table).getByLabelText('Value 1'), 'a b');
    expect(harness.latest().body).toMatchObject({
      mode: 'urlEncoded',
      rows: [{ key: 'q', value: 'a b', enabled: true }],
    });
  });
});

describe('form-data', () => {
  it('Given the form-data mode, when text rows are typed, then they are stored; an empty row is not kept and a row can be disabled or deleted', () => {
    const harness = render_();
    openBody();
    mode('form-data');
    const table = screen.getByRole('table', { name: 'Form data' });
    setField(within(table).getByLabelText('Key 1'), 'title');
    setField(within(table).getByLabelText('Value 1'), 'Hello');
    fireEvent.change(within(table).getByLabelText('Content-Type 1'), { target: { value: 'text/plain' } });
    expect(harness.latest().body).toMatchObject({
      fields: [{ key: 'title', kind: 'text', value: 'Hello', contentType: 'text/plain', enabled: true }],
    });
    fireEvent.click(within(table).getByLabelText('Enable row 1'));
    expect(harness.latest().body).toMatchObject({ fields: [{ enabled: false }] });
    setField(within(table).getByLabelText('Key 1'), '');
    setField(within(table).getByLabelText('Value 1'), '');
    fireEvent.change(within(table).getByLabelText('Content-Type 1'), { target: { value: '' } });
    expect(harness.latest().body).toMatchObject({ fields: [{ key: '', enabled: false }] });
    fireEvent.click(within(table).getByLabelText('Delete row 1'));
    expect(harness.latest().body).toMatchObject({ fields: [] });
  });

  it('Given a file row, when files are chosen more than once, then they are added per key and one can be removed; a cancelled dialog adds nothing', async () => {
    const answers = [['/data/a.txt', '/data/b.bin'], [], ['C:\\docs\\c.pdf']];
    const asked: boolean[] = [];
    const harness = render_((multiple) => {
      asked.push(multiple);
      return Promise.resolve(answers.shift() ?? []);
    });
    openBody();
    mode('form-data');
    setField(screen.getByLabelText('Key 1'), 'doc');
    fireEvent.change(screen.getByLabelText('Type 1'), { target: { value: 'file' } });
    fireEvent.click(screen.getByRole('button', { name: 'Select files 1' }));
    await screen.findByText('b.bin');
    expect(harness.latest().body).toMatchObject({ fields: [{ kind: 'file', files: ['/data/a.txt', '/data/b.bin'] }] });
    fireEvent.click(screen.getByRole('button', { name: 'Select files 1' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(harness.latest().body).toMatchObject({ fields: [{ files: ['/data/a.txt', '/data/b.bin'] }] });
    fireEvent.click(screen.getByRole('button', { name: 'Select files 1' }));
    await screen.findByText('c.pdf');
    fireEvent.click(screen.getByRole('button', { name: 'Remove a.txt' }));
    expect(harness.latest().body).toMatchObject({ fields: [{ files: ['/data/b.bin', 'C:\\docs\\c.pdf'] }] });
    expect(asked).toEqual([true, true, true]);
    fireEvent.change(screen.getByLabelText('Type 1'), { target: { value: 'text' } });
    expect(screen.getByLabelText('Value 1')).toBeTruthy();
  });

  it('Given a file row and no way to ask for files, when Select files is clicked, then nothing is added', async () => {
    const harness = render_();
    openBody();
    mode('form-data');
    setField(screen.getByLabelText('Key 1'), 'doc');
    fireEvent.change(screen.getByLabelText('Type 1'), { target: { value: 'file' } });
    fireEvent.click(screen.getByRole('button', { name: 'Select files 1' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(harness.latest().body).toMatchObject({ fields: [{ kind: 'file', files: [] }] });
  });
});

describe('raw', () => {
  it('Given the raw mode, when a language is chosen, then the content type of the body follows it', () => {
    const harness = render_();
    openBody();
    mode('raw');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Text',
      'JavaScript',
      'JSON',
      'HTML',
      'XML',
    ]);
    fireEvent.change(screen.getByLabelText('Raw language'), { target: { value: 'xml' } });
    expect(harness.latest().body).toMatchObject({ mode: 'raw', language: 'xml' });
    expect(screen.queryByRole('checkbox', { name: 'Allow comments' })).toBeNull();
  });

  it('Given JSON that is not valid, when it is typed, then the problem is shown with its position and Beautify is off; valid JSON clears it', () => {
    vi.useFakeTimers();
    render_();
    openBody();
    mode('raw');
    fireEvent.change(screen.getByLabelText('Raw language'), { target: { value: 'json' } });
    writeIn('Raw body', '{"a":');
    expect(screen.getByRole('alert').textContent).toBe('Line 1, column 5: The JSON ends before it is complete.');
    expect(screen.getByRole('button', { name: 'Beautify' })).toHaveProperty('disabled', true);
    writeIn('Raw body', '{"a":1}');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Given JSON with comments, when comments are allowed, then it is valid and Beautify formats it keeping the comments', () => {
    vi.useFakeTimers();
    const harness = render_();
    openBody();
    mode('raw');
    fireEvent.change(screen.getByLabelText('Raw language'), { target: { value: 'json' } });
    writeIn('Raw body', '{"a":1, // note\n"b":[2]}');
    expect(screen.getByRole('alert').textContent).toContain('Comments are not allowed in JSON.');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Allow comments' }));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Beautify' }));
    expect(harness.latest().body).toMatchObject({
      text: ['{', '  "a": 1,', '  // note', '  "b": [', '    2', '  ]', '}'].join('\n'),
    });
  });

  it('Given JSON too long to be checked while editing, when it is typed, then no problem is reported and a note says why', () => {
    vi.useFakeTimers();
    render_();
    openBody();
    mode('raw');
    fireEvent.change(screen.getByLabelText('Raw language'), { target: { value: 'json' } });
    writeIn('Raw body', `{"a":"${'x'.repeat(1_000_001)}"`);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('The body is too long to be checked while you edit.')).toBeTruthy();
  });

  it('Given a language other than JSON, when the body is shown, then Beautify is off and no problem line appears', () => {
    vi.useFakeTimers();
    render_();
    openBody();
    mode('raw');
    writeIn('Raw body', '{oops');
    expect(screen.getByRole('button', { name: 'Beautify' })).toHaveProperty('disabled', true);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('binary', () => {
  it('Given the binary mode, when a file is chosen, then its name is shown and it can be removed; a cancelled dialog changes nothing', async () => {
    const answers = [['/tmp/photo.png'], []];
    const harness = render_(() => Promise.resolve(answers.shift() ?? []));
    openBody();
    mode('binary');
    expect(screen.getByText('No file selected.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Select file' }));
    await screen.findByText('photo.png');
    expect(harness.latest().body).toMatchObject({ mode: 'binary', path: '/tmp/photo.png' });
    fireEvent.click(screen.getByRole('button', { name: 'Select file' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(harness.latest().body).toMatchObject({ path: '/tmp/photo.png' });
    fireEvent.click(screen.getByRole('button', { name: 'Remove the file' }));
    expect(harness.latest().body).toMatchObject({ path: '' });
  });
});

describe('GraphQL', () => {
  it('Given the GraphQL mode, when the query and the variables are typed, then both editors store them and a variables problem is shown', () => {
    vi.useFakeTimers();
    const harness = render_();
    openBody();
    mode('GraphQL');
    expect(screen.getByRole('heading', { name: 'Query' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Variables (JSON)' })).toBeTruthy();
    writeIn('GraphQL query', '{ viewer { name } }');
    writeIn('GraphQL variables', '{"id":');
    expect(harness.latest().body).toMatchObject({ mode: 'graphql', query: '{ viewer { name } }', variables: '{"id":' });
    expect(screen.getByRole('alert').textContent).toContain('The JSON ends before it is complete.');
    writeIn('GraphQL variables', '{"id": 1}');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('file references', () => {
  it('Given a file inside the working directory and one outside, when they are listed, then only the outside one carries a warning', async () => {
    const harness = render_(() =>
      Promise.resolve(['data/a.json', '/etc/b.txt', 'C:\\docs\\c.pdf', 'embedded:e1/d.csv']),
    );
    openBody();
    mode('form-data');
    setField(screen.getByLabelText('Key 1'), 'doc');
    fireEvent.change(screen.getByLabelText('Type 1'), { target: { value: 'file' } });
    fireEvent.click(screen.getByRole('button', { name: 'Select files 1' }));
    await screen.findByText('a.json');
    const notes = screen.getAllByRole('note').map((note) => note.textContent);
    expect(notes).toEqual(['b.txt is outside the working directory.', 'c.pdf is outside the working directory.']);
    expect(JSON.stringify(harness.latest().body)).toContain('embedded:e1/d.csv');
  });

  it('Given Embed file in a form-data row, when files are embedded, then references to the copies are added', async () => {
    const asked: boolean[] = [];
    const harness = render_(undefined, {
      embedFiles: (multiple) => {
        asked.push(multiple);
        return Promise.resolve(multiple ? ['embedded:e1/users.csv', 'embedded:e2/more.csv'] : []);
      },
    });
    openBody();
    mode('form-data');
    setField(screen.getByLabelText('Key 1'), 'doc');
    fireEvent.change(screen.getByLabelText('Type 1'), { target: { value: 'file' } });
    fireEvent.click(screen.getByRole('button', { name: 'Embed file 1' }));
    await screen.findByText('users.csv');
    expect(harness.latest().body).toMatchObject({
      fields: [{ files: ['embedded:e1/users.csv', 'embedded:e2/more.csv'] }],
    });
    expect(screen.queryByRole('note')).toBeNull();
    expect(asked).toEqual([true]);
  });

  it('Given Embed file in a form-data row and a cancelled dialog, when it closes, then nothing is added', async () => {
    const harness = render_(undefined, { embedFiles: () => Promise.resolve([]) });
    openBody();
    mode('form-data');
    setField(screen.getByLabelText('Key 1'), 'doc');
    fireEvent.change(screen.getByLabelText('Type 1'), { target: { value: 'file' } });
    fireEvent.click(screen.getByRole('button', { name: 'Embed file 1' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(harness.latest().body).toMatchObject({ fields: [{ kind: 'file', files: [] }] });
  });

  it('Given Embed file in the binary body, when a file is embedded or the dialog is cancelled, then the body follows', async () => {
    let answer: string[] = ['embedded:e1/photo.png'];
    const harness = render_(undefined, { embedFiles: () => Promise.resolve(answer) });
    openBody();
    mode('binary');
    fireEvent.click(screen.getByRole('button', { name: 'Embed file' }));
    await screen.findByText('photo.png');
    expect(harness.latest().body).toMatchObject({ mode: 'binary', path: 'embedded:e1/photo.png' });
    fireEvent.click(screen.getByRole('button', { name: 'Remove the file' }));
    answer = [];
    fireEvent.click(screen.getByRole('button', { name: 'Embed file' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(harness.latest().body).toMatchObject({ mode: 'binary', path: '' });
  });

  it('Given a binary file outside the working directory, when it is shown, then a warning names it', async () => {
    render_(() => Promise.resolve(['/tmp/photo.png']));
    openBody();
    mode('binary');
    fireEvent.click(screen.getByRole('button', { name: 'Select file' }));
    expect(await screen.findByRole('note')).toHaveProperty(
      'textContent',
      'photo.png is outside the working directory.',
    );
  });

  it('Given a window without file actions, when a file row is shown, then there is no Embed file button', () => {
    render_();
    openBody();
    mode('form-data');
    expect(screen.queryByRole('button', { name: /Embed file/ })).toBeNull();
  });
});
