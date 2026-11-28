export interface GlobalOptions {
  readonly json: boolean;
  readonly yes: boolean;
  readonly quiet: boolean;
  readonly verbose: boolean;
  readonly color: boolean;
  readonly guest: boolean;
  readonly db: string | undefined;
  readonly profile: string | undefined;
}

type Raw = Partial<Record<keyof GlobalOptions, boolean | string>>;

/** Turns what commander parsed into the typed options every command receives. */
export function toGlobalOptions(raw: Raw, nonInteractive: boolean): GlobalOptions {
  return {
    json: raw.json === true,
    yes: raw.yes === true || nonInteractive,
    quiet: raw.quiet === true,
    verbose: raw.verbose === true,
    color: raw.color !== false,
    guest: raw.guest === true,
    db: typeof raw.db === 'string' ? raw.db : undefined,
    profile: typeof raw.profile === 'string' ? raw.profile : undefined,
  };
}
