// @vitest-environment jsdom
import { formatDateTime, formatTime } from '@api-client/i18n';
import { newHttpRequest, urlToSend, withUrl } from '@api-client/requests';
import { I18nProvider } from '@api-client/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Row } from './features/history/history-rows.js';
import { RequestDetails } from './features/request/request-details.js';
import { RequestEditor } from './features/request/request-editor.js';
import { ResponseSummary, type ResponseView } from './features/response/response-summary.js';
import { fieldValue } from './test-support/fields.js';

afterEach(cleanup);

describe('Locale formatting and request preservation', () => {
  it('Given a non-English locale, when UI components render, then dates, times and numbers follow the locale while request data is unchanged', () => {
    const iso = '2026-11-29T14:30:00.000Z';
    const response: ResponseView = {
      statusCode: 200,
      statusMessage: 'OK',
      httpVersion: '1.1',
      headers: [],
      sizeBytes: 512,
      bodyFile: '',
      totalMs: 1234,
      timings: {},
    };
    const request = {
      ...withUrl(newHttpRequest(), 'https://example.com/items?amount=1234.5'),
      body: {
        schemaVersion: 1 as const,
        mode: 'raw' as const,
        language: 'json' as const,
        text: '{"amount":1234.5}',
        allowComments: false,
      },
    };
    const onSend = vi.fn();

    render(
      <I18nProvider locale="de-DE">
        <RequestDetails
          description=""
          info={{ id: 'req-1', createdAt: iso, modifiedAt: iso, createdBy: 'Ann' }}
          onDescription={() => undefined}
        />
        <Row
          row={{
            kind: 'entry',
            key: 'h-1',
            entry: {
              id: 'h-1',
              protocol: 'http',
              method: 'POST',
              url: 'https://example.com/items?amount=1234.5',
              outcome: 'completed',
              statusCode: 200,
              sentAt: iso,
            },
          }}
          actions={{
            selected: new Set(),
            onToggle: () => undefined,
            onOpen: () => undefined,
            onRemove: () => undefined,
          }}
        />
        <ResponseSummary response={response} />
        <RequestEditor
          request={request}
          customMethods={[]}
          onChange={() => undefined}
          onRememberMethod={() => undefined}
          onSend={onSend}
        />
      </I18nProvider>,
    );

    expect(screen.getAllByText(formatDateTime(iso, 'de-DE')).length).toBe(2);
    expect(screen.getByText(formatTime(iso, 'de-DE', { hour: '2-digit', minute: '2-digit' }))).toBeTruthy();
    expect(screen.getAllByText('1.234 ms').length).toBeGreaterThan(0);

    const urlInput = screen.getByRole('textbox', { name: 'Request URL' });
    expect(fieldValue(urlInput)).toBe('https://example.com/items?amount=1234.5');
    expect(urlToSend(request)).toBe('https://example.com/items?amount=1234.5');
    expect(request.body.text).toBe('{"amount":1234.5}');

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSend).toHaveBeenCalledWith(false);
  });
});
