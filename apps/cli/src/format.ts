export type Row = Readonly<Record<string, string | number>>;

/** `--json` prints one stable JSON document; the human form prints aligned `name: value` lines. */
export function formatRecord(record: Row, json: boolean): string {
  if (json) return JSON.stringify(record);
  const width = Math.max(...Object.keys(record).map((key) => key.length));
  return Object.entries(record)
    .map(([key, value]) => `${key.padEnd(width)}  ${String(value)}`)
    .join('\n');
}
