export type DynamicVariableGroup =
  | 'common'
  | 'text-numbers-colors'
  | 'internet-ip'
  | 'names'
  | 'profession'
  | 'phone-address-location'
  | 'images'
  | 'finance'
  | 'business'
  | 'catchphrases'
  | 'databases'
  | 'dates'
  | 'domains-emails-usernames'
  | 'files-directories'
  | 'stores'
  | 'grammar'
  | 'lorem';

export interface DynamicVariableDefinition {
  readonly name: string;
  readonly group: DynamicVariableGroup;
  readonly description: string;
}

export interface DynamicVariableEntry extends DynamicVariableDefinition {
  readonly generate: () => string;
}

/** Resolves built-in `{{$...}}` variables; each call produces a fresh value when applicable. */
export interface DynamicVariableProvider {
  has(name: string): boolean;
  resolve(name: string): string | undefined;
  list(): readonly DynamicVariableDefinition[];
}

/** Open registry of dynamic variable entries (one entry per variable). */
export class DynamicVariableRegistry implements DynamicVariableProvider {
  private readonly entries = new Map<string, DynamicVariableEntry>();

  public register(entry: DynamicVariableEntry): void {
    this.entries.set(entry.name, entry);
  }

  public has(name: string): boolean {
    return this.entries.has(name);
  }

  public resolve(name: string): string | undefined {
    return this.entries.get(name)?.generate();
  }

  public list(): readonly DynamicVariableDefinition[] {
    return [...this.entries.values()].map(({ name, group, description }) => ({ name, group, description }));
  }
}

const entry = (group: DynamicVariableGroup, name: string, description: string): DynamicVariableDefinition => ({
  name,
  group,
  description,
});

/** All dynamic variables of BR F-VAR-06 (FR-VAR-06-2 through FR-VAR-06-18). */
export const DYNAMIC_VARIABLE_CATALOG: readonly DynamicVariableDefinition[] = [
  // FR-VAR-06-2 Common
  entry('common', '$guid', 'A v4 style guid'),
  entry('common', '$timestamp', 'The current Unix timestamp in seconds'),
  entry('common', '$isoTimestamp', 'The current ISO timestamp at zero UTC'),
  entry('common', '$randomUUID', 'A random 36-character UUID'),

  // FR-VAR-06-3 Text, numbers and colors
  entry('text-numbers-colors', '$randomAlphaNumeric', 'A random alpha-numeric character'),
  entry('text-numbers-colors', '$randomBoolean', 'A random boolean value'),
  entry('text-numbers-colors', '$randomInt', 'A random integer between 0 and 1000'),
  entry('text-numbers-colors', '$randomColor', 'A random color name'),
  entry('text-numbers-colors', '$randomHexColor', 'A random hex color value'),
  entry('text-numbers-colors', '$randomAbbreviation', 'A random technical abbreviation'),

  // FR-VAR-06-4 Internet and IP
  entry('internet-ip', '$randomIP', 'A random IPv4 address'),
  entry('internet-ip', '$randomIPV6', 'A random IPv6 address'),
  entry('internet-ip', '$randomMACAddress', 'A random MAC address'),
  entry('internet-ip', '$randomPassword', 'A random 15-character alpha-numeric password'),
  entry('internet-ip', '$randomLocale', 'A random two-letter language code'),
  entry('internet-ip', '$randomUserAgent', 'A random user agent string'),
  entry('internet-ip', '$randomProtocol', 'A random internet protocol'),
  entry('internet-ip', '$randomSemver', 'A random semantic version number'),

  // FR-VAR-06-5 Names
  entry('names', '$randomFirstName', 'A random first name'),
  entry('names', '$randomLastName', 'A random last name'),
  entry('names', '$randomFullName', 'A random first and last name'),
  entry('names', '$randomNamePrefix', 'A random name prefix'),
  entry('names', '$randomNameSuffix', 'A random name suffix'),

  // FR-VAR-06-6 Profession
  entry('profession', '$randomJobArea', 'A random job area'),
  entry('profession', '$randomJobDescriptor', 'A random job descriptor'),
  entry('profession', '$randomJobTitle', 'A random job title'),
  entry('profession', '$randomJobType', 'A random job type'),

  // FR-VAR-06-7 Phone, address and location
  entry('phone-address-location', '$randomPhoneNumber', 'A random 10-digit phone number'),
  entry('phone-address-location', '$randomPhoneNumberExt', 'A random phone number with extension'),
  entry('phone-address-location', '$randomCity', 'A random city name'),
  entry('phone-address-location', '$randomStreetName', 'A random street name'),
  entry('phone-address-location', '$randomStreetAddress', 'A random street address'),
  entry('phone-address-location', '$randomCountry', 'A random country'),
  entry('phone-address-location', '$randomCountryCode', 'A random 2-letter country code'),
  entry('phone-address-location', '$randomLatitude', 'A random latitude coordinate'),
  entry('phone-address-location', '$randomLongitude', 'A random longitude coordinate'),

  // FR-VAR-06-8 Images
  entry('images', '$randomAvatarImage', 'A random avatar image'),
  entry('images', '$randomImageUrl', 'A random image URL'),
  entry('images', '$randomAbstractImage', 'A random abstract image'),
  entry('images', '$randomAnimalsImage', 'A random animals image'),
  entry('images', '$randomBusinessImage', 'A random business image'),
  entry('images', '$randomCatsImage', 'A random cats image'),
  entry('images', '$randomCityImage', 'A random city image'),
  entry('images', '$randomFoodImage', 'A random food image'),
  entry('images', '$randomNightlifeImage', 'A random nightlife image'),
  entry('images', '$randomFashionImage', 'A random fashion image'),
  entry('images', '$randomPeopleImage', 'A random people image'),
  entry('images', '$randomNatureImage', 'A random nature image'),
  entry('images', '$randomSportsImage', 'A random sports image'),
  entry('images', '$randomTransportImage', 'A random transport image'),
  entry('images', '$randomImageDataUri', 'A random image data URI'),

  // FR-VAR-06-9 Finance
  entry('finance', '$randomBankAccount', 'A random 8-digit bank account number'),
  entry('finance', '$randomBankAccountName', 'A random bank account name'),
  entry('finance', '$randomCreditCardMask', 'A random masked credit card number'),
  entry('finance', '$randomBankAccountBic', 'A random BIC code'),
  entry('finance', '$randomBankAccountIban', 'A random IBAN'),
  entry('finance', '$randomTransactionType', 'A random transaction type'),
  entry('finance', '$randomCurrencyCode', 'A random 3-letter currency code'),
  entry('finance', '$randomCurrencyName', 'A random currency name'),
  entry('finance', '$randomCurrencySymbol', 'A random currency symbol'),
  entry('finance', '$randomBitcoin', 'A random bitcoin address'),

  // FR-VAR-06-10 Business
  entry('business', '$randomCompanyName', 'A random company name'),
  entry('business', '$randomCompanySuffix', 'A random company suffix'),
  entry('business', '$randomBs', 'A random phrase of business speak'),
  entry('business', '$randomBsAdjective', 'A random business speak adjective'),
  entry('business', '$randomBsBuzz', 'A random business speak buzzword'),
  entry('business', '$randomBsNoun', 'A random business speak noun'),

  // FR-VAR-06-11 Catchphrases
  entry('catchphrases', '$randomCatchPhrase', 'A random catchphrase'),
  entry('catchphrases', '$randomCatchPhraseAdjective', 'A random catchphrase adjective'),
  entry('catchphrases', '$randomCatchPhraseDescriptor', 'A random catchphrase descriptor'),
  entry('catchphrases', '$randomCatchPhraseNoun', 'A random catchphrase noun'),

  // FR-VAR-06-12 Databases
  entry('databases', '$randomDatabaseColumn', 'A random database column name'),
  entry('databases', '$randomDatabaseType', 'A random database type'),
  entry('databases', '$randomDatabaseCollation', 'A random database collation'),
  entry('databases', '$randomDatabaseEngine', 'A random database engine'),

  // FR-VAR-06-13 Dates
  entry('dates', '$randomDateFuture', 'A random future datetime'),
  entry('dates', '$randomDatePast', 'A random past datetime'),
  entry('dates', '$randomDateRecent', 'A random recent datetime'),
  entry('dates', '$randomWeekday', 'A random weekday'),
  entry('dates', '$randomMonth', 'A random month'),

  // FR-VAR-06-14 Domains, emails and usernames
  entry('domains-emails-usernames', '$randomDomainName', 'A random domain name'),
  entry('domains-emails-usernames', '$randomDomainSuffix', 'A random domain suffix'),
  entry('domains-emails-usernames', '$randomDomainWord', 'A random domain word'),
  entry('domains-emails-usernames', '$randomEmail', 'A random email address'),
  entry('domains-emails-usernames', '$randomExampleEmail', 'A random example.com email address'),
  entry('domains-emails-usernames', '$randomUserName', 'A random username'),
  entry('domains-emails-usernames', '$randomUrl', 'A random URL'),

  // FR-VAR-06-15 Files and directories
  entry('files-directories', '$randomFileName', 'A random file name'),
  entry('files-directories', '$randomFileType', 'A random file type'),
  entry('files-directories', '$randomFileExt', 'A random file extension'),
  entry('files-directories', '$randomCommonFileName', 'A random common file name'),
  entry('files-directories', '$randomCommonFileType', 'A random common file type'),
  entry('files-directories', '$randomCommonFileExt', 'A random common file extension'),
  entry('files-directories', '$randomFilePath', 'A random file path'),
  entry('files-directories', '$randomDirectoryPath', 'A random directory path'),
  entry('files-directories', '$randomMimeType', 'A random MIME type'),

  // FR-VAR-06-16 Stores
  entry('stores', '$randomPrice', 'A random price between 0.00 and 1000.00'),
  entry('stores', '$randomProduct', 'A random product'),
  entry('stores', '$randomProductAdjective', 'A random product adjective'),
  entry('stores', '$randomProductMaterial', 'A random product material'),
  entry('stores', '$randomProductName', 'A random product name'),
  entry('stores', '$randomDepartment', 'A random commerce department'),

  // FR-VAR-06-17 Grammar
  entry('grammar', '$randomNoun', 'A random noun'),
  entry('grammar', '$randomVerb', 'A random verb'),
  entry('grammar', '$randomIngverb', 'A random verb ending in -ing'),
  entry('grammar', '$randomAdjective', 'A random adjective'),
  entry('grammar', '$randomWord', 'A random word'),
  entry('grammar', '$randomWords', 'Some random words'),
  entry('grammar', '$randomPhrase', 'A random phrase'),

  // FR-VAR-06-18 Lorem ipsum
  entry('lorem', '$randomLoremWord', 'A random word of lorem ipsum text'),
  entry('lorem', '$randomLoremWords', 'Some random words of lorem ipsum text'),
  entry('lorem', '$randomLoremSentence', 'A random sentence of lorem ipsum text'),
  entry('lorem', '$randomLoremSentences', 'Random sentences of lorem ipsum text'),
  entry('lorem', '$randomLoremParagraph', 'A random paragraph of lorem ipsum text'),
  entry('lorem', '$randomLoremParagraphs', 'Random paragraphs of lorem ipsum text'),
  entry('lorem', '$randomLoremText', 'A random amount of lorem ipsum text'),
  entry('lorem', '$randomLoremSlug', 'A random lorem ipsum URL slug'),
  entry('lorem', '$randomLoremLines', 'Random lines of lorem ipsum text'),
];
