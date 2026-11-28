import { Redactor } from './redactor.js';

export type Level = 'debug' | 'info' | 'warn' | 'error';
export type Fields = Record<string, unknown>;

export interface Sink {
  write(line: string): void;
}

export interface Logger {
  debug(message: string, fields?: Fields): void;
  info(message: string, fields?: Fields): void;
  warn(message: string, fields?: Fields): void;
  error(message: string, fields?: Fields): void;
  child(fields: Fields): Logger;
}

export interface LoggerOptions {
  readonly sink: Sink;
  readonly redactor?: Redactor;
  readonly now?: () => Date;
  readonly minLevel?: Level;
}

const ORDER: Record<Level, number> = { debug: 0, info: 1, warn: 2, error: 3 };

/** One JSON line per entry; secrets are redacted before anything reaches the sink. */
export function createLogger(options: LoggerOptions, bound: Fields = {}): Logger {
  const redactor = options.redactor ?? new Redactor();
  const now = options.now ?? ((): Date => new Date());
  const min = ORDER[options.minLevel ?? 'info'];
  const write = (level: Level, message: string, fields: Fields = {}): void => {
    if (ORDER[level] < min) return;
    const entry = {
      time: now().toISOString(),
      level,
      message: redactor.text(message),
      ...(redactor.value({ ...bound, ...fields }) as Fields),
    };
    options.sink.write(JSON.stringify(entry));
  };
  return {
    debug: (message, fields) => {
      write('debug', message, fields);
    },
    info: (message, fields) => {
      write('info', message, fields);
    },
    warn: (message, fields) => {
      write('warn', message, fields);
    },
    error: (message, fields) => {
      write('error', message, fields);
    },
    child: (fields) => createLogger(options, { ...bound, ...fields }),
  };
}
