import { describe, expect, it } from 'vitest';
import { VOLATILE_HEADERS, diffPrevious, isVolatileHeader, normaliseBody, type HistoryResponse } from './index.js';

const response = (overrides: Partial<HistoryResponse> = {}): HistoryResponse => ({
  statusCode: 200,
  statusMessage: 'OK',
  httpVersion: '1.1',
  headers: [],
  sizeBytes: 10,
  totalMs: 40,
  ...overrides,
});

describe('normalised body', () => {
  it('Given JSON with another key order and formatting, when normalised, then both texts are the same', () => {
    expect(normaliseBody('{"b":1,"a":{"d":2,"c":3}}')).toBe(normaliseBody('{\n "a": {"c": 3, "d": 2},\n "b": 1}'));
  });

  it('Given arrays, when normalised, then their order is kept and their objects are sorted', () => {
    expect(normaliseBody('[{"b":1,"a":2},3,null]')).toBe('[\n  {\n    "a": 2,\n    "b": 1\n  },\n  3,\n  null\n]');
  });

  it('Given a body that is not JSON, when normalised, then it stays as it is', () => {
    expect(normaliseBody('plain text\nline two')).toBe('plain text\nline two');
    expect(normaliseBody('')).toBe('');
  });
});

describe('volatile headers', () => {
  it('Given header names in any case, when checked, then Date, ETag and the like are volatile and others are not', () => {
    expect(isVolatileHeader('Date')).toBe(true);
    expect(isVolatileHeader('ETAG')).toBe(true);
    expect(isVolatileHeader('Content-Type')).toBe(false);
    expect(VOLATILE_HEADERS.has('x-request-id')).toBe(true);
  });
});

describe('response diff', () => {
  const previous = {
    response: response({
      headers: [
        { name: 'Date', value: 'Mon' },
        { name: 'ETag', value: '"1"' },
        { name: 'X-Version', value: '1' },
      ],
    }),
    body: '{"a":1,"b":2}',
  };
  const current = {
    response: response({
      statusCode: 201,
      statusMessage: 'Created',
      totalMs: 70,
      headers: [
        { name: 'Date', value: 'Tue' },
        { name: 'ETag', value: '"2"' },
        { name: 'X-Version', value: '2' },
      ],
    }),
    body: '{"b":3,"a":1}',
  };

  it('Given two responses, when compared, then removed and added lines, status and time are summarised', () => {
    const { summary, body } = diffPrevious(previous, current);
    expect(summary).toEqual({
      removedLines: 1,
      addedLines: 1,
      previousStatus: '200 OK',
      currentStatus: '201 Created',
      statusChanged: true,
      previousMs: 40,
      currentMs: 70,
      deltaMs: 30,
    });
    expect(body?.filter((line) => line.kind !== 'same').map((line) => `${line.kind}:${line.text.trim()}`)).toEqual([
      'removed:"b": 2',
      'added:"b": 3',
    ]);
  });

  it('Given volatile headers, when compared by default, then Date and ETag are ignored and other headers still count', () => {
    const fields = diffPrevious(previous, current).response.map((row) => row.field);
    expect(fields).toContain('Response header x-version');
    expect(fields).not.toContain('Response header date');
    expect(fields).not.toContain('Response header etag');
  });

  it('Given the option to include volatile headers, when compared, then Date and ETag are listed as different', () => {
    const rows = diffPrevious(previous, current, { includeVolatile: true }).response;
    expect(rows.find((row) => row.field === 'Response header date')?.same).toBe(false);
    expect(rows.find((row) => row.field === 'Response header etag')?.same).toBe(false);
  });

  it('Given identical responses, when compared, then nothing is removed or added and the status is unchanged', () => {
    const { summary } = diffPrevious(previous, previous);
    expect(summary).toMatchObject({ removedLines: 0, addedLines: 0, statusChanged: false, deltaMs: 0 });
  });

  it('Given plain text bodies, when compared, then lines are compared as they are', () => {
    const { summary } = diffPrevious({ ...previous, body: 'a\nb' }, { ...current, body: 'a\nc' });
    expect([summary.removedLines, summary.addedLines]).toEqual([1, 1]);
  });

  it('Given bodies too long to compare line by line, when compared, then the counts are unknown', () => {
    const long = Array.from({ length: 2500 }, (_, i) => String(i)).join('\n');
    const { body, summary } = diffPrevious({ ...previous, body: long }, { ...current, body: long });
    expect(body).toBeUndefined();
    expect([summary.removedLines, summary.addedLines]).toEqual([undefined, undefined]);
  });
});
