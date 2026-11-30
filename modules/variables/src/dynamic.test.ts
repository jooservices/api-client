import { afterEach, describe, expect, it, vi } from 'vitest';
import { PostmanDynamicVariableProvider } from './adapters/index.js';
import {
  DYNAMIC_VARIABLE_CATALOG,
  DynamicVariableRegistry,
  ScopeChain,
  Variables,
  newVariable,
  resolveText,
  resolveTree,
  type ScopeVariableStore,
  type Variable,
} from './index.js';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PLACEIMG = /^http:\/\/placeimg\.com\/640\/480(\/[a-z]+)?$/;
const DATA_URI = /^data:image\/svg\+xml;charset=UTF-8,.+/;
const NON_EMPTY = /\S+/;

const isValidIpv4 = (value: string): boolean => {
  const parts = value.split('.');
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
};

const isInRange = (value: string, min: number, max: number): boolean => {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max;
};

const FORMAT_RULES: Readonly<Record<string, (value: string) => boolean>> = {
  // FR-VAR-06-2 Common
  $guid: (v) => UUID_V4.test(v),
  $timestamp: (v) => /^\d+$/.test(v) && Number(v) > 1_000_000_000,
  $isoTimestamp: (v) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v) && Number.isFinite(Date.parse(v)),
  $randomUUID: (v) => UUID_V4.test(v),

  // FR-VAR-06-3 Text, numbers and colors
  $randomAlphaNumeric: (v) => /^[a-z0-9]$/i.test(v),
  $randomBoolean: (v) => v === 'true' || v === 'false',
  $randomInt: (v) => /^\d+$/.test(v) && isInRange(v, 0, 1000),
  $randomColor: (v) => /^[a-z ]+$/i.test(v),
  $randomHexColor: (v) => /^#[0-9a-f]{6}$/i.test(v),
  $randomAbbreviation: (v) => /^[A-Za-z0-9-]+$/.test(v),

  // FR-VAR-06-4 Internet and IP
  $randomIP: isValidIpv4,
  $randomIPV6: (v) => /^([0-9a-f]{1,4}:){7}[0-9a-f]{1,4}$/i.test(v),
  $randomMACAddress: (v) => /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(v),
  $randomPassword: (v) => /^\S{15}$/.test(v),
  $randomLocale: (v) => /^[a-z]{2,3}$/.test(v),
  $randomUserAgent: (v) => NON_EMPTY.test(v) && v.includes('/'),
  $randomProtocol: (v) => v === 'http' || v === 'https',
  $randomSemver: (v) => /^\d+\.\d+\.\d+$/.test(v),

  // FR-VAR-06-5 Names
  $randomFirstName: (v) => NON_EMPTY.test(v),
  $randomLastName: (v) => NON_EMPTY.test(v),
  $randomFullName: (v) => /\S+\s+\S+/.test(v),
  $randomNamePrefix: (v) => NON_EMPTY.test(v),
  $randomNameSuffix: (v) => NON_EMPTY.test(v),

  // FR-VAR-06-6 Profession
  $randomJobArea: (v) => NON_EMPTY.test(v),
  $randomJobDescriptor: (v) => NON_EMPTY.test(v),
  $randomJobTitle: (v) => NON_EMPTY.test(v),
  $randomJobType: (v) => NON_EMPTY.test(v),

  // FR-VAR-06-7 Phone, address and location
  $randomPhoneNumber: (v) => /^\d{3}-\d{3}-\d{4}$/.test(v),
  $randomPhoneNumberExt: (v) => /^\d{1,2}-\d{3}-\d{3}-\d{4}$/.test(v),
  $randomCity: (v) => NON_EMPTY.test(v),
  $randomStreetName: (v) => NON_EMPTY.test(v),
  $randomStreetAddress: (v) => NON_EMPTY.test(v),
  $randomCountry: (v) => NON_EMPTY.test(v),
  $randomCountryCode: (v) => /^[A-Z]{2}$/.test(v),
  $randomLatitude: (v) => /^-?\d+\.\d+$/.test(v) && isInRange(v, -90, 90),
  $randomLongitude: (v) => /^-?\d+\.\d+$/.test(v) && isInRange(v, -180, 180),

  // FR-VAR-06-8 Images
  $randomAvatarImage: (v) => /^https:\/\/.+/.test(v),
  $randomImageUrl: (v) => PLACEIMG.test(v),
  $randomAbstractImage: (v) => PLACEIMG.test(v),
  $randomAnimalsImage: (v) => PLACEIMG.test(v),
  $randomBusinessImage: (v) => PLACEIMG.test(v),
  $randomCatsImage: (v) => PLACEIMG.test(v),
  $randomCityImage: (v) => PLACEIMG.test(v),
  $randomFoodImage: (v) => PLACEIMG.test(v),
  $randomNightlifeImage: (v) => PLACEIMG.test(v),
  $randomFashionImage: (v) => PLACEIMG.test(v),
  $randomPeopleImage: (v) => PLACEIMG.test(v),
  $randomNatureImage: (v) => PLACEIMG.test(v),
  $randomSportsImage: (v) => PLACEIMG.test(v),
  $randomTransportImage: (v) => PLACEIMG.test(v),
  $randomImageDataUri: (v) => DATA_URI.test(v),

  // FR-VAR-06-9 Finance
  $randomBankAccount: (v) => /^\d{8}$/.test(v),
  $randomBankAccountName: (v) => NON_EMPTY.test(v),
  $randomCreditCardMask: (v) => /^\d{4}$/.test(v),
  $randomBankAccountBic: (v) => /^[A-Z0-9]{8,11}$/.test(v),
  $randomBankAccountIban: (v) => /^[A-Z]{2}\d{2}[A-Z0-9]{11,27}$/.test(v),
  $randomTransactionType: (v) => NON_EMPTY.test(v),
  $randomCurrencyCode: (v) => /^[A-Z]{3}$/.test(v),
  $randomCurrencyName: (v) => NON_EMPTY.test(v),
  $randomCurrencySymbol: (v) => NON_EMPTY.test(v),
  $randomBitcoin: (v) => /^[13][a-km-zA-HJ-NP-Z1-9]{24,33}$/.test(v),

  // FR-VAR-06-10 Business
  $randomCompanyName: (v) => NON_EMPTY.test(v),
  $randomCompanySuffix: (v) => NON_EMPTY.test(v),
  $randomBs: (v) => NON_EMPTY.test(v),
  $randomBsAdjective: (v) => NON_EMPTY.test(v),
  $randomBsBuzz: (v) => NON_EMPTY.test(v),
  $randomBsNoun: (v) => NON_EMPTY.test(v),

  // FR-VAR-06-11 Catchphrases
  $randomCatchPhrase: (v) => NON_EMPTY.test(v),
  $randomCatchPhraseAdjective: (v) => NON_EMPTY.test(v),
  $randomCatchPhraseDescriptor: (v) => NON_EMPTY.test(v),
  $randomCatchPhraseNoun: (v) => NON_EMPTY.test(v),

  // FR-VAR-06-12 Databases
  $randomDatabaseColumn: (v) => NON_EMPTY.test(v),
  $randomDatabaseType: (v) => NON_EMPTY.test(v),
  $randomDatabaseCollation: (v) => NON_EMPTY.test(v),
  $randomDatabaseEngine: (v) => NON_EMPTY.test(v),

  // FR-VAR-06-13 Dates
  $randomDateFuture: (v) => Number.isFinite(Date.parse(v)),
  $randomDatePast: (v) => Number.isFinite(Date.parse(v)),
  $randomDateRecent: (v) => Number.isFinite(Date.parse(v)),
  $randomWeekday: (v) => /^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)$/.test(v),
  $randomMonth: (v) =>
    /^(January|February|March|April|May|June|July|August|September|October|November|December)$/.test(v),

  // FR-VAR-06-14 Domains, emails and usernames
  $randomDomainName: (v) => /^[a-z0-9-]+\.[a-z0-9-]+$/i.test(v),
  $randomDomainSuffix: (v) => /^[a-z]{2,}$/i.test(v),
  $randomDomainWord: (v) => /^[a-z0-9-]+$/i.test(v),
  $randomEmail: (v) => EMAIL.test(v),
  $randomExampleEmail: (v) => /^[^\s@]+@example\.(com|net|org)$/.test(v),
  $randomUserName: (v) => /^[A-Za-z0-9_.'-]+$/.test(v),
  $randomUrl: (v) => /^https?:\/\/\S+$/.test(v),

  // FR-VAR-06-15 Files and directories
  $randomFileName: (v) => /^[a-z0-9_.-]+\.[a-z0-9_+-]+$/i.test(v),
  $randomFileType: (v) => /^[a-z0-9-]+$/i.test(v),
  $randomFileExt: (v) => /^[a-z0-9_+-]+$/i.test(v),
  $randomCommonFileName: (v) => /^[a-z0-9_.-]+\.[a-z0-9_+-]+$/i.test(v),
  $randomCommonFileType: (v) => /^[a-z0-9-]+$/i.test(v),
  $randomCommonFileExt: (v) => /^[a-z0-9_+-]+$/i.test(v),
  $randomFilePath: (v) => /^\/\S+\/\S+\.\S+$/.test(v),
  $randomDirectoryPath: (v) => /^\/\S+$/.test(v),
  $randomMimeType: (v) => /^[a-z-]+\/[a-z0-9.+_-]+$/i.test(v),

  // FR-VAR-06-16 Stores
  $randomPrice: (v) => /^\d+\.\d{2}$/.test(v) && isInRange(v, 0, 1000),
  $randomProduct: (v) => NON_EMPTY.test(v),
  $randomProductAdjective: (v) => NON_EMPTY.test(v),
  $randomProductMaterial: (v) => NON_EMPTY.test(v),
  $randomProductName: (v) => NON_EMPTY.test(v),
  $randomDepartment: (v) => NON_EMPTY.test(v),

  // FR-VAR-06-17 Grammar
  $randomNoun: (v) => NON_EMPTY.test(v),
  $randomVerb: (v) => NON_EMPTY.test(v),
  $randomIngverb: (v) => NON_EMPTY.test(v),
  $randomAdjective: (v) => NON_EMPTY.test(v),
  $randomWord: (v) => NON_EMPTY.test(v),
  $randomWords: (v) => v.trim().split(/\s+/).length >= 2,
  $randomPhrase: (v) => NON_EMPTY.test(v),

  // FR-VAR-06-18 Lorem ipsum
  $randomLoremWord: (v) => /^[a-z]+$/i.test(v),
  $randomLoremWords: (v) => v.trim().split(/\s+/).length >= 2,
  $randomLoremSentence: (v) => NON_EMPTY.test(v) && v.endsWith('.'),
  $randomLoremSentences: (v) => NON_EMPTY.test(v) && v.includes('.'),
  $randomLoremParagraph: (v) => NON_EMPTY.test(v) && v.includes('.'),
  $randomLoremParagraphs: (v) => NON_EMPTY.test(v) && v.includes('.'),
  $randomLoremText: (v) => NON_EMPTY.test(v),
  $randomLoremSlug: (v) => /^[a-z]+(-[a-z]+)*$/.test(v),
  $randomLoremLines: (v) => NON_EMPTY.test(v),
};

// Variables whose upstream generator is static by design or depends on wall-clock advancement.
const STATIC_OR_CLOCK = new Set([
  '$timestamp',
  '$isoTimestamp',
  '$randomImageUrl',
  '$randomAbstractImage',
  '$randomAnimalsImage',
  '$randomBusinessImage',
  '$randomCatsImage',
  '$randomCityImage',
  '$randomFoodImage',
  '$randomNightlifeImage',
  '$randomFashionImage',
  '$randomPeopleImage',
  '$randomNatureImage',
  '$randomSportsImage',
  '$randomTransportImage',
  '$randomImageDataUri',
]);

describe('dynamic variable registry and catalog', () => {
  it('Given the catalog, when loaded into the provider, then all 118 variables from BR FR-VAR-06-2 to FR-VAR-06-18 are registered', () => {
    const provider = new PostmanDynamicVariableProvider();
    const names = DYNAMIC_VARIABLE_CATALOG.map((item) => item.name);
    expect(new Set(names).size).toBe(118);
    expect(provider.list()).toHaveLength(118);
    expect(Object.keys(FORMAT_RULES).sort()).toEqual([...names].sort());
    for (const name of names) {
      expect(provider.has(name)).toBe(true);
    }
    expect(provider.has('$doesNotExist')).toBe(false);
    expect(provider.resolve('$doesNotExist')).toBeUndefined();
  });

  it('Given a custom registry, when entries are registered, then it resolves only registered entries', () => {
    const registry = new DynamicVariableRegistry();
    let count = 0;
    registry.register({
      name: '$custom',
      group: 'common',
      description: 'Counter',
      generate: () => String(++count),
    });
    expect(registry.has('$custom')).toBe(true);
    expect(registry.list()).toEqual([{ name: '$custom', group: 'common', description: 'Counter' }]);
    expect(registry.resolve('$custom')).toBe('1');
    expect(registry.resolve('$custom')).toBe('2');
    expect(registry.resolve('$missing')).toBeUndefined();
  });
});

describe('TC-P03-S04-01: dynamic variable format and freshness per group', () => {
  const provider = new PostmanDynamicVariableProvider();

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(DYNAMIC_VARIABLE_CATALOG.map((item) => [item.group, item.name] as const))(
    '[%s] %s returns a value of the documented kind and refreshes on resolution',
    (_group, name) => {
      const validate = FORMAT_RULES[name];
      expect(validate).toBeDefined();
      const samples = Array.from({ length: 30 }, () => provider.resolve(name) ?? '');
      for (const sample of samples) {
        expect(validate?.(sample)).toBe(true);
      }
      if (!STATIC_OR_CLOCK.has(name)) {
        expect(new Set(samples).size).toBeGreaterThan(1);
      }
    },
  );

  it('Given $timestamp and $isoTimestamp, when time advances, then new values are generated', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-30T10:00:00.000Z'));
    const firstTs = provider.resolve('$timestamp');
    const firstIso = provider.resolve('$isoTimestamp');
    vi.advanceTimersByTime(1000);
    const secondTs = provider.resolve('$timestamp');
    const secondIso = provider.resolve('$isoTimestamp');
    expect(secondTs).not.toBe(firstTs);
    expect(secondIso).not.toBe(firstIso);
  });
});

describe('TC-P03-S04-05: decision OD-07 for image variables', () => {
  const imageVars = DYNAMIC_VARIABLE_CATALOG.filter((item) => item.group === 'images');

  it('Given default OD-07(a) mode, when image variables are resolved, then URLs match Postman and $randomImageDataUri returns a data URI', () => {
    const provider = new PostmanDynamicVariableProvider();
    for (const entry of imageVars) {
      const value = provider.resolve(entry.name) ?? '';
      expect(FORMAT_RULES[entry.name]?.(value)).toBe(true);
    }
  });

  it('Given OD-07(b) data-uri mode, when any image variable is resolved twice, then two different offline SVG data URIs are produced', () => {
    const provider = new PostmanDynamicVariableProvider({ imageMode: 'data-uri' });
    for (const entry of imageVars) {
      const first = provider.resolve(entry.name) ?? '';
      const second = provider.resolve(entry.name) ?? '';
      expect(DATA_URI.test(first)).toBe(true);
      expect(DATA_URI.test(second)).toBe(true);
      expect(decodeURIComponent(first)).toContain('<svg');
      expect(first).not.toBe(second);
    }
  });
});

describe('dynamic variable resolution in resolver and Variables use cases', () => {
  const provider = new PostmanDynamicVariableProvider();

  it('Given multiple dynamic variables in a text or nested in a scope variable, when resolved, then each occurrence gets a fresh value', () => {
    const chain = new ScopeChain({
      global: [newVariable('pair', '{{$randomEmail}}|{{$randomEmail}}')],
    });
    const textResult = resolveText('{{$guid}} {{$guid}}', chain, provider);
    const [firstGuid, secondGuid] = textResult.value.split(' ');
    expect(UUID_V4.test(String(firstGuid))).toBe(true);
    expect(UUID_V4.test(String(secondGuid))).toBe(true);
    expect(firstGuid).not.toBe(secondGuid);
    expect(textResult.report).toEqual({ undefinedNames: [], cycles: [] });

    const treeResult = resolveTree({ body: '{{pair}} {{$unknownDynamic}}' }, chain, provider);
    const [pairPart, unknownPart] = treeResult.value.body.split(' ');
    const [firstEmail, secondEmail] = String(pairPart).split('|');
    expect(EMAIL.test(String(firstEmail))).toBe(true);
    expect(EMAIL.test(String(secondEmail))).toBe(true);
    expect(firstEmail).not.toBe(secondEmail);
    expect(unknownPart).toBe('{{$unknownDynamic}}');
    expect(treeResult.report).toEqual({ undefinedNames: [], cycles: [] });
  });

  it('Given Variables with a dynamic provider, when resolving requests and checking undefined names, then dynamic variables resolve and are not flagged as undefined', () => {
    const store: ScopeVariableStore = {
      list: (): Variable[] => [],
      save: () => undefined,
    };
    const variables = new Variables(store, provider);
    expect(variables.undefinedIn(['{{$randomEmail}} {{missing}}'], {})).toEqual(['missing']);
    const first = variables.resolveText('{{$randomEmail}}', {});
    const second = variables.resolveRequest({ body: '{{$randomEmail}}' }, {});
    expect(EMAIL.test(first.value)).toBe(true);
    expect(EMAIL.test(second.value.body)).toBe(true);
    expect(first.value).not.toBe(second.value.body);
  });
});
