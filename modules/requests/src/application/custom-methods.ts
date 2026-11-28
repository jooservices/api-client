import { assertValidMethod, isStandardMethod } from '../domain/index.js';

/** The custom HTTP methods a profile has used, kept so they appear in the method list. */
export interface CustomMethodRepository {
  list(profileId: string): string[];
  add(profileId: string, method: string): void;
}

/** Custom methods are remembered per profile (FR-REQ-02-1). */
export class CustomMethods {
  public constructor(private readonly repository: CustomMethodRepository) {}

  public list(profileId: string): string[] {
    return this.repository.list(profileId);
  }

  /** Remembers a custom method; standard methods and methods already remembered are not added twice. */
  public remember(profileId: string, method: string): string[] {
    assertValidMethod(method);
    if (!isStandardMethod(method) && !this.repository.list(profileId).includes(method)) {
      this.repository.add(profileId, method);
    }
    return this.repository.list(profileId);
  }
}
