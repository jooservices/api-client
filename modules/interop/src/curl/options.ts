import { CurlSyntaxError } from './tokenize.js';

/** A body piece in the order it was written; cURL joins `-d` pieces with `&`. */
export interface DataPart {
  readonly kind: 'text' | 'raw' | 'binary' | 'urlencode';
  readonly value: string;
}

/** A `-F` or `--form-string` piece; a literal one is never read as `@file`. */
export interface FormPart {
  readonly value: string;
  readonly literal: boolean;
}

/** What a cURL command line says, before it becomes a request. */
export interface ParsedCurl {
  readonly urls: string[];
  method: string | undefined;
  readonly headers: string[];
  readonly data: DataPart[];
  readonly forms: FormPart[];
  user: string | undefined;
  cookie: string | undefined;
  compressed: boolean;
  insecure: boolean;
  location: boolean;
  /** Options that were written and are not imported, as they were written, once each. */
  readonly unsupported: string[];
}

type Valued =
  | 'request'
  | 'header'
  | 'data'
  | 'dataRaw'
  | 'dataBinary'
  | 'dataUrlencode'
  | 'form'
  | 'formString'
  | 'user'
  | 'cookie'
  | 'url';

type Flag = 'compressed' | 'insecure' | 'location';

const VALUED: Readonly<Record<string, Valued>> = {
  '-X': 'request',
  '--request': 'request',
  '-H': 'header',
  '--header': 'header',
  '-d': 'data',
  '--data': 'data',
  '--data-ascii': 'data',
  '--data-raw': 'dataRaw',
  '--data-binary': 'dataBinary',
  '--data-urlencode': 'dataUrlencode',
  '-F': 'form',
  '--form': 'form',
  '--form-string': 'formString',
  '-u': 'user',
  '--user': 'user',
  '-b': 'cookie',
  '--cookie': 'cookie',
  '--url': 'url',
};

const FLAGS: Readonly<Record<string, Flag>> = {
  '--compressed': 'compressed',
  '-k': 'insecure',
  '--insecure': 'insecure',
  '-L': 'location',
  '--location': 'location',
};

/** Options that only change what cURL prints, never the request. */
const NO_EFFECT = new Set(['-s', '--silent', '-S', '--show-error', '-v', '--verbose', '--progress-bar', '-#']);

/** Options that are not imported but take a value, so the value is not mistaken for the URL. */
const OTHER_VALUED = new Set([
  ...'AemoxTwcCDEKrtyzYUQP'.split('').map((letter) => `-${letter}`),
  ...[
    'user-agent',
    'referer',
    'max-time',
    'output',
    'proxy',
    'upload-file',
    'write-out',
    'cookie-jar',
    'continue-at',
    'dump-header',
    'cert',
    'key',
    'cacert',
    'capath',
    'connect-timeout',
    'retry',
    'limit-rate',
    'resolve',
    'interface',
    'proxy-user',
    'oauth2-bearer',
    'max-redirs',
    'range',
    'json',
    'config',
    'netrc-file',
  ].map((name) => `--${name}`),
]);

function addUnsupported(parsed: ParsedCurl, option: string): void {
  if (!parsed.unsupported.includes(option)) parsed.unsupported.push(option);
}

const VALUE_ACTIONS: Readonly<Record<Valued, (parsed: ParsedCurl, value: string) => void>> = {
  request: (parsed, value) => {
    parsed.method = value;
  },
  header: (parsed, value) => {
    parsed.headers.push(value);
  },
  data: (parsed, value) => {
    parsed.data.push({ kind: 'text', value });
  },
  dataRaw: (parsed, value) => {
    parsed.data.push({ kind: 'raw', value });
  },
  dataBinary: (parsed, value) => {
    parsed.data.push({ kind: 'binary', value });
  },
  dataUrlencode: (parsed, value) => {
    parsed.data.push({ kind: 'urlencode', value });
  },
  form: (parsed, value) => {
    parsed.forms.push({ value, literal: false });
  },
  formString: (parsed, value) => {
    parsed.forms.push({ value, literal: true });
  },
  user: (parsed, value) => {
    parsed.user = value;
  },
  cookie: (parsed, value) => {
    parsed.cookie = value;
  },
  url: (parsed, value) => {
    parsed.urls.push(value);
  },
};

const FLAG_ACTIONS: Readonly<Record<Flag, (parsed: ParsedCurl) => void>> = {
  compressed: (parsed) => {
    parsed.compressed = true;
  },
  insecure: (parsed) => {
    parsed.insecure = true;
  },
  location: (parsed) => {
    parsed.location = true;
  },
};

/** Walks the words after `curl`, one option at a time; `value` is how an option reads the word that follows it. */
class Arguments {
  private index = 0;

  public constructor(private readonly words: readonly string[]) {}

  /** The next word, or nothing when the words are used up. */
  public next(): string | undefined {
    const word = this.words[this.index];
    this.index += 1;
    return word;
  }

  public value(option: string, inline: string): string {
    if (inline !== '') return inline;
    const word = this.next();
    if (word === undefined) throw new CurlSyntaxError(`The option ${option} needs a value.`);
    return word;
  }
}

const takesValue = (option: string): boolean => option in VALUED || OTHER_VALUED.has(option);

function applyOption(parsed: ParsedCurl, option: string, take: () => string): void {
  const valued = VALUED[option];
  if (valued !== undefined) {
    VALUE_ACTIONS[valued](parsed, take());
    return;
  }
  const flag = FLAGS[option];
  if (flag !== undefined) {
    FLAG_ACTIONS[flag](parsed);
    return;
  }
  if (NO_EFFECT.has(option)) return;
  if (OTHER_VALUED.has(option)) take();
  addUnsupported(parsed, option);
}

function applyLong(parsed: ParsedCurl, word: string, args: Arguments): void {
  const equals = word.indexOf('=');
  const option = equals === -1 ? word : word.slice(0, equals);
  const inline = equals === -1 ? '' : word.slice(equals + 1);
  applyOption(parsed, option, () => args.value(option, inline));
}

/** A short cluster such as `-sSL` or `-XPOST`: flags in a row, and the first option that takes a value ends it. */
function applyShort(parsed: ParsedCurl, word: string, args: Arguments): void {
  for (let position = 1; position < word.length; position += 1) {
    const option = `-${word.charAt(position)}`;
    const rest = word.slice(position + 1);
    applyOption(parsed, option, () => args.value(option, rest));
    if (takesValue(option)) return;
  }
}

function emptyParsed(): ParsedCurl {
  return {
    urls: [],
    method: undefined,
    headers: [],
    data: [],
    forms: [],
    user: undefined,
    cookie: undefined,
    compressed: false,
    insecure: false,
    location: false,
    unsupported: [],
  };
}

/** Reads the words after the `curl` word: options in any order, and the words that are not options are URLs. */
export function parseArguments(words: readonly string[]): ParsedCurl {
  const parsed = emptyParsed();
  const args = new Arguments(words);
  let optionsEnded = false;
  for (let word = args.next(); word !== undefined; word = args.next()) {
    if (optionsEnded || word === '-' || !word.startsWith('-')) {
      parsed.urls.push(word);
    } else if (word === '--') {
      optionsEnded = true;
    } else if (word.startsWith('--')) {
      applyLong(parsed, word, args);
    } else {
      applyShort(parsed, word, args);
    }
  }
  return parsed;
}
