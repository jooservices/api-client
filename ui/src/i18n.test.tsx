// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { I18nProvider, useI18n } from './i18n.js';

afterEach(cleanup);

function Probe({ value, dateIso }: { readonly value: number; readonly dateIso: string }) {
  const { t, formatDate, formatTime, formatDateTime, formatNumber } = useI18n();
  return (
    <div>
      <span data-testid="title">{t('app.title')}</span>
      <span data-testid="number">{formatNumber(value)}</span>
      <span data-testid="date">{formatDate(dateIso, { timeZone: 'UTC', dateStyle: 'short' })}</span>
      <span data-testid="time">{formatTime(dateIso, { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' })}</span>
      <span data-testid="datetime">
        {formatDateTime(dateIso, { timeZone: 'UTC', dateStyle: 'short', timeStyle: 'short' })}
      </span>
    </div>
  );
}

describe('I18nProvider', () => {
  it('Given no provider, when used, then the English catalogue and default formatting apply', () => {
    render(<Probe value={1234.5} dateIso="2026-11-29T14:30:00.000Z" />);
    expect(screen.getByTestId('title').textContent).toBe('API Client');
    expect(screen.getByTestId('number').textContent).toBeTruthy();
  });

  it('Given a non-English locale, when wrapped in I18nProvider, then UI numbers, dates and times follow that locale', () => {
    render(
      <I18nProvider locale="de-DE" catalogue={{ 'app.title': 'API-Client' }}>
        <Probe value={1234.5} dateIso="2026-11-29T14:30:00.000Z" />
      </I18nProvider>,
    );
    expect(screen.getByTestId('title').textContent).toBe('API-Client');
    expect(screen.getByTestId('number').textContent).toBe('1.234,5');
    expect(screen.getByTestId('date').textContent).toBe('29.11.26');
    expect(screen.getByTestId('time').textContent).toBe('14:30');
    expect(screen.getByTestId('datetime').textContent).toBe('29.11.26, 14:30');
  });
});
