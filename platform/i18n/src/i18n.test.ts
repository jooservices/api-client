import { describe, expect, it } from 'vitest';
import {
  createLocaleFormatters,
  createTranslator,
  formatDate,
  formatDateTime,
  formatNumber,
  formatTime,
  missingKeys,
} from './index.js';

const catalogue = { 'app.greeting': 'Hello {name}, you have {count} requests', 'app.title': 'API Client' };

describe('translator', () => {
  it('Given a key with placeholders, when translated, then the parameters are inserted', () => {
    expect(createTranslator(catalogue)('app.greeting', { name: 'Ann', count: 3 })).toBe(
      'Hello Ann, you have 3 requests',
    );
  });

  it('Given a missing parameter, when translated, then the placeholder stays visible', () => {
    expect(createTranslator(catalogue)('app.greeting', { name: 'Ann' })).toBe('Hello Ann, you have {count} requests');
  });

  it('Given a key without parameters, when translated, then the text returns; an unknown key returns itself', () => {
    const t = createTranslator(catalogue);
    expect(t('app.title')).toBe('API Client');
    expect(t('app.unknown')).toBe('app.unknown');
  });
});

describe('missing keys', () => {
  it('Given sources that use keys, when checked, then every key absent from the catalogue is listed once and sorted', () => {
    const sources = ["t('app.title'); t('z.new')", 't("a.new", { x: 1 }); t(\'z.new\')'];
    expect(missingKeys(sources, catalogue)).toEqual(['a.new', 'z.new']);
  });

  it('Given sources that only use known keys or none, when checked, then nothing is missing', () => {
    expect(missingKeys(["t('app.title')", 'no keys here'], catalogue)).toEqual([]);
  });
});

describe('locale formatting helpers', () => {
  const sample = new Date('2026-11-29T14:30:00.000Z');

  it('Given a non-English locale, when formatting dates, times and numbers, then they follow the locale', () => {
    const de = createLocaleFormatters('de-DE');
    const en = createLocaleFormatters('en-US');

    expect(de.locale).toBe('de-DE');
    expect(de.formatNumber(1234.5)).toBe('1.234,5');
    expect(en.formatNumber(1234.5)).toBe('1,234.5');

    expect(de.formatDate(sample, { timeZone: 'UTC', dateStyle: 'short' })).toBe('29.11.26');
    expect(en.formatDate(sample, { timeZone: 'UTC', dateStyle: 'short' })).toBe('11/29/26');

    expect(de.formatTime(sample.toISOString(), { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' })).toBe('14:30');
    expect(en.formatTime(sample.getTime(), { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' })).toBe('02:30 PM');

    expect(de.formatDateTime(sample, { timeZone: 'UTC', dateStyle: 'short', timeStyle: 'short' })).toBe(
      '29.11.26, 14:30',
    );
  });

  it('Given default options or an invalid date, when formatting, then default Intl options apply and invalid dates fall back', () => {
    expect(formatDate(sample)).toBeTruthy();
    expect(formatTime(sample)).toBeTruthy();
    expect(formatDateTime(sample)).toBeTruthy();
    expect(formatNumber(42)).toBe('42');
    expect(formatDate('not-a-date', 'de-DE')).toBe('not-a-date');
    expect(formatTime(new Date('invalid'), 'de-DE')).toBe('Invalid Date');
  });
});
