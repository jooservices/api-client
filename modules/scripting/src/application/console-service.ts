import { BoundedBuffer, type ConsoleEntry } from '../domain/index.js';
import { maskEntry } from './masking.js';

/** An entry as it is shown, with the raw request message made from the values that are shown. */
export interface ConsoleView {
  readonly entry: ConsoleEntry;
  readonly rawRequest: string;
  /** True when secrets are replaced by the mask. */
  readonly masked: boolean;
}

export interface ConsoleListing {
  readonly views: readonly ConsoleView[];
  /** The oldest entries that were dropped to keep the console bounded. */
  readonly dropped: number;
}

/** The raw HTTP request message of an entry: request line, headers, empty line and the text of the body. */
export function rawRequestOf(entry: ConsoleEntry): string {
  let target = entry.url;
  let host: string | undefined;
  try {
    const parsed = new URL(entry.url);
    target = `${parsed.pathname}${parsed.search}`;
    host = parsed.host;
  } catch {
    host = undefined;
  }
  const hasHost = entry.requestHeaders.some((header) => header.name.toLowerCase() === 'host');
  const lines = [
    `${entry.method} ${target} HTTP/1.1`,
    ...(host === undefined || hasHost ? [] : [`Host: ${host}`]),
    ...entry.requestHeaders.map((header) => `${header.name}: ${header.value}`),
  ];
  const body = entry.requestBody;
  const text =
    body === undefined
      ? ''
      : body.omitted === 'none'
        ? body.text
        : `[${body.omitted} body, ${String(body.sizeBytes)} bytes]`;
  return `${lines.join('\n')}\n\n${text}`;
}

/** The requests of this run of the application. Values are kept as they were and masked when they are listed. */
export class ConsoleService {
  public constructor(private readonly buffer: BoundedBuffer<ConsoleEntry> = new BoundedBuffer(500)) {}

  public record(entry: ConsoleEntry): void {
    this.buffer.add(entry);
  }

  /** The entries, oldest first, with secrets masked. */
  public list(): ConsoleListing {
    return {
      views: this.buffer.all().map((entry) => this.view(maskEntry(entry), true)),
      dropped: this.buffer.dropped,
    };
  }

  /** One entry with the real values (the user asked to see them); undefined when it was dropped or cleared. */
  public raw(id: string): ConsoleView | undefined {
    const entry = this.buffer.all().find((candidate) => candidate.id === id);
    return entry === undefined ? undefined : this.view(entry, false);
  }

  public clear(): void {
    this.buffer.clear();
  }

  private view(entry: ConsoleEntry, masked: boolean): ConsoleView {
    return { entry, rawRequest: rawRequestOf(entry), masked };
  }
}
