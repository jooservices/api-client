/** A file kept inside the database and listed in Settings > Data as a test data file. */
export interface EmbeddedFile {
  readonly id: string;
  readonly name: string;
  readonly size: number;
  readonly createdAt: string;
}

export interface EmbeddedFileRepository {
  list(profileId: string): EmbeddedFile[];
  add(profileId: string, file: EmbeddedFile, content: Uint8Array): void;
  rename(profileId: string, id: string, name: string): boolean;
  remove(profileId: string, id: string): boolean;
  content(profileId: string, id: string): Uint8Array | undefined;
  name(profileId: string, id: string): string | undefined;
}

export class InvalidFileNameError extends Error {
  public constructor() {
    super('A file name cannot be empty or contain a slash.');
    this.name = 'InvalidFileNameError';
  }
}

export class EmbeddedFileNotFoundError extends Error {
  public constructor() {
    super('The embedded file no longer exists.');
    this.name = 'EmbeddedFileNotFoundError';
  }
}

const validName = (name: string): string => {
  const trimmed = name.trim();
  if (trimmed === '' || /[\\/]/.test(trimmed) || trimmed.length > 255) throw new InvalidFileNameError();
  return trimmed;
};

/** Embedded files: stored in the database so a request keeps working when the original file is gone. */
export class EmbeddedFiles {
  public constructor(
    private readonly repository: EmbeddedFileRepository,
    private readonly newId: () => string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  public list(profileId: string): EmbeddedFile[] {
    return this.repository.list(profileId);
  }

  /** Stores a copy of the bytes under the name of the original file. */
  public embed(profileId: string, name: string, content: Uint8Array): EmbeddedFile {
    const file: EmbeddedFile = {
      id: this.newId(),
      name: validName(name),
      size: content.byteLength,
      createdAt: this.now().toISOString(),
    };
    this.repository.add(profileId, file, content);
    return file;
  }

  public rename(profileId: string, id: string, name: string): EmbeddedFile[] {
    if (!this.repository.rename(profileId, id, validName(name))) throw new EmbeddedFileNotFoundError();
    return this.list(profileId);
  }

  public remove(profileId: string, id: string): EmbeddedFile[] {
    this.repository.remove(profileId, id);
    return this.list(profileId);
  }

  /** The reader a request body uses: bytes and current name by id, for one profile. */
  public readerFor(profileId: () => string): {
    read(id: string): Uint8Array | undefined;
    name(id: string): string | undefined;
  } {
    return {
      read: (id) => this.repository.content(profileId(), id),
      name: (id) => this.repository.name(profileId(), id),
    };
  }
}
