// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { createRequest, markSaved, type HttpRequest, type Param } from '@api-client/requests';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMethodsApi } from './api.js';
import { KeyValueTable } from './key-value-table.js';
import { MethodSelector } from './method-selector.js';
import { NewDialog } from './new-dialog.js';
import { RequestEditor } from './request-editor.js';
import { UrlBar } from './url-bar.js';
import { fieldValue, rightClick, selectInField, setField } from '../../test-support/fields.js';
import { SelectionMenuHost } from '../variables/selection-menu.js';

afterEach(cleanup);

const row = (key: string, value: string, enabled = true, description = ''): Param => ({
  enabled,
  key,
  value,
  description,
});

function Table({
  initial,
  spy,
}: {
  readonly initial: readonly Param[];
  readonly spy?: (rows: readonly Param[]) => void;
}): ReactNode {
  const [rows, setRows] = useState(initial);
  return (
    <KeyValueTable
      label="Query Params"
      rows={rows}
      onChange={(next) => {
        setRows(next);
        spy?.(next);
      }}
    />
  );
}

describe('key-value table', () => {
  it('Given two rows, when rendered, then each has its cells and a new empty row is always last', () => {
    render(<Table initial={[row('a', '1'), row('b', '2', false)]} />);
    expect(screen.getAllByRole('textbox', { name: /^Key / })).toHaveLength(3);
    expect(fieldValue(screen.getByRole('textbox', { name: 'Key 3' }))).toBe('');
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Enable row 2' }).checked).toBe(false);
  });

  it('Given the empty row, when the user types a key, then a row is added and another empty row follows; an untouched empty row adds nothing', () => {
    const seen: (readonly Param[])[] = [];
    render(<Table initial={[]} spy={(rows) => seen.push(rows)} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable row 1' }));
    expect(seen.at(-1)).toEqual([]);
    setField(screen.getByRole('textbox', { name: 'Key 1' }), 'page');
    expect(seen.at(-1)).toEqual([row('page', '')]);
    expect(screen.getAllByRole('textbox', { name: /^Key / })).toHaveLength(2);
  });

  it('Given a row, when its value, description and checkbox are edited, then each change reaches the owner', () => {
    const seen: (readonly Param[])[] = [];
    render(<Table initial={[row('a', '1')]} spy={(rows) => seen.push(rows)} />);
    setField(screen.getByRole('textbox', { name: 'Value 1' }), '2');
    fireEvent.change(screen.getByRole('textbox', { name: 'Description 1' }), { target: { value: 'note' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable row 1' }));
    expect(seen.at(-1)).toEqual([row('a', '2', false, 'note')]);
  });

  it('Given rows, when one is deleted or duplicated, then the table follows; the empty row has no actions', () => {
    const seen: (readonly Param[])[] = [];
    render(<Table initial={[row('a', '1'), row('b', '2')]} spy={(rows) => seen.push(rows)} />);
    expect(screen.queryByRole('button', { name: 'Delete row 3' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate row 1' }));
    expect(seen.at(-1)?.map((r) => r.key)).toEqual(['a', 'a', 'b']);
    fireEvent.click(screen.getByRole('button', { name: 'Delete row 2' }));
    expect(seen.at(-1)?.map((r) => r.key)).toEqual(['a', 'b']);
  });

  it('Given the table, when the description column is hidden and shown again, then its cells disappear and return', () => {
    render(<Table initial={[row('a', '1')]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Query Params columns' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Hide the Description column' }));
    expect(screen.queryByRole('textbox', { name: 'Description 1' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Query Params columns' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Show the Description column' }));
    expect(screen.getByRole('textbox', { name: 'Description 1' })).toBeTruthy();
  });

  it('Given Bulk Edit, when lines are typed with // for a disabled one, then the table follows; switching back shows the rows', () => {
    const seen: (readonly Param[])[] = [];
    render(<Table initial={[row('a', '1')]} spy={(rows) => seen.push(rows)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Bulk Edit' }));
    const area = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Query Params bulk edit' });
    expect(area.value).toBe('a:1');
    fireEvent.change(area, { target: { value: 'a:1\n//b:2' } });
    expect(seen.at(-1)).toEqual([row('a', '1'), row('b', '2', false)]);
    fireEvent.click(screen.getByRole('button', { name: 'Key-Value Edit' }));
    expect(screen.getByRole('textbox', { name: 'Key 2' })).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Enable row 2' }).checked).toBe(false);
  });
});

describe('method selector', () => {
  const setup = (
    custom: readonly string[] = [],
  ): { onChange: ReturnType<typeof vi.fn>; onRemember: ReturnType<typeof vi.fn> } => {
    const onChange = vi.fn();
    const onRemember = vi.fn();
    render(<MethodSelector value="GET" custom={custom} onChange={onChange} onRemember={onRemember} />);
    return { onChange, onRemember };
  };

  it('Given the dropdown, when opened, then the seven methods and remembered ones are listed with their names and "Type a new method"', () => {
    setup(['PURGE']);
    fireEvent.click(screen.getByRole('button', { name: /HTTP method/ }));
    const names = screen.getAllByRole('menuitem').map((item) => item.textContent);
    expect(names).toEqual(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'PURGE', 'Type a new method']);
  });

  it('Given the dropdown, when a method is chosen, then it is reported', () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByRole('button', { name: /HTTP method/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'DELETE' }));
    expect(onChange).toHaveBeenCalledWith('DELETE');
  });

  it('Given "Type a new method", when a token is entered with Enter or Add, then it is remembered and selected', () => {
    const { onChange, onRemember } = setup();
    fireEvent.click(screen.getByRole('button', { name: /HTTP method/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Type a new method' }));
    const input = screen.getByRole('textbox', { name: 'New method' });
    fireEvent.change(input, { target: { value: 'PURGE' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onRemember).toHaveBeenCalledWith('PURGE');
    expect(onChange).toHaveBeenCalledWith('PURGE');
    expect(screen.queryByRole('textbox', { name: 'New method' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /HTTP method/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Type a new method' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New method' }), { target: { value: 'LINK' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onRemember).toHaveBeenLastCalledWith('LINK');
  });

  it('Given an invalid or empty method, when Add is chosen, then nothing is remembered and the problem is shown; Escape closes the field', () => {
    const { onRemember } = setup();
    fireEvent.click(screen.getByRole('button', { name: /HTTP method/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Type a new method' }));
    const input = screen.getByRole('textbox', { name: 'New method' });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.change(input, { target: { value: 'bad method' } });
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.keyDown(input, { key: 'a' });
    expect(onRemember).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: 'New method' })).toBeNull();
  });
});

describe('New dialog', () => {
  it('Given the dialog, when it opens, then request types and other elements are listed and the first item is described', () => {
    render(<NewDialog onChoose={() => undefined} onClose={() => undefined} />);
    expect(screen.getByRole('heading', { name: 'Request types' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Other elements' })).toBeTruthy();
    for (const name of [
      'HTTP',
      'GraphQL',
      'gRPC',
      'WebSocket',
      'Socket.IO',
      'MQTT',
      'Kafka',
      'MCP',
      'Data',
      'Collection',
      'Environment',
      'Workspace',
    ]) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    expect(document.activeElement?.textContent).toBe('HTTP');
    expect(screen.getByText(/Send a request to a web API/)).toBeTruthy();
  });

  it('Given the keyboard, when arrows are pressed, then the focus moves across and down the grid, stops at the ends and the description follows', () => {
    render(<NewDialog onChoose={() => undefined} onClose={() => undefined} />);
    const [grid = document.body] = screen.getAllByRole('group');
    fireEvent.keyDown(grid, { key: 'ArrowRight' });
    expect(document.activeElement?.textContent).toBe('GraphQL');
    expect(screen.getByText(/Query a GraphQL API/)).toBeTruthy();
    expect(screen.getByText(/Available in a later phase/)).toBeTruthy();
    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent).toBe('MQTT');
    fireEvent.keyDown(grid, { key: 'ArrowUp' });
    fireEvent.keyDown(grid, { key: 'ArrowLeft' });
    fireEvent.keyDown(grid, { key: 'ArrowLeft' });
    expect(document.activeElement?.textContent).toBe('HTTP');
    fireEvent.keyDown(grid, { key: 'x' });
    for (let i = 0; i < 6; i += 1) fireEvent.keyDown(grid, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent).toBe('Workspace');
  });

  it('Given the grid, when the mouse hovers an item, then it is described; choosing HTTP is reported, a later item is not, Escape closes', () => {
    const onChoose = vi.fn();
    const onClose = vi.fn();
    render(<NewDialog onChoose={onChoose} onClose={onClose} />);
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Flow' }));
    expect(screen.getByText(/Build a visual flow/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Flow' }));
    expect(onChoose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'HTTP' }));
    expect(onChoose).toHaveBeenCalledWith('http');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('URL bar', () => {
  it('Given a URL without a scheme, when the box loses the focus, then http:// is added and shown; a full URL stays', () => {
    const onChange = vi.fn();
    const { rerender } = render(<UrlBar url="postman-echo.com/get" onChange={onChange} />);
    fireEvent.blur(screen.getByRole('textbox', { name: 'Request URL' }));
    expect(onChange).toHaveBeenCalledWith('http://postman-echo.com/get');
    onChange.mockClear();
    rerender(<UrlBar url="https://x.test" onChange={onChange} />);
    fireEvent.blur(screen.getByRole('textbox', { name: 'Request URL' }));
    setField(screen.getByRole('textbox', { name: 'Request URL' }), 'https://y.test');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('https://y.test');
  });

  it('Given selected text, when the right-click menu runs EncodeURIComponent or DecodeURIComponent, then only the selection changes', () => {
    const onChange = vi.fn();
    render(
      <SelectionMenuHost>
        <UrlBar url="http://h.test/?q=a b&r=c%20d" onChange={onChange} />
      </SelectionMenuHost>,
    );
    const input = screen.getByRole('textbox', { name: 'Request URL' });
    selectInField(input, 17, 20);
    expect(rightClick(input)).toBe(false);
    fireEvent.click(screen.getByRole('menuitem', { name: 'EncodeURIComponent' }));
    expect(onChange).toHaveBeenLastCalledWith('http://h.test/?q=a%20b&r=c%20d');
    selectInField(input, 23, 28);
    rightClick(input);
    fireEvent.click(screen.getByRole('menuitem', { name: 'DecodeURIComponent' }));
    expect(onChange).toHaveBeenLastCalledWith('http://h.test/?q=a b&r=c d');
  });

  it('Given no selection, when the right-click happens, then no menu opens; Escape closes an open menu', () => {
    render(
      <SelectionMenuHost>
        <UrlBar url="http://h.test" onChange={() => undefined} />
      </SelectionMenuHost>,
    );
    const input = screen.getByRole('textbox', { name: 'Request URL' });
    expect(rightClick(input)).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();
    selectInField(input, 0, 4);
    rightClick(input);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('Given the URL bar outside a request, when text is selected and the right button is used, then the default menu stays', () => {
    render(<UrlBar url="http://h.test" onChange={() => undefined} />);
    const input = screen.getByRole('textbox', { name: 'Request URL' });
    selectInField(input, 0, 4);
    expect(rightClick(input)).toBe(true);
  });
});

function Editor({
  initial = createRequest('http'),
  spy,
}: {
  readonly initial?: HttpRequest;
  readonly spy?: (m: string) => void;
}): ReactNode {
  const [request, setRequest] = useState(initial);
  return (
    <RequestEditor
      request={request}
      customMethods={['PURGE']}
      onChange={setRequest}
      onRememberMethod={spy ?? (() => undefined)}
    />
  );
}

describe('request editor', () => {
  const url = (): HTMLInputElement => screen.getByRole<HTMLInputElement>('textbox', { name: 'Request URL' });

  it('Given a new request, when shown, then it is Untitled Request with GET and an empty URL', () => {
    render(<Editor />);
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Request name' }).value).toBe('Untitled Request');
    expect(screen.getByRole('button', { name: /HTTP method/ }).textContent).toBe('GET');
    expect(fieldValue(url())).toBe('');
  });

  it('Given the URL https://postman-echo.com/get?foo=bar, when typed, then the Params table shows foo=bar and an edit of the table updates the URL', () => {
    render(<Editor />);
    setField(url(), 'https://postman-echo.com/get?foo=bar');
    expect(fieldValue(screen.getByRole('textbox', { name: 'Key 1' }))).toBe('foo');
    expect(fieldValue(screen.getByRole('textbox', { name: 'Value 1' }))).toBe('bar');
    expect(screen.getByRole('tab', { name: 'Params •' })).toBeTruthy();
    setField(screen.getByRole('textbox', { name: 'Value 1' }), 'baz');
    expect(fieldValue(url())).toBe('https://postman-echo.com/get?foo=baz');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable row 1' }));
    expect(fieldValue(url())).toBe('https://postman-echo.com/get');
    expect(screen.getByRole('tab', { name: 'Params' })).toBeTruthy();
  });

  it('Given a path variable in the URL, when typed, then the Path Variables tab lists it and its value can be edited', () => {
    render(<Editor />);
    expect(screen.queryByRole('tab', { name: 'Path Variables' })).toBeNull();
    setField(url(), 'https://h.test/users/:id');
    fireEvent.click(screen.getByRole('tab', { name: 'Path Variables' }));
    const table = screen.getByRole('table', { name: 'Path Variables' });
    expect(within(table).getByText('id')).toBeTruthy();
    setField(screen.getByRole('textbox', { name: 'Value of id' }), '7');
    fireEvent.change(screen.getByRole('textbox', { name: 'Description of id' }), { target: { value: 'user' } });
    expect(fieldValue(screen.getByRole('textbox', { name: 'Value of id' }))).toBe('7');
    fireEvent.click(screen.getByRole('tab', { name: 'Params' }));
    expect(screen.getByRole('region', { name: 'Query Params' })).toBeTruthy();
  });

  it('Given only a value row, when the URL is typed, then the Params tab still carries the indicator; an empty table has none', () => {
    render(<Editor />);
    expect(screen.getByRole('tab', { name: 'Params' })).toBeTruthy();
    setField(url(), 'https://h.test/?=v');
    expect(screen.getByRole('tab', { name: 'Params •' })).toBeTruthy();
  });

  it('Given two path variables, when the second is edited, then the first keeps its value', () => {
    render(<Editor />);
    setField(url(), 'https://h.test/:a/:b');
    fireEvent.click(screen.getByRole('tab', { name: 'Path Variables' }));
    setField(screen.getByRole('textbox', { name: 'Value of a' }), '1');
    setField(screen.getByRole('textbox', { name: 'Value of b' }), '2');
    expect(fieldValue(screen.getByRole('textbox', { name: 'Value of a' }))).toBe('1');
    expect(fieldValue(screen.getByRole('textbox', { name: 'Value of b' }))).toBe('2');
  });

  it('Given the Path Variables tab is open, when the URL no longer has a path variable, then the Params table is shown again', () => {
    render(<Editor />);
    setField(url(), 'https://h.test/:id');
    fireEvent.click(screen.getByRole('tab', { name: 'Path Variables' }));
    setField(url(), 'https://h.test/');
    expect(screen.queryByRole('tab', { name: 'Path Variables' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Query Params' })).toBeTruthy();
  });

  it('Given the method list, when a standard and a custom method are chosen, then the request uses them and a new one is remembered', () => {
    const spy = vi.fn();
    render(<Editor spy={spy} />);
    fireEvent.click(screen.getByRole('button', { name: /HTTP method/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'PURGE' }));
    expect(screen.getByRole('button', { name: /HTTP method/ }).textContent).toBe('PURGE');
    fireEvent.click(screen.getByRole('button', { name: /HTTP method/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Type a new method' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New method' }), { target: { value: 'COPY' } });
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'New method' }), { key: 'Enter' });
    expect(spy).toHaveBeenCalledWith('COPY');
    expect(screen.getByRole('button', { name: /HTTP method/ }).textContent).toBe('COPY');
  });

  it('Given the name and the encode switch, when edited, then they change', () => {
    render(<Editor />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Request name' }), { target: { value: 'List users' } });
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Request name' }).value).toBe('List users');
    fireEvent.click(screen.getByRole('tab', { name: 'Settings' }));
    const encode = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Encode URL automatically' });
    expect(encode.checked).toBe(true);
    fireEvent.click(encode);
    expect(encode.checked).toBe(false);
  });

  it('Given an unsaved request, when the type is switched, then the protocol changes and the HTTP builder gives way to a notice; a saved request cannot switch', () => {
    render(<Editor />);
    fireEvent.click(screen.getByRole('button', { name: 'Switch request type' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'WebSocket' }));
    expect(screen.getByLabelText('Protocol').textContent).toBe('WebSocket');
    expect(screen.getByText(/WebSocket editor arrives in a later phase/)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Request URL' })).toBeNull();
    cleanup();
    render(<Editor initial={markSaved(createRequest('http'))} />);
    expect(screen.queryByRole('button', { name: 'Switch request type' })).toBeNull();
    expect(screen.getByLabelText('Protocol').textContent).toBe('HTTP');
  });
});

describe('methods api', () => {
  it('Given the channels, when methods are listed and remembered, then the lists come back', async () => {
    const invoke: Invoke = (channel) =>
      Promise.resolve({ ok: true, value: { methods: channel === 'request.methods.list' ? ['A'] : ['A', 'B'] } });
    const api = createMethodsApi(invoke);
    expect(await api.list()).toEqual(['A']);
    expect(await api.remember('B')).toEqual(['A', 'B']);
  });
});
